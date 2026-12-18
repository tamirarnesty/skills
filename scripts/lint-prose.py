#!/usr/bin/env python3
"""Flag semicolons and spaced dashes in skill prose, per writing-for-agents.
Skips frontmatter (synced to the manifests), fenced code, inline code, and attribution files."""
import re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKIP = {"CREDITS.md"}
BANNED = re.compile(r";| [—–] ")
INLINE_CODE = re.compile(r"`[^`]*`")

hits = []
for path in sorted((ROOT / "plugins/tstack/skills").rglob("*.md")):
    if path.name in SKIP:
        continue
    lines = path.read_text().splitlines()
    in_front = bool(lines) and lines[0] == "---"
    in_fence = False
    for n, line in enumerate(lines, 1):
        if in_front:
            in_front = not (n > 1 and line == "---")
            continue
        if line.lstrip().startswith("```"):
            in_fence = not in_fence
            continue
        if in_fence or BANNED.search(INLINE_CODE.sub("", line)) is None:
            continue
        hits.append(f"{path.relative_to(ROOT)}:{n}: {line.strip()}")

print("\n".join(hits) or "prose ok")
sys.exit(1 if hits else 0)
