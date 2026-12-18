---
name: handoff
description: Compact the current conversation into a handoff document for another agent to pick up.
argument-hint: "What will the next session be used for?"
disable-model-invocation: true
metadata:
  upstream: "mattpocock/skills@a496f55 skills/productivity/handoff"
---

Write a handoff document that summarizes the current conversation so a fresh agent can continue the work. Save it to the OS temporary directory, not the current workspace. Use `$TMPDIR`, else `/tmp`, and `%TEMP%` on Windows.

Include a "suggested skills" section that names the skills the next agent should call the Skill tool for.

Reference content that other artifacts already capture (specs, plans, ADRs, issues, commits, diffs) by path or URL instead of copying it.

Redact sensitive information, such as API keys, passwords, and personally identifiable information.

If the user passed arguments, treat them as the focus of the next session and tailor the document to it.
