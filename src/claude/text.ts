export const CC_SKIP_TAGS =
  /^<(local-command-caveat|local-command-stdout|command-message|command-args|system-reminder)>/;

export function ccText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((b) => {
      if (!b || typeof b !== "object") return "";
      const block = b as { type?: string; text?: string };
      if (block.type === "text") return block.text || "";
      if (block.type === "image") return "[image]";
      return "[" + (block.type || "block") + "]";
    })
    .join("\n");
}

export function ccSlashCommand(txt: string): string | null {
  const m = /<command-name>([^<]*)<\/command-name>/.exec(txt);
  return m ? m[1].trim() : null;
}

export function usageOf(raw: unknown): { input: number; output: number; cacheCreation: number; cacheRead: number; total: number } | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const u = raw as Record<string, unknown>;
  const n = (k: string) => (typeof u[k] === "number" ? (u[k] as number) : 0);
  const input = n("input_tokens");
  const output = n("output_tokens");
  const cacheCreation = n("cache_creation_input_tokens");
  const cacheRead = n("cache_read_input_tokens");
  const total = input + output + cacheCreation + cacheRead;
  if (!total) return undefined;
  return { input, output, cacheCreation, cacheRead, total };
}

export function toolSummary(name: string, input: unknown): string {
  const obj = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  if (name === "Read" || name === "Write" || name === "Edit") return String(obj.file_path ?? obj.path ?? "");
  if (name === "Bash") return String(obj.command ?? obj.description ?? "");
  if (name === "Agent") return String(obj.description ?? obj.subagent_type ?? "");
  if (name === "TaskCreate" || name === "TaskUpdate") return String(obj.subject ?? obj.description ?? "");
  if (name === "Glob" || name === "Grep") return String(obj.pattern ?? obj.query ?? "");
  try {
    const s = JSON.stringify(input ?? {});
    return s.length > 80 ? s.slice(0, 80) + " …" : s;
  } catch {
    return "";
  }
}

const NO_ROW = new Set([
  "last-prompt",
  "queue-operation",
  "file-history-snapshot",
  "file-history-delta",
  "agent-name",
]);

export function isNoiseType(type: unknown): boolean {
  return typeof type === "string" && NO_ROW.has(type);
}

export function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

export function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}
