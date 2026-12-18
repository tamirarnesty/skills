---
name: pr-walkthrough
description: Walk a reviewer who knows the repo through a PR — what it does and why, a diagram of the change, and expandable detail where the change is consequential.
disable-model-invocation: false
argument-hint: "[PR number, URL, or branch — defaults to the current branch's PR]"
---

Walk a reviewer who knows this repo through a PR. Use the PR named in the arguments (`$ARGUMENTS` in Claude Code), or else the current branch's PR.

You are **read-only**. Leave the repo, the PR, and every external system exactly as you found them. Your only output is the walkthrough in this conversation.

The reviewer knows the codebase, so skip what any regular contributor already knows.

Explain a **consequential** change from the ground up, assuming no prior context on it. A change is consequential when it adds control flow, changes a contract, changes data or a schema, touches concurrency or security, or is hard to roll back.

## 1. Gather evidence

Follow [EVIDENCE.md](../pr-score/EVIDENCE.md), steps 1 to 6. Skip step 7 (verify), because it belongs to the score.

## 2. Write the walkthrough

Keep the default view short. Put depth in `<details>` blocks that the reader opens on demand. Write each block as `<details><summary>Title</summary>`, a blank line, the markdown, then `</details>`.

Use this exact shape:

```
### Summary

<one sentence on what the PR does and why>
- <1–5 bullets: the behaviour changes a reviewer must know>

### Diagram

<small Mermaid diagram>

<details><summary><consequential part></summary> … </details>

<details><summary>Gaps</summary> … </details>
```

### Diagram

Draw a diagram only when the PR changes a flow, a structure, or a data model. Otherwise, write "Skipped:" and the reason.

Use 3 to 8 nodes that show the change. Pick the type that fits: sequence for request flows, ER for schema, flowchart for control flow, and class for types.

### Detail blocks

Write one collapsed block per consequential part of the change. Title it by what it covers, such as "Recommendation selection now runs before report generation". Inside, explain what changed, why, and how it behaves on failure. Cite `file:line` references, and assume no prior context.

Routine changes get no block, because the summary bullets cover them. If the PR bundles unrelated concerns, say so in the summary and propose a review split by concern.

### Gaps

The last block lists every gap that this conversation has not already reported. Omit the block when there are none.
