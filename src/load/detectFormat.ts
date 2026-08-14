import type { JsonRecord, SessionFormat } from "./types";

/* pi:     {type:"message", id, parentId, message:{role:"user|assistant|toolResult|bashExecution"}}
   claude: {type:"user|assistant|system", uuid, parentUuid, sessionId, message:{role, content:[blocks]}} */
export function detectFormat(entries: JsonRecord[]): SessionFormat {
  for (const e of entries) {
    if (e.uuid !== undefined || e.parentUuid !== undefined || e.sessionId !== undefined) {
      return "claude";
    }
    if (e.parentId !== undefined || e.type === "session") return "pi";
  }
  return "pi";
}
