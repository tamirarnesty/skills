---
name: code-review
description: "Review a PR, branch, or local diff for Standards, Spec, Simplicity, and Correctness in isolated parallel sub-agents, verify every claim, then report the issues with root-cause fixes and next steps. Use when the user asks to review a PR (URL or number), a branch, local changes, or \"review since X\"."
metadata:
  upstream: "mattpocock/skills@665a2d0 skills/engineering/code-review"
  changes: "Adds the Simplicity and Correctness axes, the context system, claim verification, and PR review; report.py validates the review folder and renders a fixed report."
---

Review the diff between the PR's head and a **fixed point** on four axes, each against its brief:

- **Standards** ([`brief-standards.md`](brief-standards.md)): the repo's documented standards and the user's recorded preferences.
- **Spec** ([`brief-spec.md`](brief-spec.md)): what the ticket asked.
- **Simplicity** ([`brief-simplicity.md`](brief-simplicity.md)): the least code in the most familiar shape.
- **Correctness** ([`brief-correctness.md`](brief-correctness.md)): inputs or states where the code does the wrong thing.

Then verify every claim, from the axes and from comments already on the PR. Each step writes files into a review folder, and [`report.py`](report.py) renders the report from them.

## 1. Pin the fixed point

The fixed point is what the user named: a SHA, branch, tag, or `HEAD~5`. For a PR, it is the PR's base (`gh pr view <pr> --json baseRefName,headRefName`), which in a stack is the parent PR's head. Run `git fetch`. With neither a fixed point nor a PR, ask the user for one.

Create the review folder:

```sh
dir=".code-review-$(git rev-parse --short <fixed-point>)-$(git rev-parse --short <head>)-$(date +%s)"
mkdir -p "$dir" && printf '*\n' > "$dir/.gitignore"
git log <fixed-point>..<head> --oneline > "$dir/log.txt"
```

For a PR, the head is the PR's head commit: write `git diff <fixed-point>...<head>` to `$dir/diff.patch` and read files with `git show <head>:<path>`. For local changes, the head is `HEAD` plus uncommitted work: write `git diff --merge-base <fixed-point>` to `$dir/diff.patch`, append each untracked file from `git ls-files --others --exclude-standard`, and read files from disk.

Stop here if `git rev-parse <fixed-point>` fails or `diff.patch` is empty, before any sub-agent starts.

Read the diff and log from these files, not from a fresh `git diff`. Write `$dir/target.json`: `{"repo": "<owner>/<name>", "pr": <number or null>, "base": "<short sha>", "head": "<short sha>", "pushed": <bool>, "worktree": <true for local changes>}`.

## 2. Gather the sources

- **Spec**: the first that exists:
  1. The ticket linked from the PR, branch, or commits, read through the tracker doc. With no tracker doc, tell the user to run `/setup-tstack`.
  2. A spec path the user gave.
  3. A matching spec under `docs/`, `specs/`, or `.scratch/`.
  4. The PR description and those of the PRs it stacks on.
- **Standards**: `CODING_STANDARDS.md`, `CONTRIBUTING.md`, `docs/STANDARDS.md`, `AGENTS.md`, `CLAUDE.md`, and any org manifest `AGENTS.md` points to.
- **Context system**: the user's recorded preferences and decisions that bear on the diff, from whatever memory this session reaches. A recorded preference ranks with a documented standard.
- **Review comments**: every human and bot comment (`gh api repos/<owner>/<repo>/pulls/<pr>/comments` and `gh pr view <pr> --comments`), written in order to `$dir/comments.json` as `[{"author", "file", "line", "body"}]`.
- **Neighbours**: for a stacked PR, the PRs above it and how they use this diff.
- **Precedent inputs**: the repo's GitHub org and its dependency manifests.

Record a source you could not reach in `$dir/checks.json` as `{"name", "status": "blocked", "attempt", "error"}`.

## 3. Review the four axes

Run each axis in its own sub-agent (`Agent` in Claude Code, `Task` in Cursor), all four in one batch in the foreground, whatever the diff size. Start each with a fresh context window, not a fork of this conversation. Each sees only the diff, its own sources, and its own brief, so no axis judges through another's findings. Give each the head SHA, the paths of `diff.patch` and `log.txt`, its sources, and its brief's absolute path.

Each axis writes its claims to `$dir/axis-<name>.json` as `{"status": "ran", "claims": [{"title", "tag", "file", "line", "body"}]}`, or `{"status": "blocked", "attempt", "error"}`.

## 4. Verify every claim and run the checks

Every axis claim (`standards:1` is the first in `axis-standards.json`) and every PR comment (`comment:1`) is a claim. Merge claims that share a root cause. Verify them in one foreground sub-agent, started fresh, that gets the claims, the paths, and the head SHA, not the axes' reasoning, so the check is independent of whoever raised each claim. For each claim it reads the code at head, the neighbouring PRs, and any upstream source it depends on, then writes `$dir/claims/<n>.json`, numbered in fix order:

- `from`: the references it covers, such as `["spec:1", "comment:2"]`.
- `title`, `file`, `line`, `tag` (from `TAGS` in `report.py`), `evidence` (`[{"file", "line", "note"}]` at head, or `{"url", "note"}`), and `detail`: the full reasoning, which the report never shows.
- `verdict`:
  - `finding`, a change the PR needs: `why`, `reach` (`reachable` with `reach_path`, `edge-only`, or `hypothetical`), `belongs_in` (this PR, or the PR in the stack), and `fix` at the source of the problem: `{"kind": "direct", "text"}` or `{"kind": "redesign", "chosen", "rejected"}`. Add `reverses` when the fix undoes a recorded decision.
  - `smaller`: `priority` (`required`, `should`, `nit`, `optional`) and `fix` as one direct instruction. A claim needing no change is `disproved`.
  - `disproved`: the evidence disproves it.

Keep every shown field short, and put code in backticks. Full reasoning goes in `detail`.

Run the repo's lint and the tests for the changed files, and append each to `checks.json` as `{"name", "category", "command", "exit_code"}`.

## 5. Render the report

Write `$dir/summary.txt`, one sentence on the verdict, and `$dir/principles.json` (`[{"name", "choice"}]`) when principles shaped the review. Run `python3 <this skill's folder>/report.py "$dir"` from the repo and close each gap it lists until it exits 0. If a gap cannot be closed, run it with `--incomplete`.

Send its output as your final message, unchanged.

## Follow-up questions

When the user asks about a claim, answer from its `claims/<n>.json` `detail` and `evidence`.
