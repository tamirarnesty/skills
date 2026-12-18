---
name: code-review
description: "Review a PR, branch, or local diff for Standards, Spec, and Simplicity in parallel sub-agents, then report the issues with root-cause fixes and next steps. Use when the user asks to review a PR (URL or number), a branch, local changes, or \"review since X\"."
metadata:
  upstream: "mattpocock/skills@a496f55 skills/engineering/code-review"
  changes: "Adds the Simplicity axis and the context system; verifies every finding and existing PR comment against code, upstream services, neighbouring PRs, and recorded decisions; each step writes its results to a review folder and a bundled report.py refuses to render until every claim has resolvable evidence, then renders a fixed report of findings, smaller fixes, disproved claims, and next steps; stacked-PR fixed point; briefs disclosed to sibling files."
---

Review the diff between the PR's head and a **fixed point** along three axes. Run each axis in its own sub-agent (`Agent` in Claude Code, `Task` in Cursor) so no axis masks another:

- **Standards**: does the code follow the repo's documented standards and the user's recorded preferences?
- **Spec**: does it do what the ticket asked?
- **Simplicity**: is it the least code in the most familiar shape, reusing what already exists?

Then verify every finding and every comment already on the PR. Each step writes its results as files in the review folder, and [`report.py`](report.py) renders the final report from them. It refuses while anything is unverified, skipped, too long, or has code outside backticks.

## 1. Pin the fixed point

The fixed point is what the user named: a SHA, branch, tag, or `HEAD~5`.

For a PR URL or number, the fixed point is the PR's base, from `gh pr view <pr> --json baseRefName,headRefName`. In a stack, that base is the parent PR's head. Run `git fetch` so both tips are current.

Review the PR's head. Check it out, or read files with `git show <head>:<path>`.

Write the diff and log once, into a hidden review folder in the working directory named for the fixed-point and head SHAs. A session may always write there, unlike `/tmp`, and the folder's own `.gitignore` keeps git from seeing it. Every sub-agent reads these two files, so each review fetches the diff once:

```sh
dir=".code-review-$(git rev-parse --short <fixed-point>)-$(git rev-parse --short <head>)-$(date +%s)"
mkdir -p "$dir" && printf '*\n' > "$dir/.gitignore"
git diff <fixed-point>...<head> > "$dir/diff.patch"
git log <fixed-point>..<head> --oneline > "$dir/log.txt"
```

Write `$dir/target.json`: `{"repo": "<owner>/<name>", "pr": <number or null>, "base": "<short fixed-point sha>", "head": "<short head sha>", "pushed": <true when head is on the remote>}`.

Each run gets a fresh folder, so nothing from an earlier or crashed run carries over. With neither a fixed point nor a PR given, ask the user for one. Done when `git rev-parse <fixed-point>` resolves, `diff.patch` is non-empty, and `target.json` exists.

## 2. Gather the sources

- **Spec**: take the first of these that exists. Every PR has a spec this way, so ask the user only for a branch or local diff with none of them.
  1. The ticket linked from the PR, branch, or commit messages. Read it through the tracker doc. When there is no tracker doc, tell the user to run `/setup-tstack`.
  2. A spec path the user gave.
  3. A spec under `docs/`, `specs/`, or `.scratch/` that matches the branch.
  4. The PR description, plus the descriptions of the PRs it stacks on.
- **Standards**: every file in the repo that says how code is written. Include each of `CODING_STANDARDS.md`, `CONTRIBUTING.md`, `docs/STANDARDS.md`, `AGENTS.md`, and `CLAUDE.md` that exists. When `AGENTS.md` points to an org manifest, include the standards it selects.
- **Context system**: the user's recorded preferences and past decisions, wherever this session reaches them. That can be a memory vault through its connector or repo, a Notion workspace, or the harness's memory files.
  Collect each note that bears on what the diff touches, with its citation. A recorded preference ranks with a documented repo standard.
- **Review comments**: every comment already on the PR, human and bot (`gh api repos/<owner>/<repo>/pulls/<pr>/comments` and `gh pr view <pr> --comments`). Write them to `$dir/comments.json` as `[{"author", "file", "line", "body"}]`, in order. Each is a claim to verify in step 4.
- **Neighbours**: for a stacked PR, the PRs above it. Note how they use this diff and which later fixes touch it.
- **Precedent inputs**: the repo's GitHub org (`gh repo view --json owner`) and its dependency manifests, such as `package.json`, `pyproject.toml`, and `mix.exs`.

Record each source you could not reach in `$dir/checks.json` as `{"name", "status": "blocked", "attempt", "error"}`: what you tried and the error it returned, in 12 words or fewer. Done when you have collected each source or recorded it as blocked.

## 3. Run the three axes in parallel

Issue all three sub-agent calls in one batch. Wait for every report. Each prompt holds:

1. The head SHA.
2. The absolute paths of `diff.patch` and `log.txt` from step 1, with the instruction to read the diff and log from those files, never from a fresh `git diff` or `git log`, and to read files at head with `git show <head>:<path>`.
3. The axis's sources from step 2.
4. The instruction to read its brief, with the brief's absolute path.
5. The instruction to write its report to `$dir/axis-<name>.json` as `{"status": "ran", "claims": [{"title", "tag", "file", "line", "body"}]}`, or `{"status": "blocked", "attempt", "error"}` when it could not run.

Each axis takes these sources and this brief:

- **Standards**: the standards files and context-system notes. Brief: [`brief-standards.md`](brief-standards.md).
- **Spec**: the spec's path or fetched contents. Brief: [`brief-spec.md`](brief-spec.md).
- **Simplicity**: the org, the manifests, and how to reach the context system. Brief: [`brief-simplicity.md`](brief-simplicity.md).

Done when `axis-standards.json`, `axis-spec.json`, and `axis-simplicity.json` exist.

## 4. Verify every claim and run the checks

The claims are every axis claim (`standards:1` is the first claim in `axis-standards.json`) and every PR comment (`comment:1` is the first in `comments.json`). Merge claims that share a root cause. Check them in sub-agents (`Agent` in Claude Code, `Task` in Cursor), one per claim or one batch. Each prompt holds the head SHA, the paths, and the instruction from step 3's item 2.

For each merged claim, read the code at head, the neighbouring PRs, and the source of any upstream service it depends on (`gh` when it is not cloned). Write `$dir/claims/<n>.json`, numbered in the order to fix them. The report shows only the short fields, so a reader takes in each claim at a glance. `detail` holds everything else, for when the user asks.

- `from`: the claim references it covers, such as `["spec:1", "comment:2"]`.
- `title` (10 words at most), `file`, `line`.
- `tag`: one of `TAGS` in `report.py`. The Spec, Standards, and Simplicity briefs name theirs. `Bug` covers a defect none of them fits.
- `detail`: the full reasoning, line lists, and alternatives. Never shown in the report.
- `evidence`: `[{"file", "line", "note"}]` at head, or `{"url", "note"}` for code outside the repo. Each note is 15 words at most.
- `verdict`, with its fields:
  - `finding`, a change the PR needs: `why` (one sentence, 30 words at most), `reach` (`reachable` with a `reach_path` of 12 words at most, `edge-only`, or `hypothetical`), `belongs_in` (8 words at most), and `fix`. The fix changes the source of the problem: `{"kind": "direct", "text"}`, or `{"kind": "redesign", "chosen", "rejected"}`, each 25 words at most and `rejected` 20. Add `reverses` when the fix would undo a recorded context-system decision.
  - `smaller`: `priority` (`required`, `should`, `nit`, or `optional`) and `fix` as `{"kind": "direct", "text"}`, one instruction of 20 words at most. A claim that needs no change is `disproved`, not a smaller fix.
  - `disproved`: the evidence is what disproves it.

Put every identifier, path, `file:line`, command, and flag in backticks in every field except `detail`.

Run the repo's lint and the tests for the changed files through the project's scripts. Append each to `checks.json` as `{"name", "category", "command", "exit_code"}`, with `category` one of `lint`, `tests`, `typecheck`, or `build`. Lint and tests are required. Record one you cannot run as blocked.

Done when every claim reference sits in a `claims/` file and every check is in `checks.json`.

## 5. Render the report

Write `$dir/summary.txt`: one sentence of 30 words at most on why the review reached its verdict. When principles shaped the review, write `$dir/principles.json` as `[{"name", "choice"}]`, each choice 8 words at most.

Run `python3 <this skill's folder>/report.py "$dir"` from the repo. When it exits 1, close each gap it lists and run it again. After two failed runs it renders the report as **Review incomplete** with the gaps listed.

Send its output as your final message, unchanged, with nothing before or after it. The script keeps `report.md` and the `claims/` files, deletes the bulky diff, and deletes every earlier `.code-review-*` folder.

Done when the report is sent.

## Follow-up questions

When the user asks about a finding, smaller fix, or disproved claim, read its `claims/<n>.json` in the review folder and answer from `detail` and `evidence`.
