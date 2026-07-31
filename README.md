# session-viz

Turn an agent session JSONL into a self-contained HTML page that replays the run as a
ReAct state machine. Supports **pi agent** and **Claude Code** sessions — the format is
detected automatically.

The output is one HTML file with the session embedded. No server, no dependencies,
nothing leaves your machine.

![session-viz replaying a Claude Code session](docs/screenshot.png)

## Usage

```bash
python3 render.py --latest --open          # most recent session from either agent
python3 render.py --latest --agent claude  # most recent Claude Code session
python3 render.py path/to/session.jsonl -o out.html
python3 render.py --list                   # 30 most recent sessions, both agents
```

Or open `index.html` directly and drag a JSONL onto it.

Sessions are read from:

| agent | location |
| --- | --- |
| pi | `~/.pi/agent/sessions/<cwd>/<timestamp>.jsonl` |
| Claude Code | `~/.claude/projects/<cwd>/<session-uuid>.jsonl` |

## The view

Six states, one per kind of thing an agent does:

`USER` → `THINK` → `ACT` → `OBS` → `DECIDE`, plus `CMPCT` for context compaction.

- **State machine** (left) — edges weighted by transition count, cumulative up to the
  current step; the live transition glows.
- **Decision loops** (right) — every step in order, grouped into ReAct iterations. A new
  loop starts at user input, at a compaction, or when the agent thinks/acts again after an
  observation (the loop-back edge). Click any step for its full payload.
- **Player** (bottom) — scrub, step with `←`/`→`, or hit play to watch the graph build up.

Header shows step/loop/tool-call counts and total tokens; pi sessions also report cost.
Failed tool calls are marked red.

## Format notes

Both agents store a session as an append-only tree, so rendering means walking back from
the last record to the root and reversing. Two Claude Code specifics worth knowing, since
they are easy to get wrong:

- Compaction sets `parentUuid` to `null` and puts the real link in `logicalParentUuid`.
  Following only `parentUuid` silently truncates the trace at the last compaction.
- One assistant turn may be split across several records that each repeat the same
  `message.usage`, so token totals are deduplicated by `message.id`.

Synthetic user messages — `isMeta`, `<local-command-*>`, `<system-reminder>` — are skipped;
`<command-name>` records render as `/slash` steps.
