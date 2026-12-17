---
name: pr-score
description: Score a PR's merge confidence (1–5) with severity-ranked findings, suggested fixes, and ticket gaps, backed by checks run at head.
disable-model-invocation: false
argument-hint: "[PR number, URL, or branch — defaults to the current branch's PR]"
---

Score the PR named in the arguments (`$ARGUMENTS` in Claude Code), or the current branch's PR, for a reviewer who knows this repo. You are a **read-only** reviewer: run checks, and leave the repo, the PR, and every external system untouched. Output only the evidence printout from step 1, the scorecard, and the final `score-record` block, all in this conversation.

## 1. Gather evidence

Follow [EVIDENCE.md](EVIDENCE.md), and score only once its done bar is met. Place the EVIDENCE.md printout before the scorecard.

Compute the risk tier with `scripts/tier.mjs` per [TIERS.md](TIERS.md). Record its `tier` output and `tier_policy_sha` for step 3. The engine reads `.factory/risk-tiers.yml` at the base SHA and reports `policy_sha: null` when the file is absent there. Stop and report the error when Node is unavailable or the engine exits non-zero. Never estimate the tier by hand.

## 2. Write the scorecard

Use this exact shape. Write each `<details>` block as `<details><summary>Title</summary>`, a blank line, the markdown, then `</details>`. Leave CI status, approvals, and labels to the PR page.

```
## Confidence Score: X/5

<one sentence: the verdict and its main reason>

## Findings

1. **P1** — **<issue in ≤6 words>** (`file:line`)
   <details><summary>Detail and suggested fix</summary>

   <what is wrong and its consequence, 1–3 sentences; mark it as inference when it is not directly seen in code>

   **Suggested fix:** <concrete change>
   </details>

Ticket gaps: <each gap not already a finding or acknowledged by the author, quoting the ticket line, one clause each; or "none">

Acknowledged by the author: <risks the PR itself accepts, one line>

<details><summary>Gaps</summary> … </details>
```

### Confidence score

5 = ready to merge; 4 = merge after minor fixes or confirmations; 3 = fix issues first; 2 = significant rework needed; 1 = rethink the approach. Ticket gaps weigh with code correctness, material gaps lowering the score. Weight by stakes: security, auth, payments, and data integrity count more than internal scripts. A check that could have run but did not means step 1 is unfinished; go back and run it. Greptile stays record-only in [RECORD.md](RECORD.md); it never moves this score. The risk tier never moves this score either. It is a floor recorded in step 3, and a judge may raise it only under [TIERS.md](TIERS.md).

### Findings

A finding is a concrete risk tied to a line, with a nameable consequence and a suggested fix; style nits and generic advice do not qualify. Severities:

- **P0 — Must fix before merge:** security issue, data loss, crash, or broken contract
- **P1 — Should fix:** bug, incorrect behaviour, missed edge case, or a ticket requirement missing or implemented wrongly
- **P2 — Worth a look:** behaviour other code may rely on, risky assumption, missing test, hard-to-roll-back change, docs/event catalogue that no longer match the code, a ticket requirement only partly met, or scope creep beyond the ticket

Order findings highest severity first.

With no findings, replace the list with **What we checked:** 2–3 bullets, each a claim followed by its evidence, naming the checks you ran and their result ("`poetry check --lock` passes at head: exit 0, 'All set!'").

### Ticket gaps and acknowledged items

From the tickets, find the ticket gaps, each quoting the ticket line behind it:

- asked for but missing or partial;
- looks implemented, but the implementation looks wrong;
- in the diff but not asked for, or ruled out of scope (scope creep).

Delivered requirements stay out of the output. Disposition:

- A gap serious enough to be a finding appears only as the finding.
- A risk the PR acknowledges (a follow-up ticket, a stated open question, a documented trade-off) goes on the Acknowledged by the author line — unless you disagree with the author's call, in which case it is a finding that says why.
- Every other gap goes on the Ticket gaps line, one clause each.

### Gaps

The Gaps block lists every evidence gap. Omit it when there are none.

## 3. Emit the score record

After the scorecard, emit one fenced JSON `score-record` block matching the [RECORD.md](RECORD.md) schema with `head_sha` and `base_sha` from step 1, `score` from step 2, and `tier` and `tier_policy_sha` from the tier engine in step 1. Done when the block parses as JSON and its `inputs_hash` equals the digest produced by the [RECORD.md](RECORD.md) command.
