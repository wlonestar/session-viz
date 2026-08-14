export type ToolPair = {
  id: string;
  name: string;
  input: unknown;
  result?: unknown;
  toolUseResult?: unknown;
  pending: boolean;
  error: boolean;
  server?: boolean;
  ts?: string;
};

export type ClaudeUsage = {
  input: number;
  output: number;
  cacheCreation: number;
  cacheRead: number;
  total: number;
};

export type ClaudeTurn = {
  id: string;
  ts: string;
  model?: string;
  thinking: string[];
  text: string[];
  pairs: ToolPair[];
  usage?: ClaudeUsage;
  apiError?: { status?: unknown; text: string };
};

export type ClaudeEvent =
  | { kind: "user"; ts: string; label: string; detail: string; slash?: string }
  | { kind: "turn"; ts: string; turn: ClaudeTurn }
  | { kind: "compaction"; ts: string; label: string; detail: string }
  | { kind: "system"; ts: string; subtype: string; label: string; detail: string; err?: boolean }
  | { kind: "attachment"; ts: string; attType: string; label: string; detail: string }
  | { kind: "mode"; ts: string; mode: string; label: string; detail: string };

export type SidecarState = "embedded" | "missing" | "root";

export type AgentStats = {
  turns: number;
  pairs: number;
  tokens: number;
  pending: number;
  errors: number;
};

export type AgentTrace = {
  id: string;
  parentId: string | null;
  toolUseId?: string;
  agentType: string;
  description: string;
  spawnDepth: number;
  sidecar: SidecarState;
  events: ClaudeEvent[];
  children: string[];
  stats: AgentStats;
};

export type ClaudeSession = {
  name: string;
  title: string;
  agents: Map<string, AgentTrace>;
  rootId: string;
  missingSidecars: string[];
  models: string[];
};

export type FilterKey = "user" | "turn" | "compaction" | "extras";
