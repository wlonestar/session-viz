#!/usr/bin/env python3
"""Render a pi agent session JSONL into a self-contained ReAct state-machine HTML page.

Usage:
  python3 render.py <session.jsonl> [-o out.html] [--open]
  python3 render.py --latest            # use most recently modified session file
"""
import argparse, json, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
TEMPLATE = HERE / "index.html"
SESSIONS = Path.home() / ".pi" / "agent" / "sessions"


def latest_session() -> Path:
    files = sorted(SESSIONS.glob("*/*.jsonl"), key=lambda p: p.stat().st_mtime)
    if not files:
        sys.exit("no session files found under " + str(SESSIONS))
    return files[-1]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("session", nargs="?", help="path to session .jsonl")
    ap.add_argument("--latest", action="store_true", help="use most recent session")
    ap.add_argument("-o", "--out", help="output html path")
    ap.add_argument("--open", action="store_true", help="open in browser")
    args = ap.parse_args()

    src = latest_session() if args.latest or not args.session else Path(args.session)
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
