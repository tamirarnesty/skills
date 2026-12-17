# Risk tiers

`scripts/tier.mjs` computes a deterministic risk tier for a PR. The tier is a floor. A judge may raise it, never lower it, and only when at least two samples agree. The tier never moves the 1 to 5 score in [SKILL.md](SKILL.md).

## Policy file

The policy is `.factory/risk-tiers.yml` read at the PR base commit. Never read it at head. A PR that edits the policy is judged by the base copy.

```yaml
default: T2
size_threshold: 500
zones:
  - tier: T3
    paths:
      - "packages/db/migrations/**"
  - tier: T2
    paths:
      - "src/**"
  - tier: T1
    paths:
      - "test/**"
      - "scripts/**"
  - tier: T0
    paths:
      - "docs/**"
      - "*.md"
added_line_patterns:
  - tier: T3
    pattern: "DROP TABLE"
```

- `default` sets the tier for files no zone matches. T2 is the default when the field is absent.
- `size_threshold` is a positive integer count of changed lines. Omit it to disable the size bump.
- `zones` is a list of entries, each with a `tier` and a `paths` list of globs. A pattern with no slash matches the file name at any depth. `**` crosses directories. `*` and `?` stay inside one path segment.
- `added_line_patterns` is a list of entries, each with a `tier` and a `pattern`. The pattern is a regular expression matched against each added line.

Unknown fields, an invalid tier, and a pattern that is not a valid regular expression make the policy malformed. The engine then exits non-zero. Fix the policy or report the error. Never estimate a tier from a malformed policy.

## Run the engine

Node is required. When Node is unavailable, stop and report that. Never compute the tier by hand.

Pass one JSON object on stdin, or name that object with `--input <path>`:

```sh
node scripts/tier.mjs --input input.json
```

Input fields:

- `files`. Required. One entry per changed file, each with `path` and, for a rename, `old_path`. Add `added_lines` (an array of strings) when the caller has the added diff lines. Add `additions` and `deletions` when the caller has line counts. The engine sums them for the size bump.
- `pr_changed_files_count`. Optional. The PR's reported changed-file count. The engine compares it with `files`.
- `truncated`. Optional boolean. Set it when the file listing is incomplete, for example past a tool limit near 3000 files.
- `diff_truncated` or `diff_unrenderable`. Optional booleans. Set either when the diff is truncated or cannot be rendered in full.
- `cleanup_refactor`. Optional boolean. Set it when the PR is a no-behaviour-change cleanup refactor. A per-file `cleanup_refactor` overrides it for that file.

Pass exactly one policy source:

- `policy`, the policy text as a string, or `null` when the file is absent at base. This is the direct mode for tests and programmatic callers that already hold the base copy.
- `repo` plus `base_sha`, a local git repo. The engine runs `git show <base_sha>:.factory/risk-tiers.yml`.
- `repo_slug` (`owner/name`) plus `base_sha`. The engine reads the GitHub contents API at `ref=<base_sha>`. It sends `GH_TOKEN` or `GITHUB_TOKEN` when either is set in the environment.

`--repo`, `--base-sha`, `--repo-slug`, and `--policy-file` replace the matching input fields. `--policy-file` reads the policy text from a local file and cannot combine with an input policy source.

The engine writes one JSON object to stdout and nothing else. It exits non-zero with a message on stderr for invalid input, a missing required argument, and an unreadable or malformed policy. Treat any non-zero exit as unfinished evidence. Record the error. Do not fall back to a guessed tier.

Output fields:

- `tier`. The PR tier. One of `T0`, `T1`, `T2`, `T3`.
- `policy_sha`. The git blob SHA-1 of the policy file at base, computed over the raw bytes so it matches `git hash-object` and the GitHub blob SHA. `null` when the file is absent at base.
- `files`. One entry per changed file, sorted by path. Each entry has `path`, `tier`, and `rules`, plus `old_path` for a rename. `rules` names every rule that matched the file.
- `reasons`. The deterministic reasons for the final tier.

Object keys are sorted at every depth and the output carries no timestamps. The same input produces byte-identical output on every run.

## Engine rules

The ladder runs `T0` below `T1` below `T2` below `T3`.

1. A file takes the highest tier of any matching zone. The PR takes the highest file tier. Tiers are never averaged or summed.
2. A rename is evaluated under both the old path and the new path. The file takes the higher result.
3. An added-line pattern that matches any added line raises the file to that tier.
4. When total changed lines exceed `size_threshold`, the PR tier rises by one step, capped at `T3`. T0 rises to T1, T1 to T2, and T2 to T3.
5. A file with no matching zone takes `default`. The built-in default is `T2`.
6. A truncated file listing, a listing with more than 3000 files, a truncated or unrenderable diff, or a count mismatch between `files` and `pr_changed_files_count` forces `T3`.
7. The paths below are always `T3`, whatever the policy says. A PR that touches one is `T3`.
   - `.factory/` at the repo root, including `.factory/risk-tiers.yml`.
   - `.github/workflows/` at the repo root.
   - `AGENTS.md` at any depth.
   - `.greptile/` at the repo root.
   - Any file name ending in `pstack-models.mdc`, at any depth.
   - `MODELS.md` at any depth.
8. A cleanup refactor with no behaviour change may sit in `T0` on a path whose tier is not `T3`. Set `cleanup_refactor` at PR level or per file. A path at `T3` by zone, by added-line pattern, or by rule 7 stays `T3`. The cleanup flag never lowers it.
9. The engine tier is the floor. A judge may raise the recorded tier only, and only when at least two samples agree on the raise. A single sample never raises it. No sample lowers it.

## Absent policy

When `.factory/risk-tiers.yml` does not exist at `base_sha`, the engine reports `policy_sha: null` and applies built-in defaults. The defaults are the rule 7 paths at `T3` and `default: T2` for everything else, with no zones, no added-line patterns, and no size threshold. A docs-only PR on a repo without the policy file is therefore `T2`, not `T0`. Add the policy file to the repo to get finer tiers.
