---
name: code-review
description: "Review a PR, branch, or local diff for Standards, Spec, and Simplicity in parallel sub-agents, then report the issues with root-cause fixes and next steps. Use when the user asks to review a PR (URL or number), a branch, local changes, or \"review since X\"."
metadata:
  upstream: "mattpocock/skills@a496f55 skills/engineering/code-review"
  changes: "Adds the Simplicity axis and the context system; verifies every finding and existing PR comment against code, upstream services, neighbouring PRs, and recorded decisions before reporting; reports issues with reach labels and root-cause fixes, smaller fixes, disproved claims, and next steps; stacked-PR fixed point; briefs disclosed to sibling files."
---

Review the diff between the PR's head and a **fixed point** along three axes. Run each axis in its own sub-agent (`Agent` in Claude Code, `Task` in Cursor) so no axis masks another:

- **Standards**: does the code follow the repo's documented standards and the user's recorded preferences?
- **Spec**: does it do what the ticket asked?
- **Simplicity**: is it the least code in the most familiar shape, reusing what already exists?

Then verify every finding and every comment already on the PR before you report the issues to fix.

## 1. Pin the fixed point

The fixed point is what the user named: a SHA, branch, tag, or `HEAD~5`.

For a PR URL or number, the fixed point is the PR's base, from `gh pr view <pr> --json baseRefName,headRefName`. In a stack, that base is the parent PR's head. Run `git fetch` so both tips are current.

Review the PR's head. Check it out, or read files with `git show <head>:<path>`.

Write the diff and log once, into a hidden review folder in the working directory named for the fixed-point and head SHAs. A session may always write there, unlike `/tmp`, and the folder's own `.gitignore` keeps git from seeing it. Every sub-agent reads these two files, so each review fetches the diff once:

```sh
dir=".code-review-$(git rev-parse --short <fixed-point>)-$(git rev-parse --short <head>)"
mkdir -p "$dir" && printf '*\n' > "$dir/.gitignore"
git diff <fixed-point>...<head> > "$dir/diff.patch"
git log <fixed-point>..<head> --oneline > "$dir/log.txt"
```

A rerun at the same fixed point and head rewrites the same files. With neither a fixed point nor a PR given, ask the user for one. Done when `git rev-parse <fixed-point>` resolves and `diff.patch` is non-empty.

## 2. Gather the sources

- **Spec**: take the first of these that exists. Every PR has a spec this way, so ask the user only for a branch or local diff with none of them.
  1. The ticket linked from the PR, branch, or commit messages. Read it through the tracker doc. When there is no tracker doc, tell the user to run `/setup-tstack`.
  2. A spec path the user gave.
  3. A spec under `docs/`, `specs/`, or `.scratch/` that matches the branch.
  4. The PR description, plus the descriptions of the PRs it stacks on.
- **Standards**: every file in the repo that says how code is written. Include each of `CODING_STANDARDS.md`, `CONTRIBUTING.md`, `docs/STANDARDS.md`, `AGENTS.md`, and `CLAUDE.md` that exists. When `AGENTS.md` points to an org manifest, include the standards it selects.
- **Context system**: the user's recorded preferences and past decisions, wherever this session reaches them. That can be a memory vault through its connector or repo, a Notion workspace, or the harness's memory files.
  Collect each note that bears on what the diff touches, with its citation. A recorded preference ranks with a documented repo standard.
- **Review comments**: every comment already on the PR, human and bot (`gh api repos/<owner>/<repo>/pulls/<pr>/comments` and `gh pr view <pr> --comments`). Treat each as a claim to verify in step 4.
- **Neighbours**: for a stacked PR, the PRs above it. Note how they use this diff and which later fixes touch it.
- **Precedent inputs**: the repo's GitHub org (`gh repo view --json owner`) and its dependency manifests, such as `package.json`, `pyproject.toml`, and `mix.exs`.

Done when you have collected each source or recorded it as absent.

## 3. Run the three axes in parallel

Issue all three sub-agent calls in one batch. Wait for every report. Each prompt holds:

1. The head SHA.
2. The absolute paths of `diff.patch` and `log.txt` from step 1, with the instruction to read the diff and log from those files, never from a fresh `git diff` or `git log`, and to read files at head with `git show <head>:<path>`.
3. The axis's sources from step 2.
4. The instruction to read its brief, with the brief's absolute path.

Each axis takes these sources and this brief:

- **Standards**: the standards files and context-system notes. Brief: [`brief-standards.md`](brief-standards.md).
- **Spec**: the spec's path or fetched contents. Brief: [`brief-spec.md`](brief-spec.md). When there is no spec, skip this axis.
- **Simplicity**: the org, the manifests, and how to reach the context system. Brief: [`brief-simplicity.md`](brief-simplicity.md).

Done when every launched axis has returned its report.

## 4. Verify every claim

Merge the axis findings and the gathered review comments into one list of claims. Merge claims that share a root cause into one. Check each claim in its own sub-agent (`Agent` in Claude Code, `Task` in Cursor), or check all of them in one batched sub-agent.

Each prompt holds the head SHA, the paths, and the instruction from step 3's item 2.

Check each claim for:

- **Evidence**: read the code at head, the neighbouring PRs, and the source of any upstream service the claim depends on. When that source is not cloned, read it with `gh`. Cite file and line.
- **Decisions**: name any recorded context-system decision that the claim or its fix would reverse.
- **Reach**: trace the claim to a path users can take today. Label it **reachable** (with the path), **edge-only**, or **hypothetical**.
- **Verdict**: **invalid** (with the disproving evidence), **direct fix**, or **deeper change** (with where in the stack it belongs).

Done when every claim has a verdict and every invalid claim has its disproving evidence.

## 5. Report the issues and what to do

List the deeper changes as **Issues**, ordered by what to fix first. Give each its reach label and where in the stack it belongs. Put direct fixes under **Smaller fixes**. Put invalid claims under **Disproved**, one line each with the evidence.

```markdown
## Issues

1. **<issue in a few words>** · <tag> ([`file:line`](<permalink>))
   <what is wrong and what it causes, one or two sentences>
   **Reach:** <reachable: the path | edge-only | hypothetical> · **Belongs in:** <this PR, or the PR in the stack>
   **Fix:** <the change at the root cause, naming the existing pattern, library, or utility when there is one>

## Smaller fixes

- [`file:line`](<permalink>) · <tag>: <what to change>

## Disproved

- <claim, with its author> · <the evidence that disproves it, with `file:line`>

## Next steps

<which fixes to make now and in what order; for each deeper change, a proposed design (two shapes, the chosen one, and why) for the user to approve before any code; what to re-review after>
```

The **tag** names the kind of problem, carried over from the axis report. It is one of these:

- The smell, such as Duplicated Code or Feature Envy.
- The Simplicity lens: hand-rolled code, low-value test, or comment.
- The rule the code breaks: `STANDARDS.md` or the context-system note.

An issue merged from several findings lists each tag. A smaller fix carries its tag when it has one.

Each fix changes the source of the problem, which is the design, type, or shared code that lets it happen. When several issues share one source, the next steps fix it once.

Then delete the review folder from step 1 by its full name, since `$dir` does not outlive the shell that set it: `rm -rf .code-review-<fixed-point-sha>-<head-sha>`.

Done when every claim sits in Issues, Smaller fixes, or Disproved, the next steps tell the user what to do next, and the review folder is gone.
