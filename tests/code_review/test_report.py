#!/usr/bin/env python3
"""Tests for plugins/tstack/skills/code-review/report.py. Run: python3 tests/code_review/test_report.py"""
from __future__ import annotations

import copy
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).parent
REPORT = HERE.parents[1] / "plugins/tstack/skills/code-review/report.py"
BASE = json.loads((HERE / "base.json").read_text())
TREE = {"api/export.py": 60, "models/notes.py": 30, "docs/API.md": 100}
NOT_READY = "Not ready."


def claim(n: int, **fields):
    def edit(review):
        review[f"claims/{n}.json"].update(fields)
    return edit


def replace(name: str, value):
    def edit(review):
        review[name] = value
    return edit


def remove(*names: str):
    def edit(review):
        for name in names:
            del review[name]
    return edit


def checks(*entries):
    return replace("checks.json", [*BASE["checks.json"][:2], *entries])


CASES = {
    "complete": ([], ["@complete.md"]),
    "unverified claim": ([remove("claims/2.json")], [NOT_READY, "comment:1: never verified", "correctness:1: never verified"]),
    "axis marked n/a": ([replace("axis-simplicity.json", {"status": "n/a"}), remove("claims/5.json")], [NOT_READY, "an axis either ran or is blocked"]),
    "blocked without attempt": ([checks({"name": "ticket", "status": "blocked", "reason": "skipped for time"})], [NOT_READY, "blocked needs the attempt"]),
    "no tests check": ([replace("checks.json", BASE["checks.json"][:1])], [NOT_READY, "no tests check"]),
    "evidence past end": ([claim(4, evidence=[{"file": "models/notes.py", "line": 999, "note": "made up"}])], [NOT_READY, "models/notes.py:999 is past the end"]),
    "title too long": ([claim(2, title="Scratch folder path is stored on the session though it derives from the PR key")], [NOT_READY, "title: 15 words, at most 10"]),
    "two-sentence why": ([claim(2, why="The export crashes on empty notebooks. It also logs nothing useful.")], [NOT_READY, "why: one sentence only"]),
    "tag outside the list": ([claim(2, tag="wrong: failure handling after forget")], [NOT_READY, "is not one of the tags"]),
    "untested tag": ([claim(5, tag="Untested", fix={"kind": "direct", "text": "Add a test for the empty state."})], ["· Untested: add a test for the empty state."]),
    "no priority": ([claim(3, priority=None)], [NOT_READY, "priority must be one of"]),
    "no detail": ([claim(2, detail="")], [NOT_READY, "claims/2.json: no detail"]),
    "smaller fix that changes nothing": ([claim(5, fix={"kind": "direct", "text": "Leave as is; the name is fine."})], [NOT_READY, "changes nothing is disproved"]),
    "bare identifiers": ([claim(2, why="SDKBackgroundTasksChangedMessage resets in scratchDirFor at cleanup.ts:185 via sessions.forget() and --force.")],
                         [NOT_READY, "put code in backticks: cleanup.ts:185, scratchDirFor, SDKBackgroundTasksChangedMessage, forget(), cleanup.ts, sessions.forget, --force"]),
    "plain prose passes": ([replace("summary.txt", "GitHub returns JSON for the API, e.g. on every export, so this PR is fine overall.")], ["GitHub returns JSON for the API"]),
    "no findings": ([remove("claims/1.json", "claims/2.json", "claims/4.json", "principles.json"), replace("comments.json", []),
                     replace("axis-spec.json", {"status": "ran", "claims": []}), replace("axis-correctness.json", {"status": "ran", "claims": []})],
                    ["**Merge after smaller fixes.**", "No major issues found.", "## Disproved\n\nNone."]),
    "only advice left": ([remove("claims/1.json", "claims/2.json", "claims/3.json", "claims/4.json", "claims/6.json", "principles.json"), replace("comments.json", []),
                          replace("axis-spec.json", {"status": "ran", "claims": []}), replace("axis-correctness.json", {"status": "ran", "claims": []}),
                          replace("axis-standards.json", {"status": "ran", "claims": [{"title": "Comment restates the route"}]}), claim(7, **{"from": ["standards:1"]})],
                         ["**Ready to merge.**", "- **optional** · ", "Nothing has to change. Merge when CI is green. The 2 smaller fixes marked `nit` or `optional` can wait."]),
    "incomplete flag": ([remove("claims/2.json"), "--incomplete"], ["**Review incomplete.**", "**Gaps:**", "comment:1: never verified"]),
    "worktree evidence": ([replace("target.json", {**BASE["target.json"], "pr": None, "pushed": True, "worktree": True}), replace("comments.json", []),
                           claim(2, **{"from": ["correctness:1"]}), claim(7, evidence=[{"file": "api/new_export.py", "line": 3, "note": "only in the working tree"}]),
                           "untracked:api/new_export.py"],
                          ["`a1b2c3d`...working tree", "- **nit** · `docs/API.md:9` · "]),
}


def build_base_repo(root: Path) -> Path:
    repo = root / "base"
    for path, lines in TREE.items():
        (repo / path).parent.mkdir(parents=True, exist_ok=True)
        (repo / path).write_text("".join(f"line {n}\n" for n in range(1, lines + 1)))
    git = lambda *args: subprocess.run(["git", "-C", str(repo), *args], check=True, capture_output=True)
    git("init", "-q")
    git("add", "-A")
    git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "head")
    git("tag", BASE["target.json"]["head"])
    return repo


def write_review(folder: Path, review: dict):
    for name, value in review.items():
        path = folder / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(value + "\n" if isinstance(value, str) else json.dumps(value))
    (folder / "diff.patch").write_text("diff\n")


def run_case(root: Path, base_repo: Path, name: str, edits: list, expected: list[str]) -> list[str]:
    repo = root / name.replace(" ", "-").replace("/", "-")
    shutil.copytree(base_repo, repo)
    review, flags = copy.deepcopy(BASE), []
    for edit in edits:
        if edit == "--incomplete":
            flags.append(edit)
        elif isinstance(edit, str) and edit.startswith("untracked:"):
            (repo / edit.split(":", 1)[1]).write_text("a\nb\nc\nd\n")
        else:
            edit(review)
    folder = repo / ".code-review-case"
    write_review(folder, review)
    (repo / ".code-review-earlier").mkdir()
    result = subprocess.run([sys.executable, str(REPORT), *flags, str(folder)], cwd=repo, capture_output=True, text=True)
    failures = []
    for text in expected:
        if text.startswith("@"):
            if result.stdout != (HERE / text[1:]).read_text():
                failures.append(f"output differs from {text[1:]}:\n{result.stdout}")
        elif text not in result.stdout:
            failures.append(f"missing {text!r} in:\n{result.stdout}")
    if result.returncode == 0:
        if (folder / "diff.patch").exists() or not (folder / "report.md").exists():
            failures.append("expected report.md kept and diff.patch removed")
        if (repo / ".code-review-earlier").exists():
            failures.append("earlier review folder left behind")
    return [f"{name}: {failure}" for failure in failures]


def main() -> int:
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        base_repo = build_base_repo(root)
        failures = [f for name, (edits, expected) in CASES.items() for f in run_case(root, base_repo, name, edits, expected)]
    print("\n".join(failures) or f"{len(CASES)} cases ok")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
