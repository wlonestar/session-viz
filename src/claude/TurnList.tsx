import { useEffect, useRef } from "react";
import { fmtTime, trunc } from "../shared/text";
import { AgentCard, ToolCard } from "./cards";
import type { AgentTrace, ClaudeEvent, ClaudeSession, FilterKey } from "./types";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "user", label: "user" },
  { key: "turn", label: "turn" },
  { key: "compaction", label: "compact" },
  { key: "extras", label: "extras" },
];

export function visibleEvents(events: ClaudeEvent[], filter: Set<FilterKey>): ClaudeEvent[] {
  return events.filter((e) => {
    if (e.kind === "user") return filter.has("user");
    if (e.kind === "turn") return filter.has("turn");
    if (e.kind === "compaction") return filter.has("compaction");
    return filter.has("extras");
  });
}

function EventRow(props: {
  ev: ClaudeEvent;
  i: number;
  cur: boolean;
  session: ClaudeSession;
  onSelect: () => void;
  onAgent: (id: string) => void;
}) {
  const { ev } = props;
  if (ev.kind === "user") {
    return (
      <div className={"turn" + (props.cur ? " cur" : "")} onClick={props.onSelect}>
        <div className="meta">
          <span className="tag" style={{ color: "var(--user)" }}>
            user
          </span>
          <span className="sum">{trunc(ev.label, 80)}</span>
          <span className="t">{fmtTime(ev.ts)}</span>
        </div>
        <div className="turn-text">{trunc(ev.detail, 400)}</div>
      </div>
    );
  }
  if (ev.kind === "compaction") {
    return (
      <div className={"turn" + (props.cur ? " cur" : "")} onClick={props.onSelect}>
        <div className="meta">
          <span className="tag" style={{ color: "var(--compact)" }}>
            compact
          </span>
          <span className="sum">{ev.label}</span>
          <span className="t">{fmtTime(ev.ts)}</span>
        </div>
      </div>
    );
  }
  if (ev.kind === "turn") {
    const t = ev.turn;
    return (
      <div className={"turn" + (props.cur ? " cur" : "")} onClick={props.onSelect}>
        <div className="meta">
          <span className="tag">turn</span>
          <span className="sum">
            {t.pairs.length} tools
            {t.model ? ` · ${t.model}` : ""}
            {t.usage ? ` · ${(t.usage.total / 1000).toFixed(1)}k` : ""}
          </span>
          <span className="t">{fmtTime(ev.ts)}</span>
        </div>
        {t.thinking.length ? (
          <details className="think">
            <summary>thinking · {t.thinking.length}</summary>
            <pre>{t.thinking.join("\n\n")}</pre>
          </details>
        ) : null}
        {t.text.map((txt, i) => (
          <div className="turn-text" key={i}>
            {txt}
          </div>
        ))}
        {t.apiError ? <div className="apierr">{t.apiError.text || "api error"}</div> : null}
        <div className="cards">
          {t.pairs.map((p) =>
            p.name === "Agent" ? (
              <AgentCard
                key={p.id}
                pair={p}
                child={[...props.session.agents.values()].find((a) => a.toolUseId === p.id)}
                onSelect={props.onAgent}
              />
            ) : (
              <ToolCard key={p.id} pair={p} />
            ),
          )}
        </div>
      </div>
    );
  }
  return (
    <div className={"turn" + (props.cur ? " cur" : "")} onClick={props.onSelect}>
      <div className="meta">
        <span className="tag" style={{ color: "var(--faint)" }}>
          {ev.kind}
        </span>
        <span className="sum">{ev.label}</span>
        <span className="t">{fmtTime(ev.ts)}</span>
      </div>
    </div>
  );
}

export function TurnList(props: {
  agent: AgentTrace;
  session: ClaudeSession;
  filter: Set<FilterKey>;
  onToggle: (k: FilterKey) => void;
  cur: number;
  onSelect: (i: number) => void;
  onAgent: (id: string) => void;
  visible: ClaudeEvent[];
}) {
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = wrap.current?.children[props.cur] as HTMLElement | undefined;
    node?.scrollIntoView({ block: "nearest" });
  }, [props.cur]);

  if (props.agent.sidecar === "missing") {
    return (
      <div className="stub">
        <b>transcript not embedded</b>
        <br />
        This Agent was launched ({props.agent.agentType} · {props.agent.description}) but its sidecar
        jsonl is not in this page. Drop the parent only shows launch metadata. Drop the{" "}
        <code>&lt;session&gt;/</code> folder (or re-render with <code>python3 render.py</code>) to
        include <code>subagents/agent-*.jsonl</code>.
      </div>
    );
  }

  return (
    <>
      <div className="filters">
        {FILTERS.map((f) => (
          <span
            key={f.key}
            className={"fchip" + (props.filter.has(f.key) ? "" : " off")}
            onClick={() => props.onToggle(f.key)}
          >
            {f.label}
          </span>
        ))}
      </div>
      <div id="timeline" ref={wrap}>
        {props.visible.map((ev, i) => (
          <EventRow
            key={i}
            ev={ev}
            i={i}
            cur={i === props.cur}
            session={props.session}
            onSelect={() => props.onSelect(i)}
            onAgent={props.onAgent}
          />
        ))}
      </div>
    </>
  );
}

export function eventDetail(ev: ClaudeEvent | undefined): { head: string; body: string } {
  if (!ev) return { head: "empty", body: "" };
  if (ev.kind === "turn") {
    return {
      head: `turn · ${ev.turn.pairs.length} tools`,
      body: JSON.stringify(
        {
          id: ev.turn.id,
          model: ev.turn.model,
          usage: ev.turn.usage,
          text: ev.turn.text,
          thinking: ev.turn.thinking,
          pairs: ev.turn.pairs.map((p) => ({
            id: p.id,
            name: p.name,
            pending: p.pending,
            error: p.error,
            input: p.input,
            result: p.result,
            toolUseResult: p.toolUseResult,
          })),
        },
        null,
        2,
      ),
    };
  }
  if (ev.kind === "user") return { head: ev.label, body: ev.detail };
  if (ev.kind === "compaction") return { head: ev.label, body: ev.detail };
  if (ev.kind === "system") return { head: ev.label, body: ev.detail };
  if (ev.kind === "attachment") return { head: ev.label, body: ev.detail };
  return { head: ev.label, body: ev.detail };
}
