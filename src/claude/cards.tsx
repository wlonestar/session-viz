import { useState } from "react";
import { toolSummary } from "./text";
import type { AgentTrace, ToolPair } from "./types";

export function ToolCard(props: { pair: ToolPair; onOpen?: () => void }) {
  const [open, setOpen] = useState(false);
  const p = props.pair;
  const cls = "tcard" + (p.error ? " err" : "") + (p.pending ? " pend" : "");
  const status = p.error ? "err" : p.pending ? "pending" : "ok";
  return (
    <div className={cls}>
      <div
        className="row"
        onClick={() => {
          setOpen((o) => !o);
          props.onOpen?.();
        }}
      >
        <span className="name">{p.name}</span>
        <span className="one">{toolSummary(p.name, p.input)}</span>
        <span className="st">{status}</span>
      </div>
      {open ? (
        <>
          <pre className="payload">
            {JSON.stringify({ input: p.input, result: p.result }, null, 2)}
          </pre>
          {p.toolUseResult !== undefined ? (
            <pre className="foot">{JSON.stringify(p.toolUseResult, null, 2)}</pre>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

export function AgentCard(props: {
  pair: ToolPair;
  child?: AgentTrace;
  onSelect: (id: string) => void;
}) {
  const child = props.child;
  const id = child?.id;
  return (
    <div
      className="acard"
      onClick={() => {
        if (id) props.onSelect(id);
      }}
    >
      <span className="name">{child?.agentType || "Agent"}</span>
      <span className="one">{child?.description || toolSummary("Agent", props.pair.input)}</span>
      <span className="st">
        {child?.sidecar === "missing" ? "sidecar missing" : child ? "open" : "agent"}
      </span>
    </div>
  );
}
