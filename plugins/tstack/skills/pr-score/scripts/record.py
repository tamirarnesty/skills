"""Finish a pr-score record: read it as JSON on stdin, print the score-record block.

Fills skill_version, inputs_hash, and computed_at, replacing any values the input carries.
"""

import hashlib
import json
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

SKILL_DIR = Path(__file__).resolve().parent.parent
MANIFEST = SKILL_DIR.parent.parent / "plugin.json"
HASHED_KEYS = ("head_sha", "base_sha", "skill_version", "signals", "judge")
SHA = re.compile(r"[0-9a-f]{40}")


def git(*args):
    try:
        result = subprocess.run(["git", "-C", str(SKILL_DIR), *args], capture_output=True, text=True)
    except OSError:
        return None
    if result.returncode != 0:
        return None
    return result.stdout.strip()


def files_digest():
    digest = hashlib.sha256()
    for path in sorted(SKILL_DIR.rglob("*")):
        relative = path.relative_to(SKILL_DIR)
        if not path.is_file() or any(part.startswith(".") or part == "__pycache__" for part in relative.parts):
            continue
        digest.update(relative.as_posix().encode() + b"\0" + path.read_bytes() + b"\0")
    return digest.hexdigest()


def source_id():
    head = git("rev-parse", "HEAD")
    if head and git("status", "--porcelain", "--ignored", "--", ".") == "":
        return head
    return "files." + files_digest()


def fail(message):
    sys.exit(f"record.py: {message}")


def main():
    record = json.load(sys.stdin)
    for key in ("pr", "repo", "head_sha", "base_sha", "judge", "signals", "score"):
        if key not in record:
            fail(f"missing {key}")
    for key in ("head_sha", "base_sha"):
        if not SHA.fullmatch(str(record[key])):
            fail(f"{key} must be a full 40-character lowercase hex SHA, got {record[key]!r}")
    if type(record["score"]) is not int or not 1 <= record["score"] <= 5:
        fail(f"score must be an integer 1-5, got {record['score']!r}")

    version = json.loads(MANIFEST.read_text())["version"]
    record["skill_version"] = f"{version}+{source_id()}"
    canonical = json.dumps({key: record[key] for key in HASHED_KEYS}, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    record["inputs_hash"] = hashlib.sha256(canonical.encode()).hexdigest()
    record["computed_at"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    print("```score-record")
    print(json.dumps(record, indent=2, ensure_ascii=False))
    print("```")


main()
