"""Render a pr-score result: read the assessment as JSON on stdin, print the scorecard and the score-record block.

The score is a function of the findings, so two runs that find the same issues print the same score.
"""

import hashlib
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

SKILL_DIR = Path(__file__).resolve().parent.parent
MANIFEST = SKILL_DIR.parent.parent / "plugin.json"
SHA = re.compile(r"[0-9a-f]{40}")
SEVERITIES = ("P0", "P1", "P2")
HASHED_KEYS = ("head_sha", "base_sha", "skill_version", "signals", "judge")
REQUIRED = ("pr", "repo", "head_sha", "base_sha", "judge", "signals", "verdict", "findings", "ticket_gaps", "acknowledged", "gaps")
FINDING_KEYS = ("severity", "title", "location", "detail", "fix")


def fail(message):
    sys.exit(f"score.py: {message}")


def score(findings, rethink):
    worst = min((SEVERITIES.index(f["severity"]) for f in findings), default=None)
    if worst == 0:
        return 1 if rethink else 2
    return {None: 5, 1: 3, 2: 4}[worst]


def skill_version():
    digest = hashlib.sha256()
    for path in sorted(SKILL_DIR.rglob("*")):
        relative = path.relative_to(SKILL_DIR)
        if path.is_file() and not any(part.startswith(".") or part == "__pycache__" for part in relative.parts):
            digest.update(relative.as_posix().encode() + b"\0" + path.read_bytes() + b"\0")
    return f"{json.loads(MANIFEST.read_text())['version']}+files.{digest.hexdigest()}"


def validate(a):
    for key in REQUIRED:
        if key not in a:
            fail(f"missing {key}")
    if "score" in a:
        fail("remove score: the script computes it from the findings")
    for key in ("head_sha", "base_sha"):
        if not SHA.fullmatch(str(a[key])):
            fail(f"{key} must be a full 40-character lowercase hex SHA, got {a[key]!r}")
    for i, f in enumerate(a["findings"]):
        for key in FINDING_KEYS:
            if not f.get(key):
                fail(f"findings[{i}] missing {key}")
        if f["severity"] not in SEVERITIES:
            fail(f"findings[{i}].severity must be one of {', '.join(SEVERITIES)}, got {f['severity']!r}")
    if a.get("rethink") and not any(f["severity"] == "P0" for f in a["findings"]):
        fail("rethink needs at least one P0 finding that shows the approach is wrong")
    if not a["findings"] and len(a.get("checked") or []) < 2:
        fail("with no findings, list at least 2 checked claims with their evidence")


def scorecard(a, value):
    lines = [f"## Confidence Score: {value}/5", "", a["verdict"], "", "## Findings", ""]
    findings = sorted(a["findings"], key=lambda f: SEVERITIES.index(f["severity"]))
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
        lines += ["**What we checked:**", *[f"- {c}" for c in a["checked"]], ""]
    if a["ticket_gaps"]:
        lines += ["Ticket gaps:", *[f"- {g}" for g in a["ticket_gaps"]], ""]
    else:
        lines += ["Ticket gaps: none", ""]
    if a["acknowledged"]:
        lines += [f"Acknowledged by the author: {a['acknowledged']}", ""]
    if a["gaps"]:
        lines += ["<details><summary>Gaps</summary>", "", *[f"- {g}" for g in a["gaps"]], "", "</details>", ""]
    return lines


def main():
    a = json.load(sys.stdin)
    validate(a)
    value = score(a["findings"], a.get("rethink", False))
    record = {key: a[key] for key in ("pr", "repo", "head_sha", "base_sha", "judge", "signals")}
    record["skill_version"] = skill_version()
    record["score"] = value
    canonical = json.dumps({key: record[key] for key in HASHED_KEYS}, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    record["inputs_hash"] = hashlib.sha256(canonical.encode()).hexdigest()
    record["computed_at"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    print("\n".join(scorecard(a, value)))
    print("```score-record")
    print(json.dumps(record, indent=2, ensure_ascii=False))
    print("```")


main()
