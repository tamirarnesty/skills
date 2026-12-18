# Score record

The `score-record` block emitted by `pr-score` — passed through unchanged by `pr-brief` — matches this schema. Emitting the record is provenance only and feeds nothing back into `score`.

## Fields

| Field | Type | Rule |
|---|---|---|
| `pr` | integer or string | PR number or identifier |
| `repo` | string | `owner/name` |
| `head_sha` | string | Full 40-character lowercase hex commit SHA of the PR head |
| `base_sha` | string | Full 40-character lowercase hex commit SHA of the PR base |
| `skill_version` | string | `<plugin version>+<source>`: the `plugin.json` version, then the skills repo's git commit SHA when the skill folder is a clean checkout of it, else `files.<sha256 of the skill folder's files>` (an installed plugin copy has no git) |
| `judge` | object | `{ "model": string, "effort": string \| null, "fast": boolean \| null }`, recorded from the caller or current runtime (`"grok-4.6-high"` in Product Crew runs); `effort` and `fast` are `null` when unknown or inapplicable |
| `signals` | object | External signals recorded alongside the score; carries an explicit `greptile` slot holding a Greptile value recorded this pass or `null`. Greptile stays a separate signal and hard gate that never moves `score` |
| `score` | integer | `1`–`5` confidence score from step 2 |
| `inputs_hash` | string | Lowercase sha256 hex digest (64 chars), computed as below |
| `computed_at` | string | Current UTC time at computation as an ISO-8601 timestamp (e.g. `2026-12-12T19:22:00Z`) |

## `inputs_hash`

[`scripts/record.py`](scripts/record.py) computes it: the sha256 of `head_sha`, `base_sha`, `skill_version`, `signals`, and `judge` serialised as JSON with sorted keys, `(',', ':')` separators, and `ensure_ascii=False`. The same script fills `skill_version` and `computed_at`.

## Example

```json
{
  "pr": 42,
  "repo": "owner/repo",
  "head_sha": "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4",
  "base_sha": "f4e3d2c1b0a987654321fedcba9876543210abcd",
  "skill_version": "0.2.0+1234567890abcdef1234567890abcdef12345678",
  "judge": { "model": "grok-4.6-high", "effort": null, "fast": null },
  "signals": { "greptile": null },
  "score": 4,
  "inputs_hash": "f5cc3ff77295c0cbe80d8718bb6267b554611df3a94f566a4885335f24d1c780",
  "computed_at": "2026-12-12T19:22:00Z"
}
```
