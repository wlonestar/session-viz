import type { JsonRecord } from "../load/types";
import type { ClaudeEvent, ClaudeTurn, ToolPair } from "./types";
import { pairTools } from "./pairTools";
import {
  asRecord,
  CC_SKIP_TAGS,
  ccSlashCommand,
  ccText,
  isNoiseType,
  str,
  usageOf,
} from "./text";

type Block = {
  type?: string;
  thinking?: string;
  text?: string;
  id?: string;
  name?: string;
};

function blocksOf(rec: JsonRecord): Block[] {
  const m = asRecord(rec.message);
  const content = m?.content;
  if (!Array.isArray(content)) return [];
  return content.filter((b): b is Block => !!b && typeof b === "object");
}

function isToolResultOnly(rec: JsonRecord): boolean {
  const blocks = blocksOf(rec);
  if (!blocks.length) return false;
  return blocks.every((b) => b.type === "tool_result" || b.type === "web_search_tool_result");
}

function newTurn(id: string, rec: JsonRecord, model?: string): ClaudeTurn {
  return {
    id,
    ts: str(rec.timestamp),
    model,
    thinking: [],
    text: [],
    pairs: [],
  };
}

function mergeAssistant(turn: ClaudeTurn, rec: JsonRecord, pairs: Map<string, ToolPair>): void {
  const m = asRecord(rec.message) ?? {};
  if (typeof m.model === "string") turn.model = m.model;
  if (!turn.usage) {
    const u = usageOf(m.usage);
    if (u) turn.usage = u;
  }
  if (rec.isApiErrorMessage) {
    turn.apiError = {
      status: rec.apiErrorStatus,
      text: ccText(m.content),
    };
  }
  for (const b of blocksOf(rec)) {
    if (b.type === "thinking" && b.thinking) turn.thinking.push(b.thinking);
    else if (b.type === "text" && (b.text || "").trim()) turn.text.push(b.text || "");
    else if (b.type === "tool_use" || b.type === "server_tool_use") {
      const p = pairs.get(str(b.id));
      if (p && !turn.pairs.includes(p)) turn.pairs.push(p);
    }
  }
}

export type FileParse = {
  events: ClaudeEvent[];
  pairs: Map<string, ToolPair>;
  title: string;
  records: JsonRecord[];
};

export function parseClaudeFile(records: JsonRecord[]): FileParse {
  const pairs = pairTools(records);
  const events: ClaudeEvent[] = [];
  const turns = new Map<string, ClaudeTurn>();
  let title = "";

  for (const rec of records) {
    const type = str(rec.type);
    const ts = str(rec.timestamp);

    if (type === "ai-title" || type === "custom-title") {
      const t = str(rec.title) || str(rec.customTitle);
      if (t) title = t;
      continue;
    }
    if (isNoiseType(type)) continue;

    if (type === "assistant") {
      const m = asRecord(rec.message) ?? {};
      const mid = str(m.id) || str(rec.uuid) || `asst-${events.length}`;
      let turn = turns.get(mid);
      if (!turn) {
        turn = newTurn(mid, rec, typeof m.model === "string" ? m.model : undefined);
        turns.set(mid, turn);
        events.push({ kind: "turn", ts, turn });
      }
      mergeAssistant(turn, rec, pairs);
      continue;
    }

    if (type === "user") {
      if (isToolResultOnly(rec)) continue;
      if (rec.isCompactSummary) {
        events.push({
          kind: "compaction",
          ts,
          label: "context compacted (summary)",
          detail: ccText(asRecord(rec.message)?.content).slice(0, 4000),
        });
        continue;
      }
      const raw = asRecord(rec.message)?.content;
      const txt = ccText(raw);
      const cmd = ccSlashCommand(txt);
      if (cmd) {
        events.push({ kind: "user", ts, label: "/" + cmd.replace(/^\//, ""), detail: txt, slash: cmd });
        continue;
      }
      if (rec.isMeta || CC_SKIP_TAGS.test(txt.trim()) || !txt.trim()) continue;
      events.push({ kind: "user", ts, label: "user message", detail: txt });
      continue;
    }

    if (type === "system") {
      const subtype = str(rec.subtype);
      if (subtype === "compact_boundary") {
        const cm = asRecord(rec.compactMetadata) ?? {};
        const pre = typeof cm.preTokens === "number" ? Math.round(cm.preTokens / 1000) + "k" : "?";
        events.push({
          kind: "compaction",
          ts,
          label: `context compacted (${str(cm.trigger) || "?"}, ${pre} pre-tokens)`,
          detail: JSON.stringify(cm, null, 2),
        });
      } else if (subtype === "api_error") {
        events.push({
          kind: "system",
          ts,
          subtype,
          err: true,
          label: `api error (retry ${rec.retryAttempt ?? "?"}/${rec.maxRetries ?? "?"})`,
          detail: String(rec.error ?? rec.content ?? ""),
        });
      } else {
        events.push({
          kind: "system",
          ts,
          subtype: subtype || "system",
          label: subtype || "system",
          detail: JSON.stringify(rec, null, 2),
        });
      }
      continue;
    }

    if (type === "attachment") {
      const att = asRecord(rec.attachment) ?? {};
      const attType = str(att.type) || "attachment";
      events.push({
        kind: "attachment",
        ts,
        attType,
        label: attType.replace(/_/g, " "),
        detail: JSON.stringify(att, null, 2),
      });
      continue;
    }

    if (type === "mode" || type === "permission-mode") {
      const mode = str(rec.mode) || str(rec.permissionMode) || type;
      events.push({
        kind: "mode",
        ts,
        mode,
        label: type + " · " + mode,
        detail: JSON.stringify({ mode: rec.mode, permissionMode: rec.permissionMode }, null, 2),
      });
    }
  }

  if (!title) {
    const first = events.find((e) => e.kind === "user");
    if (first && first.kind === "user") title = first.detail.slice(0, 60);
  }

  return { events, pairs, title, records };
}
