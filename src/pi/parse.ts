import { trunc } from "../shared/text";
import type { JsonRecord } from "../load/types";
import type { PiMeta, PiStep } from "./types";

type ContentBlock = {
  type?: string;
  text?: string;
  thinking?: string;
  name?: string;
  arguments?: unknown;
};

type Message = {
  role?: string;
  content?: ContentBlock[];
  usage?: { totalTokens?: number; cost?: { total?: number } };
  model?: string;
  isError?: boolean;
  details?: { status?: string };
  toolName?: string;
  exitCode?: number;
  command?: string;
  output?: string;
};

export function buildChain(entries: JsonRecord[]): JsonRecord[] {
  const byId = new Map<string, JsonRecord>();
  let leaf: JsonRecord | null = null;
  for (const e of entries) {
    if (typeof e.id === "string") {
      byId.set(e.id, e);
      leaf = e;
    }
  }
  if (!leaf) return [];
  const chain: JsonRecord[] = [];
  let cur: JsonRecord | null = leaf;
  let guard = 0;
  while (cur && guard++ < 100000) {
    chain.push(cur);
    const pid: string | null = typeof cur.parentId === "string" ? cur.parentId : null;
    cur = pid ? byId.get(pid) ?? null : null;
  }
  return chain.reverse();
}

export function toSteps(chain: JsonRecord[], meta: PiMeta): PiStep[] {
  const steps: PiStep[] = [];
  for (const e of chain) {
    const ts = typeof e.timestamp === "string" ? e.timestamp : "";
    if (e.type === "message") {
      const m = (e.message ?? {}) as Message;
      if (m.role === "user") {
        const txt = (m.content || []).map((c) => c.text || "[non-text]").join("\n");
        steps.push({ state: "user", tag: "user", ts, label: "user message", detail: txt, loop: 0 });
      } else if (m.role === "assistant") {
        for (const c of m.content || []) {
          if (c.type === "thinking") {
            steps.push({
              state: "thought",
              tag: "thought",
              ts,
              label: "reasoning",
              detail: c.thinking || "",
              loop: 0,
            });
          } else if (c.type === "text") {
            steps.push({
              state: "decision",
              tag: "decision",
              ts,
              label: "reply / decision",
              detail: c.text || "",
              loop: 0,
            });
          } else if (c.type === "toolCall") {
            steps.push({
              state: "action",
              tag: "action",
              ts,
              label: (c.name || "tool") + "()",
              tool: c.name,
              detail: c.name + " " + JSON.stringify(c.arguments || {}, null, 2),
              loop: 0,
            });
          }
        }
        if (m.usage) {
          meta.tokens += m.usage.totalTokens || 0;
          meta.cost += m.usage.cost?.total || 0;
        }
        if (m.model) meta.models.add(m.model);
      } else if (m.role === "toolResult") {
        const txt = (m.content || [])
          .map((c) => c.text || (c.type === "image" ? "[image]" : ""))
          .join("\n");
        const err = !!m.isError || /error/i.test(String(m.details?.status || ""));
        steps.push({
          state: "observation",
          tag: "observation",
          ts,
          err,
          label: (m.toolName || "tool") + " result" + (err ? " (error)" : ""),
          tool: m.toolName,
          detail: trunc(txt, 4000),
          loop: 0,
        });
      } else if (m.role === "bashExecution") {
        steps.push({
          state: "observation",
          tag: "observation",
          ts,
          err: m.exitCode !== 0,
          label: "bash! " + trunc(m.command || "", 40),
          detail: "$ " + (m.command || "") + "\n\n" + (m.output || ""),
          loop: 0,
        });
      }
    } else if (e.type === "compaction") {
      steps.push({
        state: "compaction",
        tag: "compaction",
        ts,
        label: "context compacted",
        detail: trunc(e.summary || "", 3000),
        loop: 0,
      });
    }
  }
  return steps;
}

/** loop = ReAct iteration. New loop at user input, or when thought/action follows an observation. */
export function computeLoops(steps: PiStep[]): number {
  let loop = 0;
  let prev: PiStep | null = null;
  for (const s of steps) {
    if (!prev) loop = 1;
    else if (s.state === "user" || s.state === "compaction") loop++;
    else if (
      (s.state === "thought" || s.state === "action" || s.state === "decision") &&
      prev.state === "observation"
    ) {
      loop++;
    }
    s.loop = loop;
    prev = s;
  }
  return loop;
}

export function transitions(steps: PiStep[], upto: number): Map<string, number> {
  const t = new Map<string, number>();
  for (let i = 1; i <= upto && i < steps.length; i++) {
    const k = steps[i - 1].state + "|" + steps[i].state;
    t.set(k, (t.get(k) || 0) + 1);
  }
  return t;
}

export function parsePi(entries: JsonRecord[], name: string) {
  const meta: PiMeta = { tokens: 0, cost: 0, models: new Set() };
  const steps = toSteps(buildChain(entries), meta);
  const loops = computeLoops(steps);
  return { name, steps, loops, meta };
}
