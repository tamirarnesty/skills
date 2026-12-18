---
name: wizard
description: Generate an interactive bash wizard that walks a human through steps only they can perform. Use when provisioning infrastructure, setting up credentials or CI secrets, walking an unfamiliar third-party dashboard, or running a one-off migration or cutover. Don't invoke this for steps the agent can perform itself.
metadata:
  upstream: "mattpocock/skills@a496f55 skills/engineering/wizard"
---

# Wizard

A **wizard** is a bash script that walks a human, step by step, through a manual procedure. Without it, the human does the procedure by hand and re-explains it to an AI every time. The wizard opens each URL and says exactly what to click and copy. It captures the values and writes them where they belong, such as `.env` or GitHub secrets. It confirms at every stage and shows how many stages are left. A wizard might configure third-party services, run a one-off migration, or move the project from one state to another.

[template.sh](template.sh) already provides the UX. It has stage-by-stage progress, confirmation gates, and cross-platform URL opening that includes WSL. It also has hidden secret entry, idempotent `.env` upserts, `gh secret` and `gh variable` writes, and a closing summary.

**Your job is only to scope the procedure and author its stages.** The library above the `STAGES` marker is identical in every wizard, and that consistency is the point. Never hand-edit it.

A wizard is ephemeral by default. Build it for one run, save it to a scratch or `scripts/` path, and delete it when the job is done. Commit it only when the user wants a repeatable setup path that should live in the repo.

## Process

### 1. Scope the procedure

Work out every manual step the human must take and every value that gets captured along the way. Read the repo before you ask the user anything:

- For setup, read `.env`, `.env.example`, `.env.*`, `README`, `docker-compose*`, framework config, and `.github/workflows/*`. Every `secrets.*` or `vars.*` reference is a value the wizard must produce.
- For a migration or transition, read the current state, the target state, and the irreversible actions between them.

Then show the user the ordered list of stages and the values each produces. Confirm the list, and let the user add, drop, or reorder stages.

**Done when:** every stage is named in order, and you know three things for each captured value:

- Where the human gets it.
- Where it is written: `.env`, a GitHub secret, both, or nowhere. Some stages are pure actions.
- Whether it is secret, which needs hidden entry, or public.

### 2. Map each stage's journey

For each stage, write the precise path a human follows. Name the URL to open, what to do there, where the value appears, and which variable it fills. For example, "Dashboard → Developers → API keys → Reveal test key → copy". When you don't know the current UI or the exact command, say so, then ask the user or check the docs. Write only steps you have confirmed exist.

**Done when:** every stage traces to concrete instructions a stranger could follow.

### 3. Author the wizard

Copy `template.sh` to the target path. Replace the example stage with one `stage` per step, in dependency order. Use the library helpers `stage`, `say`, `step`, `open_url`, `ask`, `ask_secret`, `write_env`, `set_secret`, `set_var`, `pause`, and `confirm`. Set `TOTAL_STAGES` to the number of stages you wrote.

Hold the bar the template sets:

- Open the URL before asking for its value.
- Use `ask_secret` for anything secret.
- `write_env` every persisted value.
- `set_secret` only the values CI needs.
- `confirm` before any irreversible action.

Each `stage` clears the screen so only the current step is visible. Keep a stage to one focused task so nothing the human needs scrolls away. Leave the library above the marker unchanged.

### 4. Verify and hand off

- Run `bash -n <script>`, then `shellcheck` if available.
- Run `chmod +x <script>`.
- Don't run it end to end yourself, because it opens browsers and blocks on human input. Trace the script statically instead. Check that every value from step 1 is captured and lands where step 1 said. Check that every `set_secret` name exactly matches a `secrets.*` reference in CI.
- Tell the user how to run it. If it is a repeatable setup path, commit it and link it from the README. The next person then runs the script instead of asking an AI.
