import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { escapeHtml, fmtTime, trunc } from "../shared/text";
import { STATES } from "./states";
import type { PiState, PiStep } from "./types";

export function Timeline(props: {
  steps: PiStep[];
  cur: number;
  filter: Set<PiState>;
  onSelect: (i: number) => void;
}): ReactNode {
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = wrap.current?.querySelector(`.step[data-i="${props.cur}"]`);
    node?.scrollIntoView({ block: "nearest" });
  }, [props.cur]);

  const rows: ReactNode[] = [];
  let lastLoop: number | null = null;
  props.steps.forEach((s, i) => {
    if (!props.filter.has(s.state)) return;
    if (s.loop !== lastLoop) {
      rows.push(
        <div className="loop-h" key={"l" + s.loop}>
          loop {s.loop}
        </div>,
      );
      lastLoop = s.loop;
    }
    const S = STATES[s.state];
    const color = s.err ? "var(--err)" : S.hex;
    rows.push(
      <div
        className={"step" + (i === props.cur ? " cur" : "")}
        data-i={i}
        key={i}
        onClick={() => props.onSelect(i)}
      >
        <span className="idx">{String(i + 1).padStart(3, "0")}</span>
        <span className="tag" style={{ color }}>
          <span className="chip" style={{ background: color }} />
          {s.tag}
        </span>
        <span className="sum" dangerouslySetInnerHTML={{ __html: escapeHtml(trunc(s.label, 80)) }} />
        <span className="t">{fmtTime(s.ts)}</span>
      </div>,
    );
  });
  return (
    <div id="timeline" ref={wrap}>
      {rows}
    </div>
  );
}

export function Filters(props: {
  filter: Set<PiState>;
  onToggle: (k: PiState) => void;
}): ReactNode {
  return (
    <div className="filters">
      {(Object.keys(STATES) as PiState[]).map((k) => (
        <span
          key={k}
          className={"fchip" + (props.filter.has(k) ? "" : " off")}
          title={"show/hide " + STATES[k].label}
          onClick={() => props.onToggle(k)}
        >
          <span className="chip" style={{ background: STATES[k].hex }} />
          {STATES[k].short}
        </span>
      ))}
    </div>
  );
}
