export type FileRole = "parent" | "sidecar";

export type EmbeddedFile = {
  role: FileRole;
  name: string;
  text: string;
  agentId?: string;
  meta?: Record<string, unknown>;
  /** Relative path from a folder drop (`webkitRelativePath`). Used to match sidecars to a parent stem. */
  path?: string;
};

export type SessionBundle = {
  name: string;
  files: EmbeddedFile[];
  source: "embed" | "drop";
};

export type SessionFormat = "pi" | "claude";

export type JsonRecord = Record<string, unknown>;
