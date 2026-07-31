#!/usr/bin/env python3
"""Render a pi agent or Claude Code session JSONL into a self-contained ReAct state-machine HTML page.

Usage:
  python3 render.py <session.jsonl> [-o out.html] [--open]
  python3 render.py --latest                # most recently modified session (either agent)
  python3 render.py --latest --agent claude # most recent Claude Code session
  python3 render.py --list                  # list recent sessions
"""
import argparse, json, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
TEMPLATE = HERE / "index.html"
ROOTS = {
    "pi": Path.home() / ".pi" / "agent" / "sessions",
    "claude": Path.home() / ".claude" / "projects",
}


def sessions(agent: str | None) -> list[tuple[str, Path]]:
    found = []
    for name, root in ROOTS.items():
        if agent and name != agent:
            continue
        found += [(name, p) for p in root.glob("*/*.jsonl") if p.stat().st_size]
    return sorted(found, key=lambda t: t[1].stat().st_mtime)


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

    if args.session:
        src = Path(args.session)
    else:
        found = sessions(args.agent)
        if not found:
            sys.exit("no session files found under " + ", ".join(str(r) for r in ROOTS.values()))
        src = found[-1][1]

    text = src.read_text(encoding="utf-8")
    html = TEMPLATE.read_text(encoding="utf-8")
    payload = json.dumps({"name": src.name, "text": text}).replace("</", "<\\/")
    marker = "const EMBEDDED = null;"
    if marker not in html:
        sys.exit("template marker not found")
    html = html.replace(marker, "const EMBEDDED = " + payload + ";", 1)

    out = Path(args.out) if args.out else HERE / ("viz-" + src.stem + ".html")
    out.write_text(html, encoding="utf-8")
    print("wrote", out, f"({len(html)//1024} KB)")
    if args.open:
        subprocess.run(["open", str(out)])


if __name__ == "__main__":
    main()
