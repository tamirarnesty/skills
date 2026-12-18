# Agent instructions

This repo is the `tstack` plugin: one set of skills that loads in Claude Code, Cursor, and any harness that reads the Agent Skills standard (agentskills.io).

## Layout

- `plugins/tstack/skills/<name>/SKILL.md`, one level deep. `name` matches the folder.
- Manifests: `plugins/tstack/plugin.json` (Agent Plugins standard, schema fields only), `plugins/tstack/.claude-plugin/plugin.json`, `plugins/tstack/.cursor-plugin/plugin.json`, `plugins/tstack/.antigravity-plugin/plugin.json`, and a `marketplace.json` per harness at the root. Keep `name` and `description` identical across all six; keep `version` identical across the four platform `plugin.json` manifests and bump them together; omit `version` from `marketplace.json` entries (whose schema rejects it).
- `THIRD_PARTY_LICENSES.md`: the license of every source a skill was copied from. Add a source's license here when you copy its first skill.

## Writing a skill

- Read the `writing-for-agents` skill first.
- Write one skill for every harness. Name a capability once with each harness's tool: the question tool (`AskUserQuestion` in Claude Code, `AskQuestion` in Cursor), the subagent tool (`Agent` in Claude Code, `Task` in Cursor). If a skill would need different instructions per harness, raise it before writing a second copy.
- Frontmatter both harnesses read: `name`, `description`, `disable-model-invocation`, `paths`, `metadata`. Claude Code-only keys (`argument-hint`, `context`, `allowed-tools`, `model`) are fine; other harnesses ignore them.
- Name skills for how they read after `/tstack:`: a short verb or noun, no `to-` prefixes, no author names. A fork records `metadata.upstream` (source, commit, and upstream path, which carries the upstream name) and `metadata.changes` (one line, including any rename).

## Verify

- `claude plugin validate plugins/tstack`
- `agy plugin validate plugins/tstack` (multi-harness repository: use without `--strict`, then resolve any Antigravity-specific warnings)
- `claude --plugin-dir plugins/tstack` and check the skills are listed as `tstack:<name>`.
