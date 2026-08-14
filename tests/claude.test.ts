import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseLines } from "../src/load/parseLines";
import { detectFormat } from "../src/load/detectFormat";
import { parseClaude, sessionTotals } from "../src/claude/parse";
import { parseClaudeFile } from "../src/claude/buildTurns";
import { pairTools } from "../src/claude/pairTools";
import type { SessionBundle } from "../src/load/types";

const here = dirname(fileURLToPath(import.meta.url));
const miniRoot = join(here, "../src/fixtures/claude/mini/root.jsonl");
const miniSide = join(here, "../src/fixtures/claude/mini/root/subagents/agent-explore1.jsonl");
const miniMeta = join(here, "../src/fixtures/claude/mini/root/subagents/agent-explore1.meta.json");

function miniBundle(withSidecar: boolean): SessionBundle {
  const files: SessionBundle["files"] = [
    { role: "parent", name: "root.jsonl", text: readFileSync(miniRoot, "utf8") },
  ];
  if (withSidecar) {
    files.push({
      role: "sidecar",
      name: "agent-explore1.jsonl",
      text: readFileSync(miniSide, "utf8"),
      agentId: "explore1",
      meta: JSON.parse(readFileSync(miniMeta, "utf8")) as Record<string, unknown>,
    });
  }
  return { name: "root.jsonl", files, source: "drop" };
}

describe("claude mini fixture", () => {
  it("lives at <stem>/subagents/ like a real Claude session", () => {
    expect(existsSync(miniRoot)).toBe(true);
    expect(existsSync(miniSide)).toBe(true);
    expect(existsSync(miniMeta)).toBe(true);
    expect(miniSide.replaceAll("\\", "/")).toMatch(/\/root\/subagents\/agent-explore1\.jsonl$/);
    expect(miniMeta.replaceAll("\\", "/")).toMatch(/\/root\/subagents\/agent-explore1\.meta\.json$/);
  });

  it("detects claude format", () => {
    expect(detectFormat(parseLines(readFileSync(miniRoot, "utf8")))).toBe("claude");
  });

  it("keeps every record including uuid-less chrome", () => {
    const records = parseLines(readFileSync(miniRoot, "utf8"));
    expect(records.length).toBeGreaterThan(10);
    expect(records.some((r) => !r.uuid)).toBe(true);
    expect(records.filter((r) => r.type === "assistant")).toHaveLength(7);
  });

  it("collapses split assistant records by message.id", () => {
    const parsed = parseClaudeFile(parseLines(readFileSync(miniRoot, "utf8")));
    const turns = parsed.events.filter((e) => e.kind === "turn");
    expect(turns).toHaveLength(2);
    expect(turns[0].kind === "turn" && turns[0].turn.id).toBe("msg_split");
    expect(turns[0].kind === "turn" && turns[0].turn.pairs).toHaveLength(4);
    expect(turns[0].kind === "turn" && turns[0].turn.thinking).toHaveLength(1);
    expect(turns[0].kind === "turn" && turns[0].turn.text).toEqual(["Launching an explorer."]);
  });

  it("pairs every tool_use and attaches toolUseResult from the user record", () => {
    const records = parseLines(readFileSync(miniRoot, "utf8"));
    const pairs = pairTools(records);
    expect(pairs.size).toBe(4);
    const explore = pairs.get("call-explore")!;
    expect(explore.name).toBe("Agent");
    expect(explore.pending).toBe(false);
    expect(explore.toolUseResult).toMatchObject({ agentId: "explore1", status: "async_launched" });
    const task = pairs.get("call-task")!;
    expect(task.name).toBe("TaskCreate");
    expect(task.toolUseResult).toMatchObject({ subject: "Map architecture" });
  });

  it("dedupes usage by message.id", () => {
    const parsed = parseClaudeFile(parseLines(readFileSync(miniRoot, "utf8")));
    const first = parsed.events.find((e) => e.kind === "turn");
    expect(first?.kind === "turn" && first.turn.usage?.total).toBe(135);
    const later = parsed.events.filter((e) => e.kind === "turn")[1];
    expect(later?.kind === "turn" && later.turn.usage?.total).toBe(58);
  });

  it("builds Agent children and does not treat TaskCreate as an agent", () => {
    const session = parseClaude(miniBundle(true));
    expect(session.agents.size).toBe(3); // root + explore1 + ghost1
    expect(session.agents.get("explore1")?.sidecar).toBe("embedded");
    expect(session.agents.get("explore1")?.agentType).toBe("Explore");
    expect(session.agents.get("ghost1")?.sidecar).toBe("missing");
    expect(session.missingSidecars).toContain("ghost1");
    for (const a of session.agents.values()) {
      expect(a.agentType).not.toBe("TaskCreate");
    }
    const rootPairs = session.agents
      .get("root")!
      .events.filter((e) => e.kind === "turn")
      .flatMap((e) => (e.kind === "turn" ? e.turn.pairs : []));
    expect(rootPairs.some((p) => p.name === "TaskCreate")).toBe(true);
  });

  it("drop-parent-only keeps the same children with sidecars missing", () => {
    const session = parseClaude(miniBundle(false));
    expect(session.agents.size).toBe(3);
    expect(session.agents.get("explore1")?.sidecar).toBe("missing");
    expect(session.agents.get("ghost1")?.sidecar).toBe("missing");
    expect(session.missingSidecars).toHaveLength(2);
  });

  it("attaches sidecar via meta.toolUseId / agentId", () => {
    const session = parseClaude(miniBundle(true));
    const child = session.agents.get("explore1")!;
    expect(child.toolUseId).toBe("call-explore");
    expect(child.events.filter((e) => e.kind === "turn")).toHaveLength(2);
    expect(child.stats.pairs).toBe(1);
  });

  it("skips slash-meta noise and still shows /compact + compaction", () => {
    const parsed = parseClaudeFile(parseLines(readFileSync(miniRoot, "utf8")));
    const kinds = parsed.events.map((e) => e.kind);
    expect(kinds.filter((k) => k === "compaction")).toHaveLength(2);
    expect(parsed.events.some((e) => e.kind === "user" && e.slash === "/compact")).toBe(true);
    expect(parsed.events.some((e) => e.kind === "user" && e.detail.includes("skip me"))).toBe(false);
    expect(parsed.title).toBe("mini rewrite session");
  });
});

const live = join(
  homedir(),
  ".claude/projects/-Users-wjl-work-session-viz/0d58c573-59b9-4f09-bb2a-b865afd457a8.jsonl",
);

describe.skipIf(!existsSync(live))("live claude session (structure only)", () => {
  it("does not leaf-walk and collapses assistant rows by message.id", () => {
    const text = readFileSync(live, "utf8");
    const records = parseLines(text);
    const uuidN = records.filter((r) => typeof r.uuid === "string").length;
    const parsed = parseClaudeFile(records);
    expect(records.length).toBeGreaterThan(uuidN * 0); // all lines kept at parse
    const assistant = records.filter((r) => r.type === "assistant");
    const mids = new Set(
      assistant.map((r) => {
        const m = r.message as { id?: string } | undefined;
        return m?.id;
      }),
    );
    const turns = parsed.events.filter((e) => e.kind === "turn");
    expect(turns.length).toBe(mids.size);
    expect(assistant.length).toBeGreaterThan(turns.length);

    const pairs = pairTools(records);
    const uses = assistant.flatMap((r) => {
      const m = r.message as { content?: Array<{ type?: string; id?: string }> } | undefined;
      return (m?.content ?? []).filter((b) => b.type === "tool_use" || b.type === "server_tool_use");
    });
    expect(pairs.size).toBe(uses.length);
    for (const u of uses) expect(pairs.has(u.id!)).toBe(true);

    const withTur = records.filter((r) => r.toolUseResult !== undefined).length;
    const attached = [...pairs.values()].filter((p) => p.toolUseResult !== undefined).length;
    expect(attached).toBe(withTur);

    const bundle: SessionBundle = {
      name: "live.jsonl",
      files: [{ role: "parent", name: "live.jsonl", text }],
      source: "drop",
    };
    const session = parseClaude(bundle);
    const agentUses = [...pairs.values()].filter((p) => p.name === "Agent");
    expect(session.agents.size).toBe(1 + agentUses.length);
    expect(session.missingSidecars.length).toBe(agentUses.length);
    const totals = sessionTotals(session);
    expect(totals.tokens).toBeGreaterThan(0);
  });
});
