import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  bundleFromFiles,
  mergeBundles,
  shouldMerge,
  type DroppedFile,
} from "../src/load/bundleFiles";
import { filesFromList } from "../src/shared/collectFiles";
import { parseClaude } from "../src/claude/parse";

const here = dirname(fileURLToPath(import.meta.url));
const miniRoot = join(here, "../src/fixtures/claude/mini/root.jsonl");
const miniSide = join(here, "../src/fixtures/claude/mini/root/subagents/agent-explore1.jsonl");
const miniMeta = join(here, "../src/fixtures/claude/mini/root/subagents/agent-explore1.meta.json");

const parentText = readFileSync(miniRoot, "utf8");
const sideText = readFileSync(miniSide, "utf8");
const metaText = readFileSync(miniMeta, "utf8");

function dropped(name: string, path: string, text: string, lastModified = 1): DroppedFile {
  return { name, path, text, lastModified };
}

describe("bundleFromFiles", () => {
  it("assembles parent + <stem>/subagents/ like a real Claude layout", () => {
    const bundle = bundleFromFiles([
      dropped("root.jsonl", "root.jsonl", parentText),
      dropped("agent-explore1.jsonl", "root/subagents/agent-explore1.jsonl", sideText),
      dropped("agent-explore1.meta.json", "root/subagents/agent-explore1.meta.json", metaText),
    ]);
    expect(bundle.name).toBe("root.jsonl");
    expect(bundle.files).toHaveLength(2);
    expect(bundle.files[0]).toMatchObject({ role: "parent", name: "root.jsonl" });
    expect(bundle.files[1]).toMatchObject({
      role: "sidecar",
      name: "agent-explore1.jsonl",
      agentId: "explore1",
      meta: { agentType: "Explore", toolUseId: "call-explore" },
    });
  });

  it("picks the parent that matches the dropped session folder", () => {
    const bundle = bundleFromFiles([
      dropped("other.jsonl", "other.jsonl", '{"type":"user"}', 99),
      dropped("root.jsonl", "mini/root.jsonl", parentText, 1),
      dropped("agent-explore1.jsonl", "mini/root/subagents/agent-explore1.jsonl", sideText),
    ]);
    expect(bundle.name).toBe("root.jsonl");
    expect(bundle.files.map((f) => f.role)).toEqual(["parent", "sidecar"]);
  });

  it("ignores sidecars belonging to a different session stem", () => {
    const bundle = bundleFromFiles([
      dropped("root.jsonl", "root.jsonl", parentText),
      dropped("agent-x.jsonl", "other/subagents/agent-x.jsonl", sideText),
    ]);
    expect(bundle.files).toHaveLength(1);
    expect(bundle.files[0].role).toBe("parent");
  });

  it("treats a lone sidecar drop as a one-trace bundle", () => {
    const bundle = bundleFromFiles([
      dropped("agent-explore1.jsonl", "root/subagents/agent-explore1.jsonl", sideText),
      dropped("agent-explore1.meta.json", "root/subagents/agent-explore1.meta.json", metaText),
    ]);
    expect(bundle.files).toHaveLength(1);
    expect(bundle.files[0]).toMatchObject({
      role: "sidecar",
      agentId: "explore1",
      meta: { agentType: "Explore" },
    });
  });

  it("feeds parseClaude the attached sidecar", () => {
    const bundle = bundleFromFiles([
      dropped("root.jsonl", "root.jsonl", parentText),
      dropped("agent-explore1.jsonl", "root/subagents/agent-explore1.jsonl", sideText),
      dropped("agent-explore1.meta.json", "root/subagents/agent-explore1.meta.json", metaText),
    ]);
    const session = parseClaude(bundle);
    expect(session.agents.get("explore1")?.sidecar).toBe("embedded");
    expect(session.agents.get("ghost1")?.sidecar).toBe("missing");
    expect(session.missingSidecars).toEqual(["ghost1"]);
  });
});

describe("mergeBundles", () => {
  it("merges a later parent drop onto a sidecar-only folder", () => {
    const folder = bundleFromFiles([
      dropped("agent-explore1.jsonl", "root/subagents/agent-explore1.jsonl", sideText),
      dropped("agent-explore1.meta.json", "root/subagents/agent-explore1.meta.json", metaText),
    ]);
    const parent = bundleFromFiles([dropped("root.jsonl", "root.jsonl", parentText)]);
    expect(shouldMerge(parent, folder)).toBe(true);
    const merged = mergeBundles(parent, folder);
    expect(merged.name).toBe("root.jsonl");
    expect(merged.files.map((f) => f.role)).toEqual(["parent", "sidecar"]);
  });

  it("merges a later folder drop onto a parent-only session", () => {
    const parent = bundleFromFiles([dropped("root.jsonl", "root.jsonl", parentText)]);
    const folder = bundleFromFiles([
      dropped("agent-explore1.jsonl", "root/subagents/agent-explore1.jsonl", sideText),
      dropped("agent-explore1.meta.json", "root/subagents/agent-explore1.meta.json", metaText),
    ]);
    expect(shouldMerge(parent, folder)).toBe(true);
    const merged = mergeBundles(parent, folder);
    expect(merged.files).toHaveLength(2);
    expect(merged.files[0].role).toBe("parent");
    expect(merged.files[1]).toMatchObject({ role: "sidecar", agentId: "explore1" });
    expect(parseClaude(merged).agents.get("explore1")?.sidecar).toBe("embedded");
  });

  it("does not merge sidecars from another session folder", () => {
    const parent = bundleFromFiles([dropped("root.jsonl", "root.jsonl", parentText)]);
    const other = bundleFromFiles([
      dropped("agent-x.jsonl", "other/subagents/agent-x.jsonl", sideText),
    ]);
    expect(shouldMerge(parent, other)).toBe(false);
  });

  it("does not merge when the incoming parent is a different session", () => {
    const current = bundleFromFiles([
      dropped("root.jsonl", "root.jsonl", parentText),
      dropped("agent-explore1.jsonl", "root/subagents/agent-explore1.jsonl", sideText),
    ]);
    const incoming = bundleFromFiles([
      dropped("other.jsonl", "other.jsonl", parentText),
      dropped("agent-x.jsonl", "other/subagents/agent-x.jsonl", sideText),
    ]);
    expect(shouldMerge(current, incoming)).toBe(false);
  });

  it("replaces an existing sidecar with the same agentId", () => {
    const base = bundleFromFiles([
      dropped("root.jsonl", "root.jsonl", parentText),
      dropped("agent-explore1.jsonl", "root/subagents/agent-explore1.jsonl", "old"),
    ]);
    const extra = bundleFromFiles([
      dropped("agent-explore1.jsonl", "root/subagents/agent-explore1.jsonl", sideText),
    ]);
    const merged = mergeBundles(base, extra);
    expect(merged.files.filter((f) => f.role === "sidecar")).toHaveLength(1);
    expect(merged.files[1].text).toBe(sideText);
  });
});

describe("filesFromList", () => {
  it("copies a FileList-like value", () => {
    const f = new File(["{}"], "root.jsonl", { type: "application/json" });
    expect(filesFromList({ 0: f, length: 1, item: (i: number) => (i === 0 ? f : null) } as unknown as FileList)).toEqual([
      f,
    ]);
    expect(filesFromList(null)).toEqual([]);
  });
});
