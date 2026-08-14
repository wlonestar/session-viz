import type { AgentTrace, ClaudeSession } from "./types";

function depthPad(depth: number): string {
  return " ".repeat(Math.max(0, depth) * 2);
}

export function AgentTree(props: {
  session: ClaudeSession;
  selected: string;
  onSelect: (id: string) => void;
}) {
  const rows: { agent: AgentTrace; depth: number }[] = [];
  const walk = (id: string, depth: number) => {
    const a = props.session.agents.get(id);
    if (!a) return;
    rows.push({ agent: a, depth });
    for (const c of a.children) walk(c, depth + 1);
  };
  walk(props.session.rootId, 0);

  return (
    <div id="tree">
      {rows.map(({ agent, depth }) => (
        <div
          key={agent.id}
          className={"tnode" + (agent.id === props.selected ? " sel" : "")}
          onClick={() => props.onSelect(agent.id)}
        >
          <span className="kind">
            {depthPad(depth)}
            {agent.agentType}
          </span>
          <span className="desc">{agent.description}</span>
          {agent.sidecar === "missing" ? (
            <span className="miss">sidecar missing</span>
          ) : (
            <span className="ok">
              {agent.stats.turns}t · {agent.stats.pairs}p
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
