# Score record

`pr-score` emits the `score-record` block, and `pr-brief` passes it through unchanged. The block matches this schema. It records provenance only. Nothing in it feeds back into `score`.

## Fields

| Field | Type | Rule |
|---|---|---|
| `pr` | integer or string | PR number or identifier |
| `repo` | string | `owner/name` |
| `head_sha` | string | Full 40-character lowercase hex commit SHA of the PR head |
| `base_sha` | string | Full 40-character lowercase hex commit SHA of the PR base |
| `skill_version` | string | `<plugin version>+files.<sha256 of the skill folder's files>`. The digest names the exact skill text that judged, whether it runs from a checkout or an installed copy. |
| `judge` | object | `{ "model": string, "effort": string \| null, "fast": boolean \| null }`, recorded from the caller or the current runtime, such as `"grok-4.6-high"` in Product Crew runs. Set `effort` and `fast` to `null` when they are unknown or do not apply. |
| `signals` | object | External signals recorded beside the score. Its `greptile` slot holds the Greptile value recorded this pass, or `null`. Greptile is a separate signal and hard gate. It never changes `score`. |
| `score` | integer | `1`–`5`, computed by `scripts/score.py` from the worst finding severity |
| `inputs_hash` | string | Lowercase sha256 hex digest (64 chars), computed as below |
| `computed_at` | string | UTC time of computation as an ISO-8601 timestamp, such as `2026-12-12T19:22:00Z` |

## `inputs_hash`

[`scripts/score.py`](scripts/score.py) computes it as the sha256 of `head_sha`, `base_sha`, `skill_version`, `signals`, and `judge` serialized as JSON with sorted keys, `(',', ':')` separators, and `ensure_ascii=False`. The same script fills `skill_version`, `score`, and `computed_at`.

## Example

```json
{
  "pr": 42,
  "repo": "owner/repo",
  "head_sha": "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4",
  "base_sha": "f4e3d2c1b0a987654321fedcba9876543210abcd",
  "skill_version": "0.3.1+files.0f3c1d2e4b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0",
  "judge": { "model": "grok-4.6-high", "effort": null, "fast": null },
  "signals": { "greptile": null },
  "score": 4,
  "inputs_hash": "f5cc3ff77295c0cbe80d8718bb6267b554611df3a94f566a4885335f24d1c780",
  "computed_at": "2026-12-12T19:22:00Z"
}
```
