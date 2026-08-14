import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Header } from "../shared/Header";
import { useRsplit } from "../shared/useRsplit";
import { AgentTree } from "./AgentTree";
import { eventDetail, TurnList, visibleEvents } from "./TurnList";
import { sessionTotals } from "./parse";
import type { ClaudeSession, FilterKey } from "./types";

const DEFAULT_FILTER = new Set<FilterKey>(["user", "turn", "compaction"]);

export function ClaudeView(props: {
  session: ClaudeSession;
  onOpen: () => void;
  onOpenFolder?: () => void;
}) {
  const { session } = props;
  const [sel, setSel] = useState(session.rootId);
  const [filter, setFilter] = useState<Set<FilterKey>>(() => new Set(DEFAULT_FILTER));
  const [cur, setCur] = useState(0);
  const [playing, setPlaying] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    setSel(session.rootId);
    setPlaying(false);
    setCur(0);
  }, [session]);

  const agent = session.agents.get(sel) ?? session.agents.get(session.rootId);
  const visible = useMemo(
    () => (agent ? visibleEvents(agent.events, filter) : []),
    [agent, filter],
  );

  useEffect(() => {
    setCur(Math.max(0, visible.length - 1));
    setPlaying(false);
  }, [sel, filter, visible.length]);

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
        if (c >= visible.length - 1) {
          stopPlay();
          return c;
        }
        return c + 1;
      });
    }, 700);
    return () => {
      if (timer.current != null) clearInterval(timer.current);
    };
  }, [playing, visible.length, stopPlay]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setCur((c) => Math.min(visible.length - 1, c + 1));
      if (e.key === "ArrowLeft") setCur((c) => Math.max(0, c - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible.length]);

  const go = (i: number) => {
    stopPlay();
    setCur(Math.max(0, Math.min(visible.length - 1, i)));
  };

  const toggle = (k: FilterKey) => {
    setFilter((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  };

  const totals = sessionTotals(session);
  const ev = visible[cur];
  const detail = eventDetail(ev);

  const splitRef = useRef<HTMLDivElement>(null);
  const paneRef = useRef<HTMLElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const botRef = useRef<HTMLDivElement>(null);
  useRsplit(splitRef, paneRef, topRef, botRef);

  return (
    <div id="app">
      <Header
        format="claude"
        file={session.title || session.name}
        models={session.models.join(", ")}
        onOpen={props.onOpen}
        onOpenFolder={props.onOpenFolder}
        stats={
          <>
            <span>
              agents <b>{totals.agents}</b>
            </span>
            <span>
              turns <b>{totals.turns}</b>
            </span>
            <span>
              pairs <b>{totals.pairs}</b>
            </span>
            {totals.tokens ? (
              <span>
                tokens <b>{(totals.tokens / 1000).toFixed(1)}k</b>
              </span>
            ) : null}
          </>
        }
      />
      <main>
        <section id="left">
          <div className="pane-title">
            <span>agent tree</span>
            <span>
              {session.missingSidecars.length
                ? `${session.missingSidecars.length} sidecar missing`
                : `${session.agents.size} agents`}
            </span>
          </div>
          <AgentTree session={session} selected={sel} onSelect={setSel} />
        </section>
        <section id="right" ref={paneRef}>
          <div className="pane-title">
            <span>turns · {agent?.agentType ?? "—"}</span>
            <span>
              {visible.length} events
              {agent && agent.events.length !== visible.length
                ? ` / ${agent.events.length}`
                : ""}
            </span>
          </div>
          <div ref={topRef} style={{ flex: 1.2, minHeight: 0, display: "flex", flexDirection: "column" }}>
            {agent ? (
              <TurnList
                agent={agent}
                session={session}
                filter={filter}
                onToggle={toggle}
                cur={cur}
                onSelect={go}
                onAgent={setSel}
                visible={visible}
              />
            ) : null}
          </div>
          <div id="rsplit" ref={splitRef} />
          <div id="detail" ref={botRef}>
            <div className="head">
              <span className="tag" style={{ fontWeight: 700, fontSize: 11, textTransform: "uppercase" }}>
                {detail.head}
              </span>
              <span style={{ marginLeft: "auto", color: "var(--faint)", fontSize: 11 }}>
                {visible.length ? `${cur + 1}/${visible.length}` : "0/0"}
              </span>
            </div>
            <div className="body">{detail.body || "(empty)"}</div>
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
          max={Math.max(0, visible.length - 1)}
          value={cur}
          onChange={(e) => go(+e.target.value)}
        />
        <div className="pos">
          {visible.length ? cur + 1 : 0} / {visible.length}
        </div>
      </div>
    </div>
  );
}
