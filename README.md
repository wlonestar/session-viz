# session-viz

Turn an agent session JSONL into a self-contained HTML page. Supports **pi agent**
and **Claude Code**. The format is detected automatically; each format has its own
view.

The output is one HTML file with the session embedded. No server, no runtime
dependencies, nothing leaves your machine.

![session-viz replaying a Claude Code session](docs/screenshot.png)

## Usage

```bash
python3 render.py --latest --open          # most recent session from either agent
python3 render.py --latest --agent claude  # most recent Claude Code session
python3 render.py path/to/session.jsonl -o out.html
python3 render.py --list                   # 30 most recent sessions, both agents
```

Or open `dist/index.html` (or `npm run dev`) and drop a JSONL onto the page.

Sessions are read from:

| agent | location |
| --- | --- |
| pi | `~/.pi/agent/sessions/<cwd>/<timestamp>.jsonl` |
| Claude Code | `~/.claude/projects/<cwd>/<session-uuid>.jsonl` |

Claude Code child transcripts live next to the parent:

```
<session-uuid>.jsonl
<session-uuid>/subagents/agent-<id>.jsonl
<session-uuid>/subagents/agent-<id>.meta.json
```

`render.py` embeds the parent plus every discovered sidecar. A browser drop of
one jsonl cannot read siblings, so those children show as **sidecar missing**.
Drop the parent together with its `<session>/` folder (or drop the folder after
the jsonl) to attach sidecars without re-rendering.

## Two views

**Pi** is a linear parent-linked ReAct trace. Six states:

`USER` → `THINK` → `ACT` → `OBS` → `DECIDE`, plus `CMPCT` for context compaction.

- **State machine** (left) — edges weighted by transition count, cumulative up to
  the current step; the live transition glows.
- **Decision loops** (right) — every step in order, grouped into ReAct iterations.
  A new loop starts at user input, at a compaction, or when the agent thinks/acts
  again after an observation. Click any step for its full payload.
- **Player** (bottom) — scrub, step with `←`/`→`, or hit play.

**Claude Code** is not a ReAct chain. It is a split-record conversation plus a
sidecar agent tree. The view is:

- **Agent tree** (left) — `root` plus every `Agent` tool launch. `TaskCreate` /
  `TaskUpdate` / `TaskList` / `TaskOutput` stay tool cards; they never become
  tree nodes.
- **Turn list** (right) — the selected agent's events. Assistant rows that share
  a `message.id` collapse into one turn (thinking, text, paired tools). Filters:
  user · turn · compact · extras (off by default).
- **Player** scrubs that agent's visible events.

Header shows counts (steps/loops/tools for Pi; agents/turns/pairs for Claude)
and total tokens. Pi sessions also report cost. Failed tool calls are marked red.

## Load paths

| Entry | What loads |
| --- | --- |
| Drop / browse one `.jsonl` | Parent only. Agent rows show launch metadata; badges say sidecar missing. |
| Drop parent + `<session>/` folder | Parent plus matching `subagents/agent-*.jsonl` and `*.meta.json`. |
| Drop the folder after the jsonl | Same as above — sidecars merge onto the open session. |
| `render.py` | Parent + auto-discovered `<stem>/subagents/agent-*.jsonl` + `*.meta.json`. |
| Drop a sidecar `agent-*.jsonl` | One-trace view; parent link if `agentId` / `toolUseId` is present. |

No server. The browser still cannot read siblings of a lone jsonl; you have to drop the folder too.

## Format notes

**Do not leaf-walk a Claude session.** Walking `uuid → parentUuid` drops
tool-result branches and chrome records. The Claude parser walks **file order**
and pairs `tool_use` / `server_tool_use` with the following `tool_result`.
`toolUseResult` is read from the **user** record that carries the result.

Two Claude specifics that are easy to get wrong (and still true):

- Compaction sets `parentUuid` to `null` and puts the real link in
  `logicalParentUuid`. File-order already includes pre-compact history; the
  field is kept on the raw record for debug, not used to build the timeline.
- One assistant turn may be split across several records that each repeat the
  same `message.usage`, so token totals are deduplicated by `message.id`.

Synthetic user messages — `isMeta`, `<local-command-*>`, `<system-reminder>` —
are skipped; `<command-name>` records render as `/slash` rows.

`Agent` ≠ `TaskCreate`. Only `name === "Agent"` creates a child in the tree.

## Build

Node is build-time only. Runtime HTML has no npm deps.

```bash
npm install
npm test
npm run build          # writes dist/index.html (single file)
python3 render.py --latest --open
```

`dist/index.html` is the template `render.py` embeds into. It is committed so
`python3 render.py` works after clone without Node. Rebuild before rendering if
you changed the UI; a missing `window.__SESSION_VIZ_EMBED__ = null;` marker
already fails loud.

`requires-python >= 3.13`. `render.py` does not parse session JSONL — it only
globs parent files and sibling sidecars.
