---
name: gh-stack
description: >
  Manages stacked PRs and splits multi-part work into reviewable branches with gh-stack.
  Use for stack creation, viewing, edits, push, submit, sync, rebase, merge, or checkout;
  when asked to split or isolate work for review; whenever a user mentions a stack,
  branch layers, dependent PRs, or gh stack; or when a stack is checked out.
metadata:
  author: github
  version: "0.2.0"
  upstream: "github/gh-stack@80b6d6e skills/gh-stack"
  changes: "Adds a tree-shaped stacks recovery path to references/troubleshooting.md."
---

# gh-stack

`gh stack` is a [GitHub CLI](https://cli.github.com/) extension for stacked branches and pull
requests. A stack is an ordered chain of branches rooted on a trunk. Each branch has one PR based
on the branch below it, so a reviewer sees only that layer's diff.

`gh stack` prints a stack trunk-first, left to right:

```
(main) <- auth <- api <- frontend
```

Left is the **bottom**, and right is the **top**. `auth` is based on `main` and merges first.
`frontend` merges last. `up` moves toward the top, away from trunk, and `down` moves toward trunk.
Put foundational work at the bottom and the code that depends on it above. To choose the layers,
read `references/stack-design.md`.

## Setup

Install Git 2.36 or later and authenticate the GitHub CLI.

```bash
gh extension install github/gh-stack
git config rerere.enabled true         # remember conflict resolutions
git config remote.pushDefault origin   # required if the repo has more than one remote
```

## Non-interactive use

`gh stack` branches on whether **stdout is a TTY**. When piped, most commands error cleanly or
print static text. Under a PTY, the same commands open a prompt or a full-screen TUI and block
forever. Agent harnesses differ, so always pass the flags below.

**Multiple remotes.** Pass `--remote <name>` to `push`, `submit`, `sync`, `rebase`, and `link`
unless `remote.pushDefault` is configured. `checkout` and `trunk` have no `--remote` flag and
require the config.

| Always run | Never run bare | Why |
|---|---|---|
| `gh stack view --json` | `gh stack view` | opens a TUI under a PTY |
| `gh stack submit --auto` | `gh stack submit` | prompts for a title per new PR |
| `gh stack merge <target> --yes` | `gh pr merge` | `gh pr merge` cannot merge a stack |
| `gh stack init <branch>...` | `gh stack init` | prompts for branch names |
| `gh stack add <branch>` | `gh stack add` | prompts for a name, and fails even when piped |
| `gh stack checkout <target>` | `gh stack checkout` | opens a selection menu |
| `gh stack up` / `down` / `top` / `bottom` | `gh stack switch` | `switch` is menu-only |
| Nothing | `gh stack modify` | TUI-only, no non-interactive path |

- `view --short` is safe in both modes, but its format is for humans. Parse `--json`.
- **`checkout <pr>` when a different local stack already covers those branches** cannot be forced.
  Run `gh stack unstack --local` first, then retry. That command keeps the stack on GitHub.
- **Worktrees.** Local stacks share one common-directory catalog. To locate a branch that another
  worktree owns without taking its checkout, pass `--print-path` to navigation or to
  explicit-target `checkout`. An unoccupied target is checked out here first. Check the exit
  status before you change directories. Parse stdout only from a successful path-mode run, and
  ignore status messages.

## Branch placement

- **Starting multi-part work.** Create the stack before you write files. Put one dependent concern
  in each layer, bottom to top, from the start.
- **Editing an existing stack.** Check out the layer that owns the change before you edit. Commit
  each concern on the layer that owns it, never on the current top branch. Run
  `gh stack view --json`. If ownership is unclear, inspect `git log --all -- <path>`. Then check
  out the owner, edit, commit, rebase upstack, and return to top.

```bash
gh stack down                   # or: gh stack checkout api
git add ... && git commit -m "Add get-user endpoint"
gh stack rebase --upstack       # replay every branch above onto the change
gh stack top                    # return to where you were
gh stack push
```

## Core loop

```bash
gh stack init auth              # create the stack and check out its branch
git add ... && git commit -m "Add auth middleware"
gh stack add api                # next layer, branched from the current one
git add ... && git commit -m "Add API routes"
gh stack submit --auto          # push every branch and open draft PRs
gh stack view --json            # confirm
```

To create PRs ready for review instead of drafts, add `--open` to `submit`. Branch names are
verbatim. `gh stack add refactor/foo` creates `refactor/foo`.

## Staying in sync

```bash
gh stack sync                   # fetch, reconcile with GitHub, rebase, push, refresh PR state
gh stack sync --prune           # also delete local branches for merged PRs
```

When non-interactive, pruning happens only with `--prune`. If the local and remote stacks have
diverged, `sync` prints both chains, makes no changes, and exits 0 with `Sync aborted`. For
recovery, read `references/troubleshooting.md`.

## Merging

Scope the merge with an argument:

```bash
gh stack merge 42 --yes          # PR #42 plus every unmerged PR below it
gh stack merge 7 --yes           # every unmerged PR in stack #7
gh stack merge 42 --yes --squash # or --merge, --rebase, --merge-method <method>
```

A PR number merges that PR and every unmerged PR below it. A stack number merges every unmerged PR
in that stack. The merge is all-or-nothing. If any PR in that set cannot merge, none do.

Without a method flag, `merge` reuses the last-used method. If the base branch uses a merge queue,
the stack is queued instead. The queue picks the method and ignores any method flag with a warning.
Queued PRs can land in separate groups.

## Reading state

`gh stack view --json` writes JSON to **stdout**. Status messages go to **stderr**. Branch on exit
codes, and leave status messages unparsed.

```
trunk           string
currentBranch   string
branches[]      name, head, base, isCurrent, isMerged, isQueued, needsRebase
branches[].pr   number, url, state ("OPEN" | "MERGED" | "QUEUED"); absent when no PR exists
```

`base` is the saved SHA of the parent branch that this branch last contained. It can be older than
the parent's current tip. `needsRebase` is true when the current parent tip is no longer an
ancestor of the branch.

## Exit codes

| Code | Meaning | Recovery |
|---|---|---|
| 0 | Success | None |
| 1 | Generic error | Read stderr |
| 2 | Not in a stack | `gh stack init`, or `gh stack checkout <target>` |
| 3 | Rebase conflict | Follow the Exit 3 recovery below |
| 4 | GitHub API failure | Check `gh auth status`, retry |
| 5 | Invalid arguments | Fix the invocation. See `<command> --help` |
| 6 | Disambiguation required | Branch is in several stacks. Check out a non-shared branch |
| 7 | Rebase already in progress | `gh stack rebase --continue` or `--abort` |
| 8 | Stack file locked | Another `gh stack` process is writing. Retry after about 5 seconds |
| 9 | Stacked PRs unavailable | Not enabled on the repository. Tell the user |
| 10 | Modify recovery required | `gh stack modify --abort` |

**Exit 3 recovery.**

- After `gh stack rebase`, resolve the files, run `git add`, then run `gh stack rebase --continue`.
  To restore the stack instead, run `gh stack rebase --abort`.
- After `gh stack sync`, the stack is already restored. Run `gh stack rebase` to recreate the
  conflict, then resolve and continue as above.

## Constraints

- Stacks are strictly linear. Each branch has one parent and at most one child. Use separate stacks
  for parallel work.
- `rebase` and `sync` update affected clean worktrees automatically. They never auto-stash, and
  they never create or remove worktrees. Mutations serialize across the clone. Recover a paused
  operation in the owners it recorded.
- `modify` supports stack branches spread across worktrees, but its editor stays TUI-only. Its
  actions run in the affected clean owners, and unoccupied branches use the origin. Source branches
  of a drop or fold keep their worktrees. Recovery flags can run from any worktree and use the
  recorded operation owners. Never resolve or stage in the caller's tree unless the diagnostic names
  it.
- No non-interactive command reorders or removes branches. Errors can suggest `gh stack modify`,
  but it is TUI-only. Restructure with `unstack` and then `init`.
- PR titles and bodies are auto-generated. To change them, run `gh pr edit` afterwards.

## More detail

`gh stack <command> --help` is authoritative for flags and arguments. `gh stack help <command>`
prints only the top-level help.

Open only the reference whose trigger matches the task.

- `references/stack-design.md`. Read it before you create a stack, or when you decide how many
  layers to use, what belongs in each one, or whether work belongs in a new stack.
- `references/commands.md`. Read it when a command fails unexpectedly, or when you need its
  preconditions, side effects, atomicity, or ordering guarantees.
- `references/troubleshooting.md`. Read it on a rebase conflict, after a squash merge, on local
  and remote divergence, when you restructure a stack, when PRs branch into a tree, or when another
  tool drives the stack.
