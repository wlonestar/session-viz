import type { JsonRecord } from "./types";

export function parseLines(text: string): JsonRecord[] {
  const out: JsonRecord[] = [];
  for (const line of text.split("\n")) {
    const s = line.trim();
    if (!s) continue;
    try {
      out.push(JSON.parse(s) as JsonRecord);
    } catch {
      /* skip malformed lines */
    }
  }
  return out;
}
