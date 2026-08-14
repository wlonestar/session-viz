import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Header } from "../shared/Header";
import { useRsplit } from "../shared/useRsplit";
import { trunc } from "../shared/text";
import { Graph } from "./Graph";
import { Filters, Timeline } from "./Timeline";
import { STATE_KEYS, STATES } from "./states";
import type { PiSession, PiState } from "./types";

export function PiView(props: {
  session: PiSession;
  onOpen: () => void;
  onOpenFolder?: () => void;
}) {
  const { session } = props;
  const steps = session.steps;
  const [cur, setCur] = useState(() => Math.max(0, steps.length - 1));
  const [filter, setFilter] = useState<Set<PiState>>(() => new Set(STATE_KEYS));
  const [playing, setPlaying] = useState(false);
  const [transN, setTransN] = useState(0);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    setCur(Math.max(0, steps.length - 1));
    setPlaying(false);
  }, [steps]);

  const stopPlay = useCallback(() => {
    setPlaying(false);
    if (timer.current != null) {
      clearInterval(timer.current);
      timer.current = null;
    }
  }, []);

  useEffect(() => {
    if (!playing) return;
    timer.current = window.setInterval(() => {
      setCur((c) => {
        if (c >= steps.length - 1) {
          stopPlay();
          return c;
        }
        return c + 1;
      });
    }, 700);
    return () => {
      if (timer.current != null) clearInterval(timer.current);
    };
  }, [playing, steps.length, stopPlay]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setCur((c) => Math.min(steps.length - 1, c + 1));
      if (e.key === "ArrowLeft") setCur((c) => Math.max(0, c - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [steps.length]);

  const go = (i: number, stop = true) => {
    if (stop) stopPlay();
    setCur(Math.max(0, Math.min(steps.length - 1, i)));
  };

  const toggle = (k: PiState) => {
    setFilter((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  };

  const tools = useMemo(() => {
    const t: Record<string, number> = {};
    for (const s of steps) if (s.state === "action" && s.tool) t[s.tool] = (t[s.tool] || 0) + 1;
    return t;
  }, [steps]);
  const toolN = Object.values(tools).reduce((a, b) => a + b, 0);
  const shown = steps.filter((s) => filter.has(s.state)).length;

  const splitRef = useRef<HTMLDivElement>(null);
  const paneRef = useRef<HTMLElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const botRef = useRef<HTMLDivElement>(null);
  useRsplit(splitRef, paneRef, topRef, botRef);

  const s = steps[cur];
  const S = s ? STATES[s.state] : null;

  return (
    <div id="app">
      <Header
        format="pi"
        file={session.name}
        models={[...session.meta.models].join(", ")}
        onOpen={props.onOpen}
        onOpenFolder={props.onOpenFolder}
        stats={
          <>
            <span>
              steps <b>{steps.length}</b>
            </span>
            <span>
              loops <b>{session.loops}</b>
            </span>
            <span>
              tool calls <b>{toolN}</b>
            </span>
            {session.meta.tokens ? (
              <span>
                tokens <b>{(session.meta.tokens / 1000).toFixed(1)}k</b>
              </span>
            ) : null}
            {session.meta.cost ? (
              <span>
                cost <b>${session.meta.cost.toFixed(3)}</b>
              </span>
            ) : null}
          </>
        }
      />
      <main>
        <section id="left">
          <div className="pane-title">
            <span>state machine</span>
            <span>{transN} transitions</span>
          </div>
          <div id="graph-wrap">
            <Graph steps={steps} cur={cur} onTrans={setTransN} />
            {s && S ? (
              <div id="now">
                <div className="lbl">agent is at</div>
                <div className="st" style={{ color: S.hex }}>
                  {S.label.toUpperCase()}
                </div>
                <div style={{ color: "var(--dim)", fontSize: 11.5 }}>
                  {trunc(s.label, 90)} · loop {s.loop}
                </div>
              </div>
            ) : null}
          </div>
          <div className="legend">
            {STATE_KEYS.map((k) => (
              <span key={k}>
                <span className="chip" style={{ background: STATES[k].hex }} />
                {STATES[k].label}
              </span>
            ))}
          </div>
        </section>
        <section id="right" ref={paneRef}>
          <div className="pane-title">
            <span>decision loops</span>
            <span>
              {session.loops} loops
              {shown < steps.length ? ` · ${shown}/${steps.length} shown` : ""}
            </span>
          </div>
          <Filters filter={filter} onToggle={toggle} />
          <div ref={topRef} style={{ flex: 1.2, minHeight: 0, display: "flex", flexDirection: "column" }}>
            <Timeline steps={steps} cur={cur} filter={filter} onSelect={(i) => go(i)} />
          </div>
          <div id="rsplit" ref={splitRef} />
          <div id="detail" ref={botRef}>
            {s && S ? (
              <>
                <div className="head">
                  <span
                    className="tag"
                    style={{
                      color: S.hex,
                      fontWeight: 700,
                      textTransform: "uppercase",
                      fontSize: 11,
                    }}
                  >
                    <span className="chip" style={{ background: S.hex }} />
                    {S.label}
                  </span>
                  <span style={{ color: "var(--dim)", fontSize: 12 }}>{s.label}</span>
                  <span style={{ marginLeft: "auto", color: "var(--faint)", fontSize: 11 }}>
                    loop {s.loop} · step {cur + 1}/{steps.length}
                  </span>
                </div>
                <div className="body">{s.detail || "(empty)"}</div>
              </>
            ) : (
              <>
                <div className="head">
                  <span style={{ color: "var(--err)" }}>empty session</span>
                </div>
                <div className="body">
                  No conversation steps found in this file — it looks like a session that was opened
                  but never used.
                </div>
              </>
            )}
          </div>
        </section>
      </main>
      <div id="player">
        <button className="btn" type="button" onClick={() => go(cur - 1)}>
          ◀ prev
        </button>
        <button
          className="btn"
          type="button"
          onClick={() => {
            if (playing) stopPlay();
            else setPlaying(true);
          }}
        >
          {playing ? "⏸ pause" : "▶ play"}
        </button>
        <button className="btn" type="button" onClick={() => go(cur + 1)}>
          next ▶
        </button>
        <input
          type="range"
          min={0}
          max={Math.max(0, steps.length - 1)}
          value={cur}
          onChange={(e) => go(+e.target.value)}
        />
        <div className="pos">
          {steps.length ? cur + 1 : 0} / {steps.length}
        </div>
      </div>
    </div>
  );
}
