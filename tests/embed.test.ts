import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { bundleFromText, loadSession } from "../src/load/loadSession";
import { parseClaude, sessionTotals } from "../src/claude/parse";
import type { SessionBundle } from "../src/load/types";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const template = join(root, "dist/index.html");
const srcIndex = join(root, "index.html");
const renderPy = join(root, "render.py");
const miniRoot = join(root, "src/fixtures/claude/mini/root.jsonl");
const piFixture = join(root, "src/fixtures/pi/session.jsonl");
const MARKER = "window.__SESSION_VIZ_EMBED__ = null;";

function extractEmbed(html: string): SessionBundle {
  const m = html.match(/window\.__SESSION_VIZ_EMBED__ = ([\s\S]*?);\s*<\/script>/);
  if (!m) throw new Error("embed assignment not found");
  const payload = JSON.parse(m[1]) as { name: string; files: SessionBundle["files"] };
  return { name: payload.name, files: payload.files, source: "embed" };
}

describe("embed marker", () => {
  it("lives in a non-module script in the Vite entry", () => {
    const html = readFileSync(srcIndex, "utf8");
    expect(html).toContain("<script>" + MARKER + "</script>");
    expect(html).not.toMatch(/<script type="module"[^>]*>[\s\S]*__SESSION_VIZ_EMBED__/);
  });

  it("survives vite-plugin-singlefile in dist/index.html", () => {
    expect(existsSync(template)).toBe(true);
    const html = readFileSync(template, "utf8");
    expect(html).toContain(MARKER);
    expect(html).not.toContain("buildChainCC");
    expect(html).not.toContain("toStepsCC");
  });
});

describe("loadSession switch", () => {
  it("routes a pi fixture to the ReAct parser", () => {
    const loaded = loadSession(bundleFromText("session.jsonl", readFileSync(piFixture, "utf8")));
    expect(loaded.format).toBe("pi");
    if (loaded.format !== "pi") return;
    expect(loaded.pi.steps).toHaveLength(35);
    expect(loaded.pi.loops).toBe(10);
  });

  it("routes a claude parent-only drop to the agent tree with missing sidecars", () => {
    const loaded = loadSession(bundleFromText("root.jsonl", readFileSync(miniRoot, "utf8")));
    expect(loaded.format).toBe("claude");
    if (loaded.format !== "claude") return;
    expect(loaded.claude.agents.size).toBe(3);
    expect(loaded.claude.missingSidecars).toHaveLength(2);
  });
});

describe.skipIf(!existsSync(template))("render.py embed", () => {
  it("embeds the parent plus discovered sidecars and meta", () => {
    const dir = mkdtempSync(join(tmpdir(), "session-viz-"));
    const out = join(dir, "viz.html");
    try {
      const stdout = execFileSync("python3", [renderPy, miniRoot, "-o", out], {
        encoding: "utf8",
        cwd: root,
      });
      expect(stdout).toMatch(/1 sidecar/);
      const html = readFileSync(out, "utf8");
      expect(html).not.toContain(MARKER);
      expect(html).toContain("window.__SESSION_VIZ_EMBED__ = ");

      const bundle = extractEmbed(html);
      expect(bundle.name).toBe("root.jsonl");
      expect(bundle.files).toHaveLength(2);
      expect(bundle.files[0]).toMatchObject({ role: "parent", name: "root.jsonl" });
      expect(bundle.files[1]).toMatchObject({
        role: "sidecar",
        name: "agent-explore1.jsonl",
        agentId: "explore1",
      });
      expect(bundle.files[1].meta).toMatchObject({
        agentType: "Explore",
        toolUseId: "call-explore",
      });

      const session = parseClaude(bundle);
      expect(session.agents.get("explore1")?.sidecar).toBe("embedded");
      expect(session.agents.get("ghost1")?.sidecar).toBe("missing");
      expect(session.missingSidecars).toEqual(["ghost1"]);
      expect(sessionTotals(session).agents).toBe(3);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("escapes </ so a session cannot break out of the script tag", () => {
    const dir = mkdtempSync(join(tmpdir(), "session-viz-"));
    const out = join(dir, "viz.html");
    try {
      execFileSync("python3", [renderPy, miniRoot, "-o", out], { cwd: root });
      const html = readFileSync(out, "utf8");
      const m = html.match(/window\.__SESSION_VIZ_EMBED__ = ([\s\S]*?);\s*<\/script>/);
      expect(m).toBeTruthy();
      expect(m![1]).not.toContain("</");
      const bundle = extractEmbed(html);
      expect(bundle.files[0].text.length).toBeGreaterThan(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
