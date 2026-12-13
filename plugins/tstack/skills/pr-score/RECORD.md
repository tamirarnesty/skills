# Score record

The `score-record` block emitted by `pr-score` — passed through unchanged by `pr-brief` — matches this schema. Provenance only: emitting the record feeds nothing back into the 1–5 score. Later slices fill the Slice 1 placeholders without adding fields.

## Fields

| Field | Type | Rule |
|---|---|---|
| `pr` | integer or string | PR number or identifier |
| `repo` | string | `owner/name` |
| `head_sha` | string | Full 40-character lowercase hex commit SHA of the PR head |
| `base_sha` | string | Full 40-character lowercase hex commit SHA of the PR base |
| `skill_version` | string | `<plugin version>+<skills repo git SHA>`: the manifest version plus the git SHA of this skills repo at run time |
| `rubric_version` | string or `null` | `null` in Slice 1, until a rubric file exists; then its version identifier |
| `tier_policy_sha` | string or `null` | `null` in Slice 1, until tier policy exists; then the git blob SHA of `.factory/risk-tiers.yml` at `base_sha` |
| `judge` | object | `{ "model": string, "effort": string \| null, "fast": boolean \| null }`, supplied by the caller or recorded from the current runtime; `effort`/`fast` are `null` when unknown or not applicable |
| `n_samples` | integer | Number of judging samples behind `final`; `1` in Slice 1 |
| `signals` | object | Signal slots recorded alongside the score; always carries an explicit `greptile` slot (F31 below), holding a Greptile value already recorded this pass or `null` when none was. `null` in any slot means no value was recorded for it in this pass |
| `tier` | object or `null` | `null` in Slice 1, until tiers exist; semantics locked below (F28) |
| `samples` | array | Per-sample results. Slice 1: exactly one entry mirroring `final`, `{ "score": <final.score>, "verdict": null, "stability": null }` |
| `final` | object | `{ "score": integer 1–5, "verdict": string \| null, "stability": string \| null }`; `verdict` and `stability` are `null` in Slice 1 |
| `inputs_hash` | string | Lowercase sha256 hex digest (64 chars) over the canonical inputs, defined below |
| `computed_at` | string | Current time at computation, as an ISO-8601 UTC timestamp (e.g. `2026-12-12T19:22:00Z`); excluded from `inputs_hash` |
| `tamir_call` | `null` | `null` until a human call is recorded |
| `outcome_14d` | `null` | `null` until the 14-day outcome is labelled |

## `inputs_hash`

`inputs_hash` is the sha256 hex digest of the canonical JSON of exactly these seven inputs: `head_sha`, `base_sha`, `tier_policy_sha`, `rubric_version`, `skill_version`, `signals`, and `judge`. Canonical JSON: object keys sorted lexicographically at every level, separators `,` and `:` with no extra whitespace, UTF-8 encoding, and keys with `null` values kept explicit. Every other field (`pr`, `repo`, `n_samples`, `tier`, `samples`, `final`, `computed_at`, `tamir_call`, `outcome_14d`) is excluded.

Recompute mechanically, never by hand. Save the emitted block as `record.json` outside the repo, then run:

```sh
python3 -c "import json,hashlib,sys; d=json.load(open(sys.argv[1])); k=['head_sha','base_sha','tier_policy_sha','rubric_version','skill_version','signals','judge']; print(hashlib.sha256(json.dumps({x:d[x] for x in k},sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()).hexdigest())" record.json
```

The printed digest must equal `inputs_hash`.

## Locked decisions (F28, F29, F31, F32)

- **F28 — judge raises tier only (once tiers exist).** The deterministic script sets a floor tier; the judge may raise the tier above that floor, never lower it below the floor, and only when at least two samples agree.
- **F29 — cleanup in T0 (once tiers exist).** No-behaviour-change cleanup refactors are allowed in T0 on non-T3 paths.
- **F31 — Greptile stays separate.** Record Greptile under `signals.greptile` as a separate signal and hard gate, never as an input to the 1–5 score: a Greptile verdict can block a merge without moving `final.score`.
- **F32 — restart keys are first-class.** Shadow counts restart for all tiers when the rubric, engine, or judge model changes, and only for affected tiers when path policy (`tier_policy_sha`) changes. Hence `skill_version`, `rubric_version`, `tier_policy_sha`, and `judge` are recorded in every record and covered by `inputs_hash`.

## Example (Slice 1)

```json
{
  "pr": 42,
  "repo": "owner/repo",
  "head_sha": "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4",
  "base_sha": "f4e3d2c1b0a987654321fedcba9876543210abcd",
  "skill_version": "0.2.0+1234567890abcdef1234567890abcdef12345678",
  "rubric_version": null,
  "tier_policy_sha": null,
  "judge": { "model": "example-judge-model", "effort": null, "fast": null },
  "n_samples": 1,
  "signals": { "greptile": null },
  "tier": null,
  "samples": [{ "score": 4, "verdict": null, "stability": null }],
  "final": { "score": 4, "verdict": null, "stability": null },
  "inputs_hash": "12ab1618019743840d65be65dbb67f78ab3c99c3d6d5f47b48910b4cceeed68a",
  "computed_at": "2026-12-12T19:22:00Z",
  "tamir_call": null,
  "outcome_14d": null
}
```
