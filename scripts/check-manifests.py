#!/usr/bin/env python3
"""Check the manifest rules in AGENTS.md: one version across the four plugin.json files,
no version on marketplace entries, and name and description identical everywhere."""
import json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PLUGINS = [ROOT / "plugins/tstack" / p for p in (
    "plugin.json", ".claude-plugin/plugin.json", ".cursor-plugin/plugin.json", ".antigravity-plugin/plugin.json")]
MARKETPLACES = [ROOT / p for p in (".claude-plugin/marketplace.json", ".cursor-plugin/marketplace.json")]

problems = []
manifests = {p: json.loads(p.read_text()) for p in PLUGINS}
entries = {}
for m in MARKETPLACES:
    for entry in json.loads(m.read_text())["plugins"]:
        if entry["name"] == "tstack":
            entries[m] = entry
            if "version" in entry:
                problems.append(f"{m.relative_to(ROOT)}: marketplace entry sets version; plugin.json owns it")

versions = {m.get("version") for m in manifests.values()}
if len(versions) != 1:
    problems.append(f"plugin.json versions differ: {sorted(map(str, versions))}")
for key in ("name", "description"):
    values = {d.get(key) for d in [*manifests.values(), *entries.values()]}
    if len(values) != 1:
        problems.append(f"{key} differs across manifests: {sorted(map(str, values))}")

print("\n".join(problems) or "manifests ok")
sys.exit(1 if problems else 0)
