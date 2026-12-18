# Gather PR evidence

Ground every claim in evidence read or run here. Reuse earlier evidence only when a prior `score-record` recorded it at the current `head_sha`. Evidence that exists only in conversation state does not count, so gather it again. `pr-walkthrough` reuses evidence gathered at the same `head_sha`. Print the current `head_sha` and the inputs you read: tickets, the diff and files, and the checks you ran.

Done when each item below is complete or recorded as a **gap**. A gap is an inspection you attempted and could not complete, quoted with its error, such as an inaccessible link, a truncated diff, or a failed command. Work you skipped is unfinished, not a gap.

1. Base and head revisions of the PR.
2. PR description and any author or agent notes.
3. Every linked ticket. Find linked tickets in the PR title, description, branch name, and commit messages. Read each one through the tracker doc, with its acceptance criteria, linked parent epic, and comments. When there is no tracker doc, tell the user to run `/setup-tstack`.
4. The complete diff against the base. Tools truncate large diffs, so confirm that the number of files in the diff matches the PR's changed-file count.
5. The code around each change, meaning its callers, dependencies, data flow, and existing tests. Read it from the first source that holds the head commit, in this order:
   1. The current working directory, when `git rev-parse HEAD` is the head SHA. A pr-dashboard launch runs in a worktree at head with dependencies installed.
   2. A local clone that contains it, checked with `git cat-file -e <head-sha>`. Read files with `git show <head-sha>:<path>`, without a checkout or fetch.
   3. `gh api "repos/<owner>/<repo>/contents/<path>?ref=<head-sha>" -H 'Accept: application/vnd.github.raw'`.
6. The full head-commit file for every function a finding cites, unless item 5 already read it at head, so `file:line` references rest on the code itself, not hunk offsets or the PR's own comments.
7. **Verify.** Run every check claimed in the PR's Testing section, plus the exact verification commands from the per-repo `.factory/checks.yml` when present. With that file absent, run the repo's cheap read-only checks for the changed files: lockfile check, typecheck, lint, and the tests next to the change. Run them at head. Use the working directory when it is at head. Otherwise use a throwaway directory or venv outside the user's checkout. A pipe hides the exit code, so capture each one directly with `; echo "exit=$?"`. A claim counts as verified only from your own run. The author's report of a run is still a claim.

Leave out which connector or MCP served each read. It carries no evidence about the code.
