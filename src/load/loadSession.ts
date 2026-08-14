import type { SessionBundle } from "./types";
import { parseLines } from "./parseLines";
import { detectFormat } from "./detectFormat";
import { parsePi } from "../pi/parse";
import { parseClaude } from "../claude/parse";
import type { PiSession } from "../pi/types";
import type { ClaudeSession } from "../claude/types";

export type LoadedSession =
  | { format: "pi"; pi: PiSession }
  | { format: "claude"; claude: ClaudeSession };

export function loadSession(bundle: SessionBundle): LoadedSession {
  const primary = bundle.files.find((f) => f.role === "parent") ?? bundle.files[0];
  const entries = parseLines(primary?.text ?? "");
  const format = detectFormat(entries);
  if (format === "claude") return { format, claude: parseClaude(bundle) };
  return { format, pi: parsePi(entries, bundle.name) };
}

export function bundleFromText(name: string, text: string, source: SessionBundle["source"] = "drop"): SessionBundle {
  return { name, files: [{ role: "parent", name, text }], source };
}
