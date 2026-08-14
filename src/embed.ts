export type EmbedPayload = {
  name: string;
  files: Array<{
    role: "parent" | "sidecar";
    name: string;
    text: string;
    agentId?: string;
    meta?: Record<string, unknown>;
  }>;
};

declare global {
  interface Window {
    __SESSION_VIZ_EMBED__: EmbedPayload | null;
  }
}

export function readEmbed(): EmbedPayload | null {
  if (typeof window === "undefined") return null;
  return window.__SESSION_VIZ_EMBED__ ?? null;
}
