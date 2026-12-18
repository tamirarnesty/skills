---
name: retro
description: "Conduct a retrospective on a coding session."
disable-model-invocation: true
metadata:
  upstream: "mattpocock/skills@a496f55 skills/engineering/retro"
---

The user asked for a **retrospective**. Suggest improvements to the coding agent's **environment** that make future runs better.

## Steps

1. Call the Skill tool with `writing-for-agents` for the writing style guide.

2. Read the primary sources for the session the user names. You may need to search session logs on this machine. When the user names no session, use the current one.

3. Look for improvement candidates in these categories.

- **Navigation**: How easily did the agent find the right files? Are there hidden dependencies between files? Would a **navigation pointer** make it easier? _Use when_ the session took a long time to find a piece of information.
- **Automated checks**: Could automated checks catch the errors the agent made, such as linting, typing, tests, or filesystem linters? _Use when_ the agent made a mistake an automated check could have caught, or the repo has no guardrail at all.

  Read the repo's own check command first: its `package.json` or build-tool `lint` and `check` scripts, and its CI workflow. Report a check that exists but sits unwired or silently broken as the finding, instead of reinventing it.

  A repo with no **guardrail** is itself a finding. A guardrail is a pre-commit hook or a CI job that runs the repo's lint, typecheck, or test command. An un-linted repo is a standing missed opportunity, not a neutral default.
- **Coding standards**: Should the **reviewer agent** get a new rule to enforce? Should an existing rule be removed or clarified? _Use when_ the reviewer agent failed to catch a mistake.

  Classify the violation first. A **mechanical** violation (a fixed syntactic pattern, a banned API, an import shape, or a file-location rule) always gets a deterministic check. Build it as a custom rule in the repo's own linter, a new pre-commit hook, or a new CI job, whichever the repo's language and existing guardrail make cheapest.

  Default to building the check over writing the rule. Reserve `CODING_STANDARDS.md` for genuine **judgement calls**, such as cross-file consistency, "matches the surrounding style," or anything no guardrail could ever replace.
- **Global AGENTS.md**: Should any steering instructions move to coding standards or automated checks instead? _Use when_ the AGENTS.md file is particularly large, in the repo or in the user's global scope.
- **Tool economy**: Did the agent make expensive tool calls that could be streamlined? Is any custom tooling, such as a CLI or an MCP server, particularly token-inefficient? _Use when_ the agent made an expensive tool call.
- **No-ops**: Find instructions in steering files that do not change the agent's behavior. _Use when_ the steering files are large and unwieldy.
- **Information access**: Find ways to give the agent more information, such as teeing dev server logs or read-only access to third-party services. _Use when_ a key piece of information was not available to the agent.

4. Present the candidates to the user in order of severity.

## Reference

### Implementation and review

All work goes through two stages: implementation and review. The implementation agent carries the most **context pressure**. It explores, writes code, and debugs failures.

The review agent carries the least context pressure. It receives a diff, so it needs no exploration. It often writes no code and debugs nothing.

So the review agent, not the implementation agent, imposes coding standards.

### Files

You have access to several files in the repo:

- `CLAUDE.md` and `AGENTS.md`: these files load into the context window of every agent that works in this repo. Use them sparingly, usually only for **navigation pointers** to other files.
- `CODING_STANDARDS.md`: review reads this file, and implementation does not. When it grows past 1,000 lines, add **navigation pointers** to docs folders.
- Docs: use docs as reference files that other files point to. Look for existing docs before you write new ones.
- Skills: use skills for docs, because their description goes into the agent's context window, or for user-invoked commands. Follow the `writing-for-agents` skill.
