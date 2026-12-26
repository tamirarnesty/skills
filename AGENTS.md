# Agent instructions

## Layout

- Skills live at `plugins/tstack/skills/<name>/SKILL.md`, one level deep; folder name matches skill `name`.
- Reviewer agents for Claude Code live at `plugins/tstack/agents/<name>.md`. Only the `code-review` skill starts them.
- First skill from an upstream source: add its license to `THIRD_PARTY_LICENSES.md`.
- Keep `name` and `description` identical on every manifest under `plugins/tstack` and both root `marketplace.json` files. Keep `version` identical on the four platform `plugin.json` files; bump together. Marketplace entries omit `version`.

## Writing a skill

Read `plugins/tstack/skills/writing-for-agents/SKILL.md` first. One skill for every harness; name `AskUserQuestion` / `Agent` (Claude Code) and `AskQuestion` / `Task` (Cursor). Raise before a second copy if harness instructions would diverge. Name for `/tstack:` (short verb or noun, no `to-` prefix). Forks record `metadata.upstream` and `metadata.changes`.

## Verify

`python3 scripts/check-manifests.py`. `python3 scripts/lint-prose.py`. `python3 tests/code_review/test_report.py`. `claude plugin validate plugins/tstack`. `agy plugin validate plugins/tstack` without `--strict`. `claude --plugin-dir plugins/tstack` lists `tstack:<name>`.