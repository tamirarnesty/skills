---
name: code-review
description: "Review a PR, branch, or local diff for Standards, Spec, Simplicity, and Correctness with two isolated reviewers, verify every claim, then report the issues with root-cause fixes and next steps. Use when the user asks to review a PR (URL or number), a branch, local changes, or \"review since X\"."
metadata:
  upstream: "mattpocock/skills@665a2d0 skills/engineering/code-review"
  changes: "Adds the Simplicity and Correctness axes, the context system, claim verification, and PR review, run by two reviewers and one checker; report.py validates the review folder and renders a fixed report."
---

Review the diff between the PR's head and a **fixed point** on four axes, each against its brief:

- **Standards** ([`brief-standards.md`](brief-standards.md)): the repo's documented standards and the user's recorded preferences.
- **Spec** ([`brief-spec.md`](brief-spec.md)): what the ticket asked.
- **Simplicity** ([`brief-simplicity.md`](brief-simplicity.md)): the least code, in the most familiar shape, doing no wasted work, with a test on each new behaviour.
- **Correctness** ([`brief-correctness.md`](brief-correctness.md)): inputs or states where the code does the wrong thing.

Two reviewers cover the four axes. A **bug reviewer** takes Correctness. A **fit reviewer** takes Spec, Standards and Simplicity in one pass.

Then verify every claim, from the axes and from comments already on the PR. Each step writes files into a review folder, and [`report.py`](report.py) renders the report from them.

## 1. Pin the fixed point

The fixed point is what the user named: a SHA, branch, tag, or `HEAD~5`. For a PR, it is the PR's base (`gh api repos/<owner>/<repo>/pulls/<pr>`), which in a stack is the parent PR's head. Run `git fetch`. With neither a fixed point nor a PR, ask the user for one.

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

  Write the ticket or spec text, and every decision the user gave in this conversation, to `$dir/spec.md`. The reviewers read that file and have no tracker access.
- **Standards**: `CODING_STANDARDS.md`, `CONTRIBUTING.md`, `docs/STANDARDS.md`, `AGENTS.md`, `CLAUDE.md`, and any org manifest `AGENTS.md` points to.
- **Context system**: the user's recorded preferences and decisions that bear on the diff, from whatever memory this session reaches. A recorded preference ranks with a documented standard. Quote each one in `$dir/context.md`, since the reviewers start fresh and cannot reach that memory.
- **Review comments**: every human and bot comment that says something about the code (`gh api repos/<owner>/<repo>/pulls/<pr>/comments` and the same path under `issues`), written in order to `$dir/comments.json` as `[{"author", "file", "line", "body"}]`. Leave out deployment and status posts.
- **Neighbours**: for a stacked PR, the PRs above it and how they use this diff, added to `$dir/context.md`. With no preference and no neighbour, write "None." there.
- **Precedent inputs**: the repo's GitHub org and its dependency manifests.

Record a source you could not reach in `$dir/checks.json` as `{"name", "status": "blocked", "attempt", "error"}`.

## 3. Run the checks

Get the result of the repo's lint, and of the tests for the changed files, at the head. For a PR whose CI has finished both at that commit, use its results (`gh api repos/<owner>/<repo>/commits/<head>/check-runs`). Otherwise run them: CI has not seen uncommitted work. Append each to `checks.json` as `{"name", "category", "command", "exit_code"}`, with 0 for a CI success.

Stop here when a check fails at the head and passes at the fixed point. Tell the user which one, with its first error, and start no reviewer: a failing diff is about to change. A check that cannot run here is `blocked`, and does not stop the review.

## 4. Review the four axes

Pick the **depth** from the diff:

- **Risky**: a mistake here would expose or lose data, or leave damage that a revert does not undo. Common areas are access control, secrets, data migration, deletion, writes that can overlap, and calls that act on an outside system.
- **Normal**: everything else.

Start both reviewers in one batch in the foreground, each with a fresh context window, not a fork of this conversation. In Claude Code they are the `tstack:bug-reviewer` and `tstack:fit-reviewer` agents (`Agent`), and a risky diff passes `effort: high` to the bug reviewer. In a harness without these agents, start two plain sub-agents (`Task` in Cursor), each with the body of the matching file in [`agents/`](../../agents/) as its instructions.

Give each the repo path, the head SHA, the review folder, and its briefs' absolute paths. Give the fit reviewer the standards files too. The rest of its sources, `spec.md` and `context.md`, are in the folder. Each sees only the diff and its own sources, so neither judges through the other's findings.

Each axis gets its own file, `$dir/axis-<name>.json`, as `{"status": "ran", "claims": [{"title", "tag", "file", "line", "body"}]}`, or `{"status": "blocked", "attempt", "error"}`.

## 5. Verify every claim

Every axis claim (`standards:1` is the first in `axis-standards.json`) and every PR comment (`comment:1`) is a claim. Merge claims that share a root cause.

Split them by what a wrong verdict costs:

- **Claims that could block the merge**: tags `Bug`, `Missing` and `Wrong`, and any comment that reports a bug. Verify these in one foreground `tstack:claim-checker`, started fresh, that gets the claims, the paths, the head SHA, and the claim shape and limits below, not the reviewers' reasoning, so the check is independent of whoever raised each claim. In a harness without that agent, start one plain sub-agent with the body of [`claim-checker.md`](../../agents/claim-checker.md) as its instructions. With no such claim, start no checker.
- **The rest**: verify them yourself against the code at head.

For each claim, read the code at head, the neighbouring PRs, and any upstream source it depends on, then write `$dir/claims/<n>.json`, numbered in fix order:

- `from`: the references it covers, such as `["spec:1", "comment:2"]`.
- `title`, `file`, `line`, `tag` (from `TAGS` in `report.py`), `evidence` (`[{"file", "line", "note"}]` at head, or `{"url", "note"}`), and `detail`: the facts and code behind the verdict, enough to answer a follow-up question. The report never shows it.
- `verdict`:
  - `finding`, a change the PR needs: `why`, `reach` (`reachable` with `reach_path`, `edge-only`, or `hypothetical`), `belongs_in` (this PR, or the PR in the stack), and `fix` at the source of the problem: `{"kind": "direct", "text"}` or `{"kind": "redesign", "chosen", "rejected"}`. Add `reverses` when the fix undoes a recorded decision. When the claim holds against a shape others will copy or build on (a new file pattern, script, page or package), and the ticket or a standard added in this diff asked for it, use `redesign`, so the report puts it to the user. A leftover the ticket chose to keep, such as an unused export, is `smaller` and `optional`.
  - `smaller`: `priority` (`required`, `should`, `nit`, `optional`) and `fix` as one direct instruction. A claim needing no change is `disproved`. A real bug that was there before the diff is `optional`.
  - `disproved`: the evidence disproves it. A ticket that asks for a shape is not evidence that the shape is right.

Keep every shown field short, and put code in backticks. `report.py` refuses more words than this: `title` 10, `why` 30, `reach_path` 12, an evidence `note` 15, a finding's `fix` 25, a smaller `fix` 20. Anything longer goes in `detail`.

## 6. Render the report

Write `$dir/summary.txt`, one sentence on the verdict, and `$dir/principles.json` (`[{"name", "choice"}]`) when principles shaped the review. Run `python3 <this skill's folder>/report.py "$dir"` from the repo and close each gap it lists until it exits 0. If a gap cannot be closed, run it with `--incomplete`.

Send its output as your final message, unchanged.

## After the report

This skill only reports. The session that wrote the code applies the fixes, in one batch, after the report: every `finding` with a `direct` fix, and each `smaller` claim marked `required` or `should`. It skips a fix that would change intended behaviour or reach well outside the diff, and says so. A `redesign` is the user's call: it asks them before the PR is marked ready, and keeps the shape until they answer. Then it reruns the checks.

One review per head is enough. Review again only when a fix was a redesign. The second review's fixed point is the head the first one read, so it covers only what changed since.

## Follow-up questions

When the user asks about a claim, answer from its `claims/<n>.json` `detail` and `evidence`.
