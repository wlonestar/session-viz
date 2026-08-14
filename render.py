#!/usr/bin/env python3
"""Render a pi agent or Claude Code session JSONL into a self-contained HTML page.

Usage:
  python3 render.py <session.jsonl> [-o out.html] [--open]
  python3 render.py --latest                # most recently modified session (either agent)
  python3 render.py --latest --agent claude # most recent Claude Code session
  python3 render.py --list                  # list recent sessions
"""
import argparse, json, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
TEMPLATE = HERE / "dist" / "index.html"
ROOTS = {
    "pi": Path.home() / ".pi" / "agent" / "sessions",
    "claude": Path.home() / ".claude" / "projects",
}
MARKER = "window.__SESSION_VIZ_EMBED__ = null;"


def sessions(agent: str | None) -> list[tuple[str, Path]]:
    found = []
    for name, root in ROOTS.items():
        if agent and name != agent:
            continue
        found += [(name, p) for p in root.glob("*/*.jsonl") if p.stat().st_size]
    return sorted(found, key=lambda t: t[1].stat().st_mtime)


def sidecar_files(src: Path) -> list[dict]:
    """Discover <stem>/subagents/agent-*.jsonl (+ sibling .meta.json). Parents only via glob."""
    out: list[dict] = []
    folder = src.with_suffix("") / "subagents"
    if not folder.is_dir():
        return out
    for p in sorted(folder.glob("agent-*.jsonl")):
        agent_id = p.stem.removeprefix("agent-")
        rec: dict = {
            "role": "sidecar",
            "name": p.name,
            "text": p.read_text(encoding="utf-8"),
            "agentId": agent_id,
        }
        meta_path = p.with_suffix(".meta.json")
        if meta_path.exists():
            try:
                rec["meta"] = json.loads(meta_path.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                pass
        out.append(rec)
    return out


def embed_payload(src: Path) -> dict:
    files = [{
        "role": "parent",
        "name": src.name,
        "text": src.read_text(encoding="utf-8"),
    }]
    files += sidecar_files(src)
    return {"name": src.name, "files": files}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("session", nargs="?", help="path to session .jsonl")
    ap.add_argument("--latest", action="store_true", help="use most recent session")
    ap.add_argument("--agent", choices=sorted(ROOTS), help="restrict to one agent's sessions")
    ap.add_argument("--list", action="store_true", help="list recent sessions and exit")
    ap.add_argument("-o", "--out", help="output html path")
    ap.add_argument("--open", action="store_true", help="open in browser")
    args = ap.parse_args()

    if args.list:
        for agent, p in sessions(args.agent)[-30:]:
            print(f"{agent:7} {p.stat().st_size // 1024:6} KB  {p}")
        return

    if not TEMPLATE.exists():
        sys.exit("template not found: run npm run build  (expected dist/index.html)")

    if args.session:
        src = Path(args.session)
    else:
        found = sessions(args.agent)
        if not found:
            sys.exit("no session files found under " + ", ".join(str(r) for r in ROOTS.values()))
        src = found[-1][1]

    html = TEMPLATE.read_text(encoding="utf-8")
    if MARKER not in html:
        sys.exit("template marker not found — rebuild with npm run build")
    bundle = embed_payload(src)
    payload = json.dumps(bundle, ensure_ascii=False).replace("</", "<\\/")
    html = html.replace(MARKER, "window.__SESSION_VIZ_EMBED__ = " + payload + ";", 1)

    out = Path(args.out) if args.out else HERE / ("viz-" + src.stem + ".html")
    out.write_text(html, encoding="utf-8")
    n_side = len(bundle["files"]) - 1
    print("wrote", out, f"({len(html)//1024} KB, {n_side} sidecar{'s' if n_side != 1 else ''})")
    if args.open:
        subprocess.run(["open", str(out)])


if __name__ == "__main__":
    main()
