import type { JsonRecord, SessionBundle } from "../load/types";
import type { ClaudeEvent, ClaudeSession } from "./types";
import { parseLines } from "../load/parseLines";
import { asRecord, str } from "./text";
import { parseClaudeFile } from "./buildTurns";
import { buildAgents } from "./buildAgents";

function agentIdFromName(name: string): string | undefined {
  const m = /^agent-(.+)\.jsonl$/i.exec(name);
  return m?.[1];
}

function looksLikeSidecar(file: { name: string; agentId?: string; role: string }, records: JsonRecord[]): boolean {
  if (file.role === "sidecar" || file.agentId || agentIdFromName(file.name)) return true;
  const first = records.find((r) => r.agentId || r.isSidechain);
  return !!(first && first.isSidechain && first.agentId);
}

function splitInFileSidechains(records: JsonRecord[]): {
  main: JsonRecord[];
  side: Map<string, JsonRecord[]>;
} {
  const main: JsonRecord[] = [];
  const side = new Map<string, JsonRecord[]>();
  for (const r of records) {
    if (r.isSidechain && typeof r.agentId === "string" && r.agentId) {
      const list = side.get(r.agentId) ?? [];
      list.push(r);
      side.set(r.agentId, list);
    } else {
      main.push(r);
    }
  }
  return { main, side };
}

function modelsOf(events: ClaudeEvent[]): string[] {
  const s = new Set<string>();
  for (const e of events) if (e.kind === "turn" && e.turn.model) s.add(e.turn.model);
  return [...s];
}

export function parseClaude(bundle: SessionBundle): ClaudeSession {
  const files = bundle.files.length ? bundle.files : [];
  const primary = files.find((f) => f.role === "parent") ?? files[0];
  if (!primary) {
    return {
      name: bundle.name,
      title: bundle.name,
      agents: new Map(),
      rootId: "root",
      missingSidecars: [],
      models: [],
    };
  }

  const primaryRecords = parseLines(primary.text);
  const sidecars = files.filter((f) => f !== primary);

  if (looksLikeSidecar(primary, primaryRecords) && !files.some((f) => f.role === "parent" && f !== primary)) {
    const parsed = parseClaudeFile(primaryRecords);
    const id = primary.agentId || agentIdFromName(primary.name) || str(primaryRecords.find((r) => r.agentId)?.agentId) || "root";
    const built = buildAgents({
      rootId: id,
      rootType: str(primary.meta?.agentType) || "Agent",
      rootDescription: str(primary.meta?.description) || parsed.title || id,
      rootEvents: parsed.events,
      sidecarFiles: sidecars,
      sidecarState: "embedded",
    });
    const models = new Set<string>();
    for (const a of built.agents.values()) for (const m of modelsOf(a.events)) models.add(m);
    return {
      name: bundle.name,
      title: parsed.title || id,
      agents: built.agents,
      rootId: id,
      missingSidecars: built.missingSidecars,
      models: [...models],
    };
  }

  const { main, side } = splitInFileSidechains(primaryRecords);
  const parsed = parseClaudeFile(main);
  const extraSidecars = [...sidecars];
  for (const [agentId, recs] of side) {
    extraSidecars.push({
      role: "sidecar",
      name: `inline:${agentId}`,
      text: recs.map((r) => JSON.stringify(r)).join("\n"),
      agentId,
    });
  }

  const built = buildAgents({
    rootId: "root",
    rootType: "root",
    rootDescription: parsed.title || bundle.name,
    rootEvents: parsed.events,
    sidecarFiles: extraSidecars,
    sidecarState: "root",
  });

  // If in-file sidechain rows exist but no Agent tool created that child, attach as orphan children.
  for (const [agentId, recs] of side) {
    if (built.agents.has(agentId)) continue;
    const childParsed = parseClaudeFile(recs);
    built.agents.set(agentId, {
      id: agentId,
      parentId: "root",
      agentType: "Agent",
      description: agentId,
      spawnDepth: 1,
      sidecar: "embedded",
      events: childParsed.events,
      children: [],
      stats: {
        turns: childParsed.events.filter((e) => e.kind === "turn").length,
        pairs: childParsed.events.reduce((n, e) => n + (e.kind === "turn" ? e.turn.pairs.length : 0), 0),
        tokens: childParsed.events.reduce((n, e) => n + (e.kind === "turn" ? e.turn.usage?.total ?? 0 : 0), 0),
        pending: 0,
        errors: 0,
      },
    });
    built.agents.get("root")?.children.push(agentId);
  }

  const models = new Set<string>();
  for (const a of built.agents.values()) for (const m of modelsOf(a.events)) models.add(m);

  return {
    name: bundle.name,
    title: parsed.title || bundle.name,
    agents: built.agents,
    rootId: "root",
    missingSidecars: built.missingSidecars,
    models: [...models],
  };
}

export function sessionTotals(session: ClaudeSession) {
  let turns = 0,
    pairs = 0,
    tokens = 0;
  for (const a of session.agents.values()) {
    turns += a.stats.turns;
    pairs += a.stats.pairs;
    tokens += a.stats.tokens;
  }
  return { turns, pairs, tokens, agents: session.agents.size };
}

export { asRecord };
