import type { JsonRecord } from "../load/types";
import type { ToolPair } from "./types";
import { asRecord, ccText, str } from "./text";

type Block = {
  type?: string;
  id?: string;
  name?: string;
  input?: unknown;
  tool_use_id?: string;
  content?: unknown;
  is_error?: boolean;
};

function blocksOf(rec: JsonRecord): Block[] {
  const m = asRecord(rec.message);
  const content = m?.content;
  if (!Array.isArray(content)) return [];
  return content.filter((b): b is Block => !!b && typeof b === "object");
}

export function pairTools(records: JsonRecord[]): Map<string, ToolPair> {
  const pairs = new Map<string, ToolPair>();

  const open = (b: Block, rec: JsonRecord, server: boolean) => {
    const id = str(b.id);
    if (!id) return;
    pairs.set(id, {
      id,
      name: str(b.name) || "tool",
      input: b.input,
      pending: true,
      error: false,
      server,
      ts: str(rec.timestamp),
    });
  };

  const close = (b: Block) => {
    const id = str(b.tool_use_id);
    if (!id) return;
    const txt = ccText(b.content);
    const err = !!b.is_error || /^<tool_use_error>/.test(txt);
    const existing = pairs.get(id) ?? {
      id,
      name: "tool",
      input: undefined,
      pending: true,
      error: false,
    };
    existing.result = b.content;
    existing.pending = false;
    existing.error = err;
    pairs.set(id, existing);
  };

  for (const rec of records) {
    for (const b of blocksOf(rec)) {
      if (b.type === "tool_use") open(b, rec, false);
      else if (b.type === "server_tool_use") open(b, rec, true);
      else if (b.type === "tool_result" || b.type === "web_search_tool_result") close(b);
    }
    if (rec.toolUseResult === undefined) continue;
    const results = blocksOf(rec).filter(
      (b) => b.type === "tool_result" || b.type === "web_search_tool_result",
    );
    if (results.length === 1) {
      const p = pairs.get(str(results[0].tool_use_id));
      if (p) p.toolUseResult = rec.toolUseResult;
    } else {
      for (const b of results) {
        const p = pairs.get(str(b.tool_use_id));
        if (p && p.toolUseResult === undefined) p.toolUseResult = rec.toolUseResult;
      }
    }
  }
  return pairs;
}
