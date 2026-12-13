# Gather PR evidence

Ground every claim in evidence read or run here. Reuse gathered evidence only when it is available and the `head_sha` recorded for it in the prior `score-record` equals the current `head_sha`; conversation state alone never counts as availability — gather the evidence. `pr-walkthrough` reuses evidence gathered at the same `head_sha`. Print the current `head_sha` and the list of inputs read (tickets, diff and files, checks run) in the output.

Done when each item below is complete or recorded as a **gap**. Record a gap for an inspection attempted and not completed, quoted with its error: an inaccessible link, a truncated diff, a command that failed. Skipped work stays unfinished; it never becomes a gap.

1. Base and head revisions of the PR.
2. PR description and any author or agent notes.
3. Every linked ticket. Find linked tickets in the PR title, description, branch name, and commit messages; read each one through the tracker doc, with its acceptance criteria, linked parent epic, and comments. When there is no tracker doc, tell the user to run `/setup-tstack`.
4. The complete diff against the base. Confirm the number of files in the diff matches the PR's changed-file count; tools truncate large diffs.
5. The surrounding code each change touches — callers, dependencies, data flow, and existing tests — from the first source holding the head commit, in this order:
   - the current working directory, when `git rev-parse HEAD` is the head SHA (a pr-dashboard launch runs in a worktree at head with dependencies installed);
   - a local clone that contains it (`git cat-file -e <head-sha>`), reading with `git show <head-sha>:<path>` (no checkout or fetch);
   - `gh api "repos/<owner>/<repo>/contents/<path>?ref=<head-sha>" -H 'Accept: application/vnd.github.raw'`.
6. The full head-commit file for every function a finding cites, so `file:line` references rest on the code itself, not hunk offsets or the PR's own comments.
7. **Verify.** Run every check claimed in the PR's Testing section, plus the exact verification commands from the per-repo `.factory/checks.yml` when present. With that file absent, run the repo's cheap read-only checks for the changed files: lockfile check, typecheck, lint, and the tests next to the change. Run at head: in the working directory when it is at head, otherwise in a throwaway directory or venv outside the user's checkout. Capture each exit code directly with `; echo "exit=$?"`; a pipe hides it. A claim counts as verified only from your own run; the author's report of a run is a claim.

Keep tool routing — which connector or MCP served a read — out of the output. It carries no evidence about the code.
