---
name: pr
description: "Use when writing a PR body."
metadata:
  upstream: "mattpocock/skills@a496f55 skills/engineering/pr"
  changes: "Tamir's template: Summary, Key changes, Evidence, Testing, Merge Danger; visuals come from show-me."
---

Write every PR body with this template, with all five sections in this order. Use the domain language from `GLOSSARY.md` when the repo has one.

The reader is a reviewer who has not opened the diff yet. Each line gives them the overview, or a fact they would otherwise dig out of the code.

```markdown
## Summary

- Issue: [<ticket-key>](<ticket link>)

<1-2 sentences>

## Key changes

**Intended behaviour changes**

<optional visual>

- **<area>** ([<file>](<permalink>)): <what changed and why>

## Evidence

<link to the proof on the ticket, or the proof itself>

## Testing

> [!NOTE]
> <before>
> <after>

Steps:

1. <step>: <what to inspect>

## Merge Danger

**Door:** two-way | one-way. <how to revert>
**Blast Radius:** <short label>. <bullets only if non-obvious>
```

The body describes the change as it stands, for the reviewer. Before you write the body, raise anything still open for the author with the user in chat and settle it there. That covers a question, a decision, or a follow-up to action.

The template's five sections are the whole body. Leave out Notes, Open items, and To-do sections.

The PR body is done when every placeholder holds a real value (a fetched ticket link, a permalink at the head commit, a URL that resolves) or its line is gone.

## Summary

- **Issue:** the ticket key, linked. One line per ticket. Leave the line out when there is no ticket.
- **The sentences:** what was wrong or missing, then what is true after this PR. Add the background a reviewer needs to see why it matters, and stop there.

## Key changes

- **Intended behaviour changes:** a brief note of each change other code, logs, or contracts will notice. Leave the heading out when there are none.
- **Visual:** include one when it shows the shape of the change faster than the bullets. Read [`../show-me/SKILL.md`](../show-me/SKILL.md) and pick the smallest view it describes (pseudocode, call tree, component tree, file tree, Mermaid, or a `diff` sketch), written as a Markdown code block. Place it above the bullets it supports.
- **Bullets:** one per area of change, with a bold area name, a permalink to the file at the head commit, and what changed and why in one line.

## Evidence

Required. Give proof that the change works as intended.

- **Where it goes:** with a ticket, post the proof as a comment there and link to that comment. With no ticket, or where the repo's own instructions say so, put the proof in this section. Upload images there, and keep them out of the commits.
- For a visual change, give before and after screenshots or a recording.
- Otherwise, give the observable result before and after, such as the response, log line, or rendered output. For a bug fix, name the test that failed before and passes now.

## Testing

Show what a reviewer does to see the change for themselves.

- **The note:** how the behaviour looks or feels before this PR, then after it.
- **Steps:** numbered actions a reviewer performs, each with the exact URL, branch, or environment, and what to inspect. Confirm each step works before you write it. One-time setup, such as creating a key, goes on the ticket, or first in these steps when there is none. Keep it out of the README.

## Merge Danger

- **Door:** two-way when a revert fully undoes the change. One-way when a revert leaves something behind, such as a migration, a sent message, deleted data, or a published contract. Add the revert path in one line.
- **Blast Radius:** a short label for the widest reach of a failure, such as one page, every consumer of an API, or all mobile layouts. Add bullets only for reach a reviewer would not guess.
