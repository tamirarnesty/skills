# Agent instructions

## Layout

- Skills live at `plugins/tstack/skills/<name>/SKILL.md`, one level deep; folder name matches skill `name`.
- Reviewer agents for Claude Code live at `plugins/tstack/agents/<name>.md`. Only the `code-review` skill starts them.
- First skill from an upstream source: add its license to `THIRD_PARTY_LICENSES.md`.
- Keep `name` and `description` identical on every manifest under `plugins/tstack` and both root `marketplace.json` files. Keep `version` identical on the four platform `plugin.json` files; bump together. Marketplace entries omit `version`.

## Versioning

- **Minor:** a skill is added, removed or renamed, or works differently.
- **Patch:** a fix or rewording that leaves the workflow the same.
- **No bump:** only tests, the README or repo settings change.
- **Stacked PRs:** one bump, in the top PR, sized to the biggest change in the stack.
- **1.0.0:** when the owner calls it stable. From then on, removing or renaming a skill is a major.

## Writing a skill

Read `plugins/tstack/skills/writing-for-agents/SKILL.md` first. One skill for every harness; name `AskUserQuestion` / `Agent` (Claude Code) and `AskQuestion` / `Task` (Cursor). Raise before a second copy if harness instructions would diverge. Name for `/tstack:` (short verb or noun, no `to-` prefix). Forks record `metadata.upstream` and `metadata.changes`.

## Verify

`python3 scripts/check-manifests.py`. `python3 scripts/lint-prose.py`. `python3 tests/code_review/test_report.py`. `claude plugin validate plugins/tstack`. `agy plugin validate plugins/tstack` without `--strict`. `claude --plugin-dir plugins/tstack` lists `tstack:<name>`.