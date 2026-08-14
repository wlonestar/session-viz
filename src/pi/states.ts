import type { PiState } from "./types";

export type StateInfo = {
  label: string;
  short: string;
  color: string;
  hex: string;
  pos: [number, number];
};

export const STATES: Record<PiState, StateInfo> = {
  user: { label: "User Input", short: "USER", color: "var(--user)", hex: "#5b6b7c", pos: [110, 92] },
  thought: { label: "Thought", short: "THINK", color: "var(--thought)", hex: "#8b5cf6", pos: [486, 78] },
  action: { label: "Action", short: "ACT", color: "var(--action)", hex: "#d97706", pos: [530, 236] },
  observation: { label: "Observation", short: "OBS", color: "var(--obs)", hex: "#0d9488", pos: [386, 398] },
  decision: { label: "Decision", short: "DECIDE", color: "var(--decision)", hex: "#2563eb", pos: [120, 372] },
  compaction: { label: "Compaction", short: "CMPCT", color: "var(--compact)", hex: "#b45309", pos: [52, 218] },
};

export const STATE_KEYS = Object.keys(STATES) as PiState[];
