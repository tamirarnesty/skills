"""Render a pr-score result: read the assessment as JSON on stdin, print the scorecard and the score-record block."""

import hashlib
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

SKILL_DIR = Path(__file__).resolve().parent.parent
MANIFEST = SKILL_DIR.parent.parent / "plugin.json"
SHA = re.compile(r"[0-9a-f]{40}")
LEVELS = {"P0-rethink": 1, "P0": 2, "P1": 3, "P2": 4}
RECORD_KEYS = ("pr", "repo", "head_sha", "base_sha", "judge", "signals")
HASHED_KEYS = ("head_sha", "base_sha", "skill_version", "signals", "judge")
REQUIRED = (*RECORD_KEYS, "verdict", "findings", "ticket_gaps", "acknowledged", "gaps")
LIST_KEYS = ("findings", "ticket_gaps", "acknowledged", "gaps", "checked")
OBJECT_KEYS = ("judge", "signals")
FINDING_KEYS = ("severity", "title", "location", "detail", "fix")


def errors(a):
    missing = [f"missing {key}" for key in REQUIRED if key not in a]
    if missing:
        return missing
    found = [f"{key} must be a full 40-character lowercase hex SHA, got {a[key]!r}" for key in ("head_sha", "base_sha") if not SHA.fullmatch(str(a[key]))]
    found += [f"{key} must be a list of strings" for key in LIST_KEYS if key != "findings" and key in a and not (isinstance(a[key], list) and all(isinstance(item, str) for item in a[key]))]
    found += [f"{key} must be an object" for key in OBJECT_KEYS if not isinstance(a[key], dict)]
    if not isinstance(a["pr"], int) or isinstance(a["pr"], bool):
        found.append(f"pr must be an integer, got {a['pr']!r}")
    if not isinstance(a["findings"], list):
        return [*found, "findings must be a list"]
    for i, f in enumerate(a["findings"]):
        if not isinstance(f, dict):
            found.append(f"findings[{i}] must be an object")
            continue
        found += [f"findings[{i}] missing {key}" for key in FINDING_KEYS if not f.get(key)]
        if f.get("severity") and f["severity"] not in LEVELS:
            found.append(f"findings[{i}].severity must be one of {', '.join(LEVELS)}, got {f['severity']!r}")
    if not a["findings"] and len(a.get("checked") or []) < 2:
        found.append("with no findings, list at least 2 checked claims with their evidence")
    return found


def skill_version():
    digest = hashlib.sha256()
    for path in sorted(SKILL_DIR.rglob("*")):
        relative = path.relative_to(SKILL_DIR)
        if path.is_file() and not any(part.startswith(".") or part == "__pycache__" for part in relative.parts):
            digest.update(relative.as_posix().encode() + b"\0" + path.read_bytes() + b"\0")
    return f"{json.loads(MANIFEST.read_text())['version']}+files.{digest.hexdigest()}"


def section(label, items):
    if not items:
        return []
    return [f"{label}:", *[f"- {item}" for item in items], ""]


def scorecard(a, findings, value):
    lines = [f"## Confidence Score: {value}/5", "", a["verdict"], "", "## Findings", ""]
    for n, f in enumerate(findings, 1):
        lines += [
            f"{n}. **{f['severity']}**: **{f['title']}** (`{f['location']}`)",
            "   <details><summary>Detail and suggested fix</summary>",
            "",
            f"   {f['detail']}",
            "",
            f"   **Suggested fix:** {f['fix']}",
            "   </details>",
            "",
        ]
    if not findings:
        lines += section("**What we checked**", a["checked"])
    lines += section("Ticket gaps", a["ticket_gaps"]) or ["Ticket gaps: none", ""]
    lines += section("Acknowledged by the author", a["acknowledged"])
    if a["gaps"]:
        lines += ["<details><summary>Gaps</summary>", "", *[f"- {g}" for g in a["gaps"]], "", "</details>", ""]
    return lines


def main():
    a = json.load(sys.stdin)
    problems = errors(a)
    if problems:
        sys.exit("score.py: fix every input below and rerun\n" + "\n".join(f"- {p}" for p in problems))
    findings = sorted(a["findings"], key=lambda f: LEVELS[f["severity"]])
    value = LEVELS[findings[0]["severity"]] if findings else 5
    record = {key: a[key] for key in RECORD_KEYS}
    record["skill_version"] = skill_version()
    record["score"] = value
    canonical = json.dumps({key: record[key] for key in HASHED_KEYS}, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    record["inputs_hash"] = hashlib.sha256(canonical.encode()).hexdigest()
    record["computed_at"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    print("\n".join(scorecard(a, findings, value)))
    print("```score-record")
    print(json.dumps(record, indent=2, ensure_ascii=False))
    print("```")


main()
