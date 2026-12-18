#!/usr/bin/env python3
"""Render the code-review report from a review folder, or list what is still missing.

Usage: python3 report.py [--incomplete] <review-folder>   (run from the repo under review)
       python3 report.py --selftest
"""
from __future__ import annotations

import functools
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

AXES = ("standards", "spec", "simplicity", "correctness")
BULK_FILES = ("diff.patch", "log.txt")

TAGS = {
    "Missing", "Wrong", "Untrue", "Unasked",
    "Standard", "Mysterious Name", "Duplicated Code", "Feature Envy", "Data Clumps",
    "Primitive Obsession", "Repeated Switches", "Shotgun Surgery", "Divergent Change",
    "Speculative Generality", "Message Chains", "Middle Man", "Refused Bequest",
    "Simpler shape", "Hand-rolled", "Low-value test", "Comment",
    "Bug",
}
PRIORITIES = ("required", "should", "nit", "optional")
CHECK_CATEGORIES = ("lint", "tests", "typecheck", "build")
REQUIRED_CHECKS = ("lint", "tests")

FINDING_LIMITS = {"title": 10, "why": 30, "reach_path": 12, "belongs_in": 8}
FIX_LIMITS = {"text": 25, "chosen": 25, "rejected": 20}
SMALLER_FIX_WORDS = 20
NO_CHANGE = re.compile(r"\s*(?:leave|keep|no change|do not|don't)\b", re.IGNORECASE)
EVIDENCE_NOTE_WORDS = 15
SUMMARY_WORDS = 30
ERROR_WORDS = 12
PRINCIPLE_WORDS = 8

CODE_PATTERNS = (
    re.compile(r"[\w./-]+\.(?:py|pyi|ts|tsx|js|jsx|mjs|md|json|ya?ml|toml|go|rb|exs?|rs|java|kt|sh|css|html|sql)\b(?::\d+)?"),
    re.compile(r"\b[a-z0-9]+_[a-z0-9_]+\b"),
    re.compile(r"\b[a-z]+[A-Z]\w*\b"),
    re.compile(r"\b(?=\w*[a-z])(?:[A-Z][a-z0-9]*){3,}\b"),
    re.compile(r"\b\w+\(\)"),
    re.compile(r"\b[A-Za-z_]\w+\.[A-Za-z_]\w+\b"),
    re.compile(r"(?<![\w-])--[a-z][\w-]*"),
)

VERDICTS = {
    "incomplete": "Review incomplete",
    "redesign": "Needs a redesign",
    "changes": "Needs changes before merge",
    "smaller": "Merge after smaller fixes",
    "ready": "Ready to merge",
}
QUESTIONS = {
    "incomplete": "Want me to close the gaps above and rerun the review?",
    "redesign": "Want me to draft the redesign in Next steps 1 for your approval?",
    "changes": "Want me to make the direct fixes now?",
    "smaller": "Want me to make the smaller fixes now?",
    "ready": None,
}


class Review:
    def __init__(self, folder: Path):
        self.folder = folder
        self.gaps: list[str] = []
        self.target = self._json("target.json", {}, required=True)
        self.summary = self._text("summary.txt")
        self.axes = {name: self._json(f"axis-{name}.json", None, required=True) for name in AXES}
        self.checks = self._json("checks.json", [], required=True)
        self.comments = self._json("comments.json", [], required=bool(self.target.get("pr")))
        self.principles = self._json("principles.json", [], required=False)
        self.claims = [
            self._load_claim(path)
            for path in sorted((folder / "claims").glob("*.json"), key=lambda p: _claim_order(p.stem))
        ]
        self._check_target()
        self._check_axes()
        self._check_checks()
        self._check_coverage()
        self._check_prose("summary.txt", self.summary, SUMMARY_WORDS, sentence=True)
        for principle in self.principles:
            self._check_prose(f"principles.json {principle.get('name')}", principle.get("choice", ""), PRINCIPLE_WORDS)
        for claim in self.claims:
            self._check_claim(claim)

    def _json(self, name: str, default, required: bool):
        path = self.folder / name
        if not path.exists():
            if required:
                self.gaps.append(f"{name}: missing")
            return default
        try:
            return json.loads(path.read_text())
        except json.JSONDecodeError as error:
            self.gaps.append(f"{name}: not valid JSON ({error})")
            return default

    def _text(self, name: str) -> str:
        path = self.folder / name
        text = path.read_text().strip() if path.exists() else ""
        if not text:
            self.gaps.append(f"{name}: missing or empty; write the one-sentence reason for the verdict")
        return text

    def _load_claim(self, path: Path) -> dict:
        claim = self._json(f"claims/{path.name}", {}, required=True)
        claim["id"] = path.stem
        return claim

    def _check_target(self):
        for key in ("base", "head"):
            if not self.target.get(key):
                self.gaps.append(f"target.json: no {key}")

    def _check_blocked(self, where: str, item: dict):
        if not (item.get("attempt") and item.get("error")):
            self.gaps.append(f"{where}: blocked needs the attempt you made and the error it returned")
        else:
            self._check_prose(f"{where} error", item["error"], ERROR_WORDS)

    def _check_axes(self):
        for name, axis in self.axes.items():
            if axis is None:
                continue
            status = axis.get("status")
            if status == "blocked":
                self._check_blocked(f"axis-{name}.json", axis)
            elif status != "ran":
                self.gaps.append(f"axis-{name}.json: status is {status!r}; an axis either ran or is blocked")

    def _check_checks(self):
        for check in self.checks:
            where = f"checks.json {check.get('name', '?')}"
            if check.get("status") == "blocked":
                self._check_blocked(where, check)
            elif check.get("category") not in CHECK_CATEGORIES:
                self.gaps.append(f"{where}: category must be one of {', '.join(CHECK_CATEGORIES)}")
            elif not (check.get("command") and isinstance(check.get("exit_code"), int)):
                self.gaps.append(f"{where}: needs command and exit_code, or status blocked")
        recorded = {check.get("category") for check in self.checks}
        for category in REQUIRED_CHECKS:
            if category not in recorded:
                self.gaps.append(f"checks.json: no {category} check; run it or record it as blocked")

    def _check_coverage(self):
        expected = set()
        for name, axis in self.axes.items():
            if axis and axis.get("status") == "ran":
                expected |= {f"{name}:{n}" for n in range(1, len(axis.get("claims", [])) + 1)}
        expected |= {f"comment:{n}" for n in range(1, len(self.comments or []) + 1)}
        covered = {ref for claim in self.claims for ref in claim.get("from", [])}
        for ref in sorted(expected - covered):
            self.gaps.append(f"{ref}: never verified; add it to a claims/<id>.json 'from' list")
        for ref in sorted(covered - expected):
            self.gaps.append(f"{ref}: named in a claim but no axis report or PR comment has it")

    def _check_prose(self, where: str, text: str, words: int, sentence: bool = False):
        count = len(str(text).split())
        if count > words:
            self.gaps.append(f"{where}: {count} words, at most {words}; move the rest to detail")
        if sentence and len([s for s in re.split(r"[.!?](?:\s|$)", _without_abbreviations(text)) if s.strip()]) > 1:
            self.gaps.append(f"{where}: one sentence only")
        bare = _bare_code(text)
        if bare:
            self.gaps.append(f"{where}: put code in backticks: {', '.join(bare)}")

    def _check_claim(self, claim: dict):
        where = f"claims/{claim['id']}.json"
        verdict = claim.get("verdict")
        if verdict not in ("finding", "smaller", "disproved"):
            self.gaps.append(f"{where}: verdict must be finding, smaller, or disproved")
            return
        for key in ("title", "file", "line", "detail"):
            if not claim.get(key):
                self.gaps.append(f"{where}: no {key}")
        self._check_prose(f"{where} title", claim.get("title", ""), FINDING_LIMITS["title"])
        if verdict != "disproved" and claim.get("tag") not in TAGS:
            self.gaps.append(f"{where}: tag {claim.get('tag')!r} is not one of the tags in report.py TAGS")
        self._check_evidence(where, claim)
        fix = claim.get("fix") or {}
        if verdict == "smaller":
            if claim.get("priority") not in PRIORITIES:
                self.gaps.append(f"{where}: priority must be one of {', '.join(PRIORITIES)}")
            if fix.get("kind") == "direct" and fix.get("text"):
                self._check_prose(f"{where} fix.text", fix["text"], SMALLER_FIX_WORDS, sentence=True)
                if NO_CHANGE.match(fix["text"]):
                    self.gaps.append(f"{where}: a smaller fix that changes nothing is disproved, not smaller")
            else:
                self.gaps.append(f"{where}: a smaller fix needs fix.kind direct with fix.text")
        if verdict == "finding":
            self._check_finding(where, claim, fix)

    def _check_evidence(self, where: str, claim: dict):
        if not claim.get("evidence"):
            self.gaps.append(f"{where}: no evidence")
        for item in claim.get("evidence", []):
            problem = self._evidence_problem(item)
            if problem:
                self.gaps.append(f"{where}: evidence {problem}")
            else:
                self._check_prose(f"{where} evidence note", item["note"], EVIDENCE_NOTE_WORDS)

    def _check_finding(self, where: str, claim: dict, fix: dict):
        if not claim.get("why"):
            self.gaps.append(f"{where}: no why")
        for key in ("why", "reach_path", "belongs_in"):
            if claim.get(key):
                self._check_prose(f"{where} {key}", claim[key], FINDING_LIMITS[key], sentence=key == "why")
        if claim.get("reverses"):
            self._check_prose(f"{where} reverses", claim["reverses"], FINDING_LIMITS["why"])
        if claim.get("reach") not in ("reachable", "edge-only", "hypothetical"):
            self.gaps.append(f"{where}: reach must be reachable, edge-only, or hypothetical")
        if claim.get("reach") == "reachable" and not claim.get("reach_path"):
            self.gaps.append(f"{where}: reachable needs reach_path")
        if not claim.get("belongs_in"):
            self.gaps.append(f"{where}: no belongs_in")
        needed = {"direct": ("text",), "redesign": ("chosen", "rejected")}.get(fix.get("kind"))
        if needed is None:
            self.gaps.append(f"{where}: fix.kind must be direct or redesign")
            return
        for key in needed:
            if not fix.get(key):
                self.gaps.append(f"{where}: a {fix['kind']} fix needs fix.{key}")
            else:
                self._check_prose(f"{where} fix.{key}", fix[key], FIX_LIMITS[key])

    def _evidence_problem(self, item: dict) -> str | None:
        if item.get("url", "").startswith("https://"):
            return None if item.get("note") else f"{item['url']} has no note"
        path, line = item.get("file"), item.get("line")
        if not (path and isinstance(line, int) and item.get("note")):
            return "needs file, line, and note, or an https url and note"
        lines = _line_count(None if self.target.get("worktree") else self.target.get("head"), path)
        if lines is None:
            return f"{path} does not exist at head"
        if not 1 <= line <= lines:
            return f"{path}:{line} is past the end of the file at head"
        return None

    def verdict(self, incomplete: bool) -> str:
        findings = self.complete_claims("finding")
        if incomplete:
            return "incomplete"
        if any(c["fix"]["kind"] == "redesign" for c in findings):
            return "redesign"
        if findings:
            return "changes"
        return "smaller" if self.complete_claims("smaller") else "ready"

    def complete_claims(self, verdict: str) -> list[dict]:
        return [c for c in self.claims if c.get("verdict") == verdict and self._complete(c)]

    def _complete(self, claim: dict) -> bool:
        return not any(gap.startswith(f"claims/{claim['id']}.json") for gap in self.gaps)

    def link(self, path: str, line: int) -> str:
        label = f"`{path}:{line}`"
        repo, head = self.target.get("repo"), self.target.get("head")
        if self.target.get("pushed") and repo:
            return f"[{label}](https://github.com/{repo}/blob/{head}/{path}#L{line})"
        return label


@functools.cache
def _line_count(head: str | None, path: str) -> int | None:
    if head is None:
        file = Path(path)
        return len(file.read_text().splitlines()) if file.is_file() else None
    shown = subprocess.run(["git", "show", f"{head}:{path}"], capture_output=True, text=True)
    return len(shown.stdout.splitlines()) if shown.returncode == 0 else None


def _without_code(text: str) -> str:
    return re.sub(r"`[^`]*`", " ", str(text))


def _without_abbreviations(text: str) -> str:
    return re.sub(r"\b(?:e\.g|i\.e|etc|vs)\.", "", _without_code(text))


def _bare_code(text: str) -> list[str]:
    prose = _without_code(text)
    found = [match.group(0) for pattern in CODE_PATTERNS for match in pattern.finditer(prose)]
    return list(dict.fromkeys(found))


def _claim_order(stem: str):
    return (0, int(stem)) if stem.isdigit() else (1, stem)


def render(review: Review, incomplete: bool) -> str:
    verdict = review.verdict(incomplete)
    target = review.target
    pr = f" #{target['pr']}" if target.get("pr") else ""
    repo = f"`{target['repo']}`{pr} · " if target.get("repo") else ""
    head = "working tree" if target.get("worktree") else f"`{target.get('head')}`"
    out = [f"**{VERDICTS[verdict]}.** {repo}`{target.get('base')}`...{head}"]
    if review.summary:
        out.append(review.summary)
    if incomplete:
        out += ["", "**Gaps:**", *[f"- {gap}" for gap in review.gaps]]
    out += ["", _checked_line(review), _not_checked_line(review)]

    findings, disproved = review.complete_claims("finding"), review.complete_claims("disproved")
    smaller = sorted(review.complete_claims("smaller"), key=lambda c: PRIORITIES.index(c["priority"]))
    numbers = {claim["id"]: n for n, claim in enumerate(findings, 1)}
    out += ["", "## Findings", ""]
    out += _findings(review, findings) if findings else ["No major issues found."]
    out += ["", "## Smaller fixes", ""]
    out += [
        f"- **{c['priority']}** · {review.link(c['file'], c['line'])} · {c['tag']}: {_lower_first(c['fix']['text'])}" for c in smaller
    ] or ["None."]
    out += ["", "## Disproved", ""]
    out += [f"- \"{c['title']}\" ({_sources(review, c)}) ({_evidence_link(review, c)})" for c in disproved] or ["None."]
    out += ["", "## Next steps", "", *_next_steps(findings, smaller, numbers, verdict)]
    if review.principles:
        applied = " · ".join(f"{p['name']} ({p['choice']})" for p in review.principles)
        out += ["", f"**Principles applied:** {applied}."]
    if QUESTIONS[verdict]:
        out += ["", QUESTIONS[verdict]]
    return "\n".join(out) + "\n"


def _checked_line(review: Review) -> str:
    parts = [name.capitalize() for name, axis in review.axes.items() if axis and axis.get("status") == "ran"]
    parts.append("Claims")
    if review.comments:
        parts.append("PR comments")
    for category in CHECK_CATEGORIES:
        ran = [c for c in review.checks if c.get("category") == category and c.get("status") != "blocked"]
        if ran:
            failed = any(c.get("exit_code") != 0 for c in ran)
            parts.append(category.capitalize() + (" ✗" if failed else ""))
    return "**Checked:** " + " · ".join(parts)


def _not_checked_line(review: Review) -> str:
    blocked = [(name.capitalize(), axis) for name, axis in review.axes.items() if axis and axis.get("status") == "blocked"]
    blocked += [(c.get("name", "?"), c) for c in review.checks if c.get("status") == "blocked"]
    items = [f"{name} ({item.get('error')})" for name, item in blocked]
    return "**Not checked:** " + (" · ".join(items) if items else "none")


def _findings(review: Review, findings: list[dict]) -> list[str]:
    redesigns = [c for c in findings if c["fix"]["kind"] == "redesign"]
    out = []
    for n, claim in enumerate(findings, 1):
        fix = claim["fix"]
        fix_text = f"direct. {fix['text']}" if fix["kind"] == "direct" else f"redesign, see Next steps {redesigns.index(claim) + 1}."
        reach = claim["reach"] + (f", {claim['reach_path']}" if claim.get("reach_path") else "")
        if n > 1:
            out.append("")
        out += [
            f"{n}. **{claim['title']}** · {claim['tag']} · {_sources(review, claim)} ({review.link(claim['file'], claim['line'])})",
            f"   {claim['why']}",
            f"   - **Reach:** {reach}",
            f"   - **Belongs in:** {claim['belongs_in']}",
            f"   - **Fix:** {fix_text}",
        ]
        if claim.get("reverses"):
            out.append(f"   - **Reverses:** {claim['reverses']}")
    return out


def _next_steps(findings, smaller, numbers, verdict) -> list[str]:
    steps = []
    redesigns = [c for c in findings if c["fix"]["kind"] == "redesign"]
    for claim in redesigns:
        fix = claim["fix"]
        steps.append(f"**Redesign: {claim['title']}** (Finding {numbers[claim['id']]}). {fix['chosen']} Rejected: {fix['rejected']}")
    direct_numbers = [str(numbers[c["id"]]) for c in findings if c["fix"]["kind"] == "direct"]
    direct = [("Finding " if len(direct_numbers) == 1 else "Findings ") + _join(direct_numbers)] if direct_numbers else []
    if smaller:
        direct.append("the smaller fix" if len(smaller) == 1 else f"the {len(smaller)} smaller fixes")
    if direct:
        steps.append(f"**Fix directly:** {_join(direct)}.")
    if redesigns:
        files = sorted({c["file"] for c in redesigns})
        steps.append(f"**Re-review** {_join([f'`{f}`' for f in files])} after the redesign.")
    if verdict == "incomplete":
        steps.insert(0, "**Close the gaps** listed at the top, then rerun the report.")
    if not steps:
        return ["Nothing to change. Merge when CI is green."]
    return [f"{n}. {step}" for n, step in enumerate(steps, 1)]


def _sources(review: Review, claim: dict) -> str:
    names = []
    for ref in claim.get("from", []):
        kind, number = ref.split(":")
        if kind == "comment":
            names.append(f"raised by `{review.comments[int(number) - 1].get('author', 'a reviewer')}`")
        else:
            names.append(f"{kind.capitalize()} axis")
    return ", ".join(dict.fromkeys(names))


def _evidence_link(review: Review, claim: dict) -> str:
    item = claim["evidence"][0]
    return f"[source]({item['url']})" if "url" in item else review.link(item["file"], item["line"])


def _lower_first(text: str) -> str:
    return text[0].lower() + text[1:] if text[:2].istitle() else text


def _join(items: list[str]) -> str:
    return items[0] if len(items) == 1 else ", ".join(items[:-1]) + " and " + items[-1]


def run(folder: Path, incomplete: bool) -> int:
    review = Review(folder)
    if review.gaps and not incomplete:
        print("Not ready. Fix each gap and rerun, or pass --incomplete when one cannot be closed:")
        for gap in review.gaps:
            print(f"- {gap}")
        return 1
    report = render(review, incomplete=bool(review.gaps))
    sys.stdout.write(report)
    (folder / "report.md").write_text(report)
    for name in BULK_FILES:
        (folder / name).unlink(missing_ok=True)
    for earlier in folder.resolve().parent.glob(".code-review-*"):
        if earlier.is_dir() and earlier != folder.resolve():
            shutil.rmtree(earlier)
    return 0


def selftest() -> int:
    fixtures = Path(__file__).parent / "fixtures"
    failures = []
    with tempfile.TemporaryDirectory() as tmp:
        base_repo = Path(tmp) / "base"
        shutil.copytree(fixtures / "_base" / "tree", base_repo)
        git = lambda *args: subprocess.run(["git", "-C", str(base_repo), *args], check=True, capture_output=True)
        git("init", "-q")
        git("add", "-A")
        git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "head")
        git("tag", json.loads((fixtures / "_base" / "review" / "target.json").read_text())["head"])
        for case in sorted(p for p in fixtures.iterdir() if p.is_dir() and p.name != "_base"):
            repo = Path(tmp) / case.name
            shutil.copytree(base_repo, repo)
            if (case / "tree").exists():
                shutil.copytree(case / "tree", repo, dirs_exist_ok=True)
            folder = repo / ".review"
            shutil.copytree(fixtures / "_base" / "review", folder)
            if (case / "review").exists():
                shutil.copytree(case / "review", folder, dirs_exist_ok=True)
            for removed in (case / "removed.txt").read_text().split() if (case / "removed.txt").exists() else []:
                (folder / removed).unlink()
            (folder / "diff.patch").write_text("diff\n")
            earlier = repo / ".code-review-old"
            earlier.mkdir()
            flags = ["--incomplete"] if (case / "incomplete").exists() else []
            result = subprocess.run([sys.executable, __file__, *flags, str(folder)], cwd=repo, capture_output=True, text=True)
            if result.returncode == 0 and ((folder / "diff.patch").exists() or not (folder / "report.md").exists()):
                failures.append(f"{case.name}: after rendering, expected report.md kept and diff.patch removed")
            if result.returncode == 0 and earlier.exists():
                failures.append(f"{case.name}: earlier review folder left behind")
            expected = (case / "expected.txt").read_text()
            if result.stdout != expected:
                failures.append(f"{case.name}: output differs\n--- expected\n{expected}--- got\n{result.stdout}")
    for failure in failures:
        print(failure)
    print("selftest ok" if not failures else f"{len(failures)} selftest case(s) failed")
    return 1 if failures else 0


if __name__ == "__main__":
    if sys.argv[1:] == ["--selftest"]:
        sys.exit(selftest())
    args = sys.argv[1:]
    incomplete = "--incomplete" in args
    folders = [a for a in args if a != "--incomplete"]
    if len(folders) != 1:
        sys.exit(__doc__)
    sys.exit(run(Path(folders[0]), incomplete))
