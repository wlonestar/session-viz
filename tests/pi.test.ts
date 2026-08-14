import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseLines } from "../src/load/parseLines";
import { detectFormat } from "../src/load/detectFormat";
import { buildChain, computeLoops, parsePi, toSteps } from "../src/pi/parse";

const here = dirname(fileURLToPath(import.meta.url));
const fixture = join(here, "../src/fixtures/pi/session.jsonl");

describe("pi fixture", () => {
  const text = readFileSync(fixture, "utf8");
  const entries = parseLines(text);

  it("detects pi format", () => {
    expect(detectFormat(entries)).toBe("pi");
  });

  it("walks 27 of 28 id-bearing records", () => {
    const ids = entries.filter((e) => typeof e.id === "string");
    expect(ids).toHaveLength(28);
    expect(buildChain(entries)).toHaveLength(27);
  });

  it("produces 35 steps with the expected mix", () => {
    const session = parsePi(entries, "session.jsonl");
    expect(session.steps).toHaveLength(35);
    const counts: Record<string, number> = {};
    for (const s of session.steps) counts[s.state] = (counts[s.state] || 0) + 1;
    expect(counts).toEqual({
      user: 2,
      thought: 6,
      action: 9,
      observation: 13,
      decision: 5,
    });
    expect(counts.compaction ?? 0).toBe(0);
  });

  it("counts bash/read/edit tool calls", () => {
    const meta = { tokens: 0, cost: 0, models: new Set<string>() };
    const steps = toSteps(buildChain(entries), meta);
    const tools: Record<string, number> = {};
    for (const s of steps) if (s.state === "action" && s.tool) tools[s.tool] = (tools[s.tool] || 0) + 1;
    expect(tools.bash).toBe(4);
    expect(tools.read).toBe(3);
    expect(tools.edit).toBe(2);
  });

  it("computes 10 loops", () => {
    const session = parsePi(entries, "session.jsonl");
    expect(session.loops).toBe(10);
    expect(computeLoops(session.steps)).toBe(10);
  });
});
