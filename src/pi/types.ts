export type PiState =
  | "user"
  | "thought"
  | "action"
  | "observation"
  | "decision"
  | "compaction";

export type PiStep = {
  state: PiState;
  tag: string;
  ts: string;
  label: string;
  detail: string;
  tool?: string;
  err?: boolean;
  loop: number;
};

export type PiMeta = {
  tokens: number;
  cost: number;
  models: Set<string>;
};

export type PiSession = {
  name: string;
  steps: PiStep[];
  loops: number;
  meta: PiMeta;
};
