# Score record

The `score-record` block emitted by `pr-score` — passed through unchanged by `pr-brief` — matches this schema. Emitting the record is provenance only and feeds nothing back into `score`.

## Fields

| Field | Type | Rule |
|---|---|---|
| `pr` | integer or string | PR number or identifier |
| `repo` | string | `owner/name` |
| `head_sha` | string | Full 40-character lowercase hex commit SHA of the PR head |
| `base_sha` | string | Full 40-character lowercase hex commit SHA of the PR base |
| `skill_version` | string | `<plugin version>+<skills repo git SHA>`: manifest version plus the git SHA of this skills repo at run time |
| `judge` | object | `{ "model": string, "effort": string \| null, "fast": boolean \| null }`, recorded from the caller or current runtime (`"grok-4.6-high"` in Product Crew runs); `effort` and `fast` are `null` when unknown or inapplicable |
| `signals` | object | External signals recorded alongside the score; carries an explicit `greptile` slot holding a Greptile value recorded this pass or `null`. Greptile stays a separate signal and hard gate that never moves `score` |
| `score` | integer | `1`–`5` confidence score from step 2 |
| `inputs_hash` | string | Lowercase sha256 hex digest (64 chars) computed by the command below |
| `computed_at` | string | Current UTC time at computation as an ISO-8601 timestamp (e.g. `2026-12-12T19:22:00Z`) |

## `inputs_hash`

Compute `inputs_hash` mechanically over `head_sha`, `base_sha`, `skill_version`, `signals`, and `judge`. Save the emitted block as `record.json` outside the repo, then run:

```sh
python3 -c "import json,hashlib,sys; d=json.load(open(sys.argv[1])); k=['head_sha','base_sha','skill_version','signals','judge']; print(hashlib.sha256(json.dumps({x:d[x] for x in k},sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()).hexdigest())" record.json
```

The printed digest must equal `inputs_hash`.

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
