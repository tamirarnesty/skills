---
name: to-tickets
description: Break a plan, spec, or the current conversation into a set of tracer-bullet tickets, each declaring its blocking edges, published to the configured tracker (edges as text in one file per ticket locally, or native blocking links on a real tracker).
disable-model-invocation: false
metadata:
  upstream: "mattpocock/skills@a496f55 skills/engineering/to-tickets"
---

# To Tickets

Break a plan, spec, or conversation into a set of **tickets**. Each ticket is a tracer-bullet vertical slice and declares the tickets that **block** it.

When your context lacks the issue tracker or the triage label vocabulary, tell the user to run `/setup-tstack`.

## Process

### 1. Gather context

Work from what the conversation already holds. If the user passes a reference as an argument, such as a spec path, an issue number, or a URL, fetch it and read its full body and comments.

### 2. Explore the codebase (optional)

If you have not explored the codebase yet, explore it to learn the current state of the code. Use the project's domain glossary vocabulary in ticket titles and descriptions. Respect ADRs in the area you touch.

Look for chances to prefactor the code so the implementation gets easier. "Make the change easy, then make the easy change."

### 3. Draft vertical slices

Break the work into **tracer bullet** tickets.

<vertical-slice-rules>

- Each slice cuts a narrow but COMPLETE path through every layer (schema, API, UI, tests): vertical, NOT a horizontal slice of one layer
- A completed slice is demoable or verifiable on its own
- Each slice is sized to fit in a single fresh context window
- Any prefactoring should be done first

</vertical-slice-rules>

Give each ticket its **blocking edges**: the other tickets that must complete before it can start. A ticket with no blockers can start immediately.

**Wide refactors are the exception to vertical slicing.** A **wide refactor** is one mechanical change, such as renaming a column or retyping a shared symbol, whose **blast radius** fans across the whole codebase.

A single edit breaks thousands of call sites at once, so no vertical slice can land green. Sequence it as **expand-contract** instead of a tracer bullet.

1. **Expand.** Add the new form beside the old, so nothing breaks.
2. **Migrate.** Move the call sites over in batches sized by blast radius, such as per package or per directory. Each batch is its own ticket, blocked by the expand. CI stays green from batch to batch because the old form still exists.
3. **Contract.** Delete the old form once no caller remains, in a ticket blocked by every migrate batch.

When even the batches cannot stay green alone, keep the sequence and let the batches share an integration branch. Every batch blocks a final integrate-and-verify ticket, and only that ticket promises green.

### 4. Quiz the user

Present the proposed breakdown as a numbered list. For each ticket, show:

- **Title**: short descriptive name
- **Blocked by**: which other tickets (if any) must complete first
- **What it delivers**: the end-to-end behaviour this ticket makes work

A ticket says what, not how. When one does pick a shape (a new file pattern, script, page or package), also show:

- **Shape**: the file tree and a short sketch of one real case
- **Weighed against**: the built-in or existing option
- **Prevents**: the past problem it is meant to stop, checked against the code where that problem happened. When the shape does not touch that code, say so

Ask the user:

- Is the granularity right, or is it too coarse or too fine?
- Are the blocking edges correct? Does each ticket depend only on tickets that gate it?
- Should any tickets be merged or split further?
- Is each shape right, or should the ticket leave it open?

Iterate until the user approves the breakdown.

### 5. Publish the tickets to the configured tracker

Publish the approved tickets. The tickets are the same for every tracker. Only the shape of the blocking edges depends on the tracker that `/setup-tstack` configured.

- **Local files.** Write one file per ticket under `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01` in dependency order, blockers first. Each file's "Blocked by" lists the numbers and titles it depends on. Use the per-ticket file template below, with one ticket per file and never a single combined file.
- **A real issue tracker (GitHub, Linear, and others).** Publish one issue per ticket in dependency order, blockers first, so each ticket's blocking edges can reference real identifiers. Use the platform's native blocking relationship where it has one. Otherwise, set each ticket's "Blocked by" to the blocking issues. If the source was an existing issue, make each ticket its sub-issue with the tracker doc's operation. Apply the `ready-for-agent` triage label unless instructed otherwise, because the tickets are agent-grabbable by construction.

Work the **frontier**: any ticket whose blockers are all done. For a purely linear chain, that means top to bottom.

Leave every parent issue unchanged. Do not close or modify one.

<local-ticket-template>

# <NN>: <Ticket title>

**What to build:** the end-to-end behaviour this ticket makes work, from the user's perspective, not a layer-by-layer implementation list.

**Blocked by:** the numbers/titles of the tickets that gate this one, or "None (can start immediately)".

**Status:** ready-for-agent

- [ ] Acceptance criterion 1
- [ ] Acceptance criterion 2

</local-ticket-template>

<issue-template>

## Parent

A reference to the parent issue on the tracker (if the source was an existing issue, otherwise omit this section).

## What to build

The end-to-end behaviour this ticket makes work, from the user's perspective, not layer-by-layer implementation.

## Acceptance criteria

- [ ] Criterion 1
- [ ] Criterion 2

## Blocked by

- A reference to each blocking ticket, or "None (can start immediately)". Omit this section when blockers were set as native edges.

</issue-template>

In either form, leave out specific file paths and code snippets, because they go stale fast.

One exception applies. When a prototype produced a snippet that encodes a decision more precisely than prose can (a state machine, a reducer, a schema, or a type shape), inline it and note that it came from a prototype. Trim it to the decision-rich parts, not a working demo.
