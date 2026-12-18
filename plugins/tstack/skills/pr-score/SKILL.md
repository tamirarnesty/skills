---
name: pr-score
description: Score a PR's merge confidence (1–5) with severity-ranked findings, suggested fixes, and ticket gaps, backed by checks run at head.
disable-model-invocation: false
argument-hint: "[PR number, URL, or branch — defaults to the current branch's PR]"
---

Score the PR named in the arguments (`$ARGUMENTS` in Claude Code), or the current branch's PR, for a reviewer who knows this repo. You are a **read-only** reviewer. Run checks, and leave the repo, the PR, and every external system as you found them. Your output is the evidence printout from step 1, then the output of step 3, in this conversation.

You judge each finding and its severity. [`scripts/score.py`](scripts/score.py) turns your findings into the score, the scorecard, and the `score-record` block, so two runs that find the same issues print the same score.

## 1. Gather evidence

Follow [EVIDENCE.md](EVIDENCE.md). Score only after its done bar is met. Print the EVIDENCE.md printout first.

## 2. Judge the findings

A **finding** is a concrete risk tied to a line. It has a consequence you can name and a suggested fix. Style nits and generic advice are not findings. Give each finding one severity:

- **P0, must fix before merge.** A security issue, data loss, a crash, or a broken contract.
- **P1, should fix.** A bug, incorrect behavior, a missed edge case, or a ticket requirement that is missing or implemented wrongly.
- **P2, worth a look.** Behavior that other code may rely on, a risky assumption, a missing test, a change that is hard to roll back, docs or an event catalog that no longer match the code, a ticket requirement that is only partly met, or scope creep beyond the ticket.

Set severity by stakes. A missed edge case in auth, payments, or data integrity can be P0. The same miss in an internal script is P2. Mark a finding's detail as inference when you did not see it directly in the code.

Then sort every ticket gap. A **ticket gap** is a requirement that is missing or partial, implemented in a way that looks wrong, or in the diff without being asked for. Quote the ticket line behind each one. Leave delivered requirements out.

- A gap serious enough to be a finding becomes the finding, and only the finding.
- A risk the PR acknowledges, such as a follow-up ticket, a stated open question, or a documented trade-off, goes in `acknowledged`. When you disagree with the author's call, make it a finding that says why.
- Every other gap goes in `ticket_gaps`, one clause each.

A check that could have run and did not means step 1 is unfinished. Go back and run it. Greptile is recorded in `signals` only and never changes a finding.

## 3. Render the score

Pipe your assessment as JSON into the script by its absolute path. It runs from any directory.

```sh
python3 -I <this skill's folder>/scripts/score.py <<'EOF'
{"pr": 42, "repo": "owner/repo", "head_sha": "…", "base_sha": "…",
 "judge": {"model": "…", "effort": null, "fast": null}, "signals": {"greptile": null},
 "verdict": "One sentence: the verdict and its main reason.",
 "findings": [{"severity": "P1", "title": "≤6 words", "location": "file:line",
   "detail": "What is wrong and its consequence, 1–3 sentences.", "fix": "The concrete change."}],
 "rethink": false,
 "checked": [],
 "ticket_gaps": [], "acknowledged": "", "gaps": []}
EOF
```

- `head_sha` and `base_sha` come from step 1. [RECORD.md](RECORD.md) defines `judge` and `signals`.
- Set `rethink` to true only when a P0 finding shows the approach itself is wrong.
- With no findings, `checked` holds 2–3 claims, each followed by its evidence: "`poetry check --lock` passes at head: exit 0, 'All set!'".
- `gaps` lists every evidence gap from step 1.

The script computes the score from the worst severity:

| Worst finding | Score |
|---|---|
| P0, with `rethink` | 1, rethink the approach |
| P0 | 2, significant rework |
| P1 | 3, fix issues first |
| P2 | 4, merge after minor fixes or confirmations |
| none | 5, ready to merge |

Done when the script's output is the last thing in your reply, pasted unchanged. When the script exits non-zero, fix the input it names and rerun it. To change the score, change a finding, never the output.
