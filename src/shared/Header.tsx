import type { ReactNode } from "react";

export function Header(props: {
  format: string;
  file: string;
  models?: string;
  stats: ReactNode;
  onOpen: () => void;
  onOpenFolder?: () => void;
}): ReactNode {
  return (
    <header>
      <div className="logo">
        session<b>-viz</b>{" "}
        <span style={{ color: "var(--faint)", fontWeight: 400 }}>
          {props.format === "claude" ? "· agent tree" : "· ReAct trace"}
        </span>
      </div>
      <div className="fmt" title={props.models ?? ""}>
        {props.format === "claude" ? "claude code" : "pi"}
      </div>
      <div className="file">{props.file}</div>
      <div className="stats">{props.stats}</div>
      <button className="btn" type="button" onClick={props.onOpen}>
        open session…
      </button>
      {props.onOpenFolder ? (
        <button className="btn" type="button" onClick={props.onOpenFolder}>
          open folder…
        </button>
      ) : null}
    </header>
  );
}
