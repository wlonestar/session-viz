import type { EmbeddedFile } from "../load/types";
import type { AgentStats, AgentTrace, ClaudeEvent, ToolPair } from "./types";
import { asRecord, str } from "./text";
import { parseClaudeFile } from "./buildTurns";
import { parseLines } from "../load/parseLines";

function statsOf(events: ClaudeEvent[]): AgentStats {
  let turns = 0,
    pairs = 0,
    tokens = 0,
    pending = 0,
    errors = 0;
  for (const e of events) {
    if (e.kind !== "turn") continue;
    turns++;
    tokens += e.turn.usage?.total ?? 0;
    for (const p of e.turn.pairs) {
      pairs++;
      if (p.pending) pending++;
      if (p.error) errors++;
    }
  }
  return { turns, pairs, tokens, pending, errors };
}

function sidecarFor(
  files: EmbeddedFile[],
  agentId: string,
  toolUseId: string,
): EmbeddedFile | undefined {
  return files.find((f) => {
    if (f.role !== "sidecar") return false;
    if (f.agentId && f.agentId === agentId) return true;
    const meta = f.meta ?? {};
    if (str(meta.toolUseId) === toolUseId) return true;
    if (str(meta.agentId) === agentId) return true;
    return false;
  });
}

function agentFromPair(pair: ToolPair, parent: AgentTrace, file: EmbeddedFile | undefined): Omit<AgentTrace, "events" | "children" | "stats" | "sidecar"> & { sidecarFile?: EmbeddedFile } {
  const input = asRecord(pair.input) ?? {};
  const tur = asRecord(pair.toolUseResult) ?? {};
  const meta = file?.meta ?? {};
  const id =
    str(tur.agentId) ||
    str(meta.agentId) ||
    file?.agentId ||
    pair.id;
  return {
    id,
    parentId: parent.id,
    toolUseId: str(meta.toolUseId) || pair.id,
    agentType: str(meta.agentType) || str(input.subagent_type) || "Agent",
    description: str(meta.description) || str(tur.description) || str(input.description) || "subagent",
    spawnDepth: typeof meta.spawnDepth === "number" ? meta.spawnDepth : parent.spawnDepth + 1,
    sidecarFile: file,
  };
}

function collectAgentPairs(events: ClaudeEvent[]): ToolPair[] {
  const out: ToolPair[] = [];
  for (const e of events) {
    if (e.kind !== "turn") continue;
    for (const p of e.turn.pairs) if (p.name === "Agent") out.push(p);
  }
  return out;
}

export function buildAgents(opts: {
  rootId: string;
  rootType: string;
  rootDescription: string;
  rootEvents: ClaudeEvent[];
  sidecarFiles: EmbeddedFile[];
  sidecarState: AgentTrace["sidecar"];
}): { agents: Map<string, AgentTrace>; missingSidecars: string[] } {
  const agents = new Map<string, AgentTrace>();
  const missingSidecars: string[] = [];

  const root: AgentTrace = {
    id: opts.rootId,
    parentId: null,
    agentType: opts.rootType,
    description: opts.rootDescription,
    spawnDepth: 0,
    sidecar: opts.sidecarState,
    events: opts.rootEvents,
    children: [],
    stats: statsOf(opts.rootEvents),
  };
  agents.set(root.id, root);

  const walk = (parent: AgentTrace) => {
    for (const pair of collectAgentPairs(parent.events)) {
      const file = sidecarFor(opts.sidecarFiles, str(asRecord(pair.toolUseResult)?.agentId) || "", pair.id);
      const info = agentFromPair(pair, parent, file);
      if (agents.has(info.id)) {
        if (!parent.children.includes(info.id)) parent.children.push(info.id);
        continue;
      }
      let events: ClaudeEvent[] = [];
      let sidecar: AgentTrace["sidecar"] = "missing";
      if (file) {
        const parsed = parseClaudeFile(parseLines(file.text));
        events = parsed.events;
        sidecar = "embedded";
      } else {
        missingSidecars.push(info.id);
      }
      const child: AgentTrace = {
        id: info.id,
        parentId: info.parentId,
        toolUseId: info.toolUseId,
        agentType: info.agentType,
        description: info.description,
        spawnDepth: info.spawnDepth,
        sidecar,
        events,
        children: [],
        stats: statsOf(events),
      };
      agents.set(child.id, child);
      parent.children.push(child.id);
      if (sidecar === "embedded") walk(child);
    }
  };

  walk(root);
  return { agents, missingSidecars };
}
