**Needs a redesign.** `example/notes-api` #42 · `a1b2c3d`...`d4e5f6a`
Export works for small notebooks but loads every note into memory and fails on empty ones.

**Checked:** Standards · Spec · Simplicity · Correctness · Claims · PR comments · Lint · Tests
**Not checked:** ticket NOTES-118 (no Jira connector in this session)

## Findings

1. **Export loads the whole notebook into memory** · Wrong · Spec axis ([`api/export.py:31`](https://github.com/example/notes-api/blob/d4e5f6a/api/export.py#L31))
   `export_notebook` builds `list(notes.all())` before writing, so large notebooks exhaust memory.
   - **Reach:** reachable, `GET /notebooks/{id}/export` on a large notebook
   - **Belongs in:** this PR
   - **Fix:** redesign, see Next steps 1.

2. **Empty notebook export returns 500** · Bug · Correctness axis, raised by `sam-reviewer` ([`api/export.py:44`](https://github.com/example/notes-api/blob/d4e5f6a/api/export.py#L44))
   `rows[0].keys()` raises `IndexError` when a notebook has no notes.
   - **Reach:** reachable, any new notebook
   - **Belongs in:** this PR
   - **Fix:** direct. Build the header from `Note.__fields__` and add `test_export_empty_notebook`.

## Smaller fixes

- **required** · [`api/export.py:58`](https://github.com/example/notes-api/blob/d4e5f6a/api/export.py#L58) · Standard: return `404` for an unknown notebook.
- **should** · [`api/export.py:12`](https://github.com/example/notes-api/blob/d4e5f6a/api/export.py#L12) · Speculative Generality: drop the unused `fmt` parameter.
- **nit** · [`docs/API.md:9`](https://github.com/example/notes-api/blob/d4e5f6a/docs/API.md#L9) · Comment: delete the line restating the route.
- **optional** · [`models/notes.py:20`](https://github.com/example/notes-api/blob/d4e5f6a/models/notes.py#L20) · Mysterious Name: rename `all()` to `all_including_archived()`.

## Disproved

- "Export skips archived notes" (Spec axis) ([`models/notes.py:20`](https://github.com/example/notes-api/blob/d4e5f6a/models/notes.py#L20))

## Next steps

1. **Redesign: Export loads the whole notebook into memory** (Finding 1). Stream rows with a generator over `notes.iter_batches(500)`. Rejected: a background job that emails the file.
2. **Fix directly:** Finding 2 and the 2 smaller fixes marked `required` or `should`.
3. **Re-review** `api/export.py` after the redesign.

The 2 smaller fixes marked `nit` or `optional` can wait.

**Principles applied:** Fix Root Causes (header built from the model) · Laziness Protocol (streaming over a job queue).

Want me to draft the redesign in Next steps 1 for your approval?
