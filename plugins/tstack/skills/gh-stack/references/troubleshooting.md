# Troubleshooting and recovery

## Contents

- [Rebase conflicts (exit 3)](#rebase-conflicts-exit-3)
- [After a squash merge](#after-a-squash-merge)
- [Local and remote stacks have diverged](#local-and-remote-stacks-have-diverged)
- [Restructuring a stack](#restructuring-a-stack)
- [Branch belongs to several stacks (exit 6)](#branch-belongs-to-several-stacks-exit-6)
- [Driving stacks from another tool or worktree](#driving-stacks-from-another-tool-or-worktree)
- [Tree-shaped stacks](#tree-shaped-stacks)
- [Stack file is locked (exit 8)](#stack-file-is-locked-exit-8)
- [An interrupted modify session (exit 10)](#an-interrupted-modify-session-exit-10)

## Rebase conflicts (exit 3)

`rebase` and `sync` both exit 3 on conflict. `sync` restores every branch to its pre-rebase state
first, so a failed `sync` leaves nothing half-applied. A failed `rebase` stops mid-flight and waits.

```bash
gh stack rebase
# exit 3 — conflicted paths are listed on stderr
git add <resolved paths>
gh stack rebase --continue     # repeat if the next branch also conflicts
```

`gh stack rebase --abort` restores every branch in the stack, not just the current one.

`init` enables `git rerere`, so Git replays a conflict resolution automatically the next time the
same conflict appears. Repeats are common, because a change low in the stack is rebased through
every branch above it. Without `rerere`, resolve each repeated conflict by hand on each affected
layer.

## After a squash merge

A squash merge replaces the branch's commits with one new commit, so the originals no longer exist
in the trunk's history and an ordinary rebase would try to replay them again.

`gh stack sync` detects this and rebases with `--onto` against the correct target, skipping the
merged branch:

```bash
gh stack sync
gh stack view --json    # merged branch reports "isMerged": true, "state": "MERGED"
```

You need no manual action. If the replay conflicts, `sync` restores all branches and exits 3. Run `gh stack rebase` to rerun
the rebase. It stops at the conflict. Resolve it, then run `--continue` until the rebase completes.
To also delete local branches for merged PRs, run `gh stack sync --prune`.

## Local and remote stacks have diverged

Divergence means the local stack and the stack on GitHub changed in different ways. For example,
someone added branches locally while a PR was added to the stack on github.com.

When non-interactive, `sync` prints both chains, changes nothing, and exits **0** with
`Sync aborted`. Exit 0 here does not mean the sync happened. Check for that message, or rerun
`gh stack view --json` and compare.

Pick one of two resolution paths:

- **Keep the remote version.** Drop local tracking and pull the stack back down.

  ```bash
  gh stack unstack --local          # keeps the stack on GitHub
  gh stack checkout <stack-number>  # or a PR number
  ```

- **Keep the local version.** Remove the grouping on GitHub, then recreate it from local state.

  ```bash
  gh stack unstack                  # removes the grouping; PRs and branches survive
  gh stack init --base main branch-1 branch-2  # use your trunk and desired branch order
  gh stack submit --auto
  ```

Neither path deletes pull requests or branches. Merged or queued PRs stay stacked on GitHub, but a
successful unstack still removes local tracking. If every PR is locked, GitHub rejects the
operation and local tracking stays. To remove only local tracking, use `--local`.

## Restructuring a stack

No non-interactive command reorders, renames, or removes branches. When `add` runs from the wrong
branch, it suggests `gh stack modify`, but that command is TUI-only. Tear the stack down and rebuild
it instead:

```bash
gh stack unstack                       # removes local tracking and the GitHub grouping
# Rename or drop branches, and rewrite ancestry as needed.
gh stack init --base main branch-1 branch-2 branch-3
gh stack submit --auto                 # re-link on GitHub
```

`init` adopts branches that already exist, so the rebuild reuses them. Existing PRs survive. Once Git ancestry is correct, `submit` updates their base branches and
re-links the stack on GitHub.

Changing metadata does **not** change Git ancestry. Reorder commits first, then rebuild the stack.
For example, run these commands to change `main <- models <- migration <- ui` into
`main <- migration <- models <- ui`:

```bash
old_models=$(git rev-parse models)
old_migration=$(git rev-parse migration)
git rebase --onto main "$old_models" migration
git rebase --onto migration main models
git rebase --onto models "$old_migration" ui
gh stack unstack
gh stack init --base main migration models ui
```

The first rebase moves migration-only commits onto trunk. The second replays model commits above
them. The third replays UI-only commits above models. Save the old boundary SHAs before you move
any branch. For a different reorder, identify each layer's range with
`git log <old-parent>..<branch>`, then replay the ranges bottom to top.

## Branch belongs to several stacks (exit 6)

Commands exit 6 when the current branch cannot identify a single stack. Usually the branch is the
trunk of more than one stack. No flag disambiguates.

```bash
gh stack checkout <a-branch-unique-to-the-intended-stack>
```

Then rerun. Commands that take an explicit stack number, such as `merge 7` and `unstack 7`, avoid the
problem because they do not infer the stack from the current branch.

## Driving stacks from another tool or worktree

`gh stack link` creates and updates stacks only through the API, with no local tracking state.
Use it when jj, Sapling, git-town, or another external workflow manages the branches outside
gh-stack's local catalog. Linked worktrees themselves are supported: they share
`<common-dir>/gh-stack` and do not require `link`.

```bash
gh stack link branch-a branch-b branch-c        # bottom to top
gh stack link --base develop --open a b c       # non-default trunk, ready for review
gh stack link 10 20 30                          # by PR number
gh stack link 7 feature-d                       # append to existing stack #7
```

`link` writes no local state, so, the local navigation commands (`up`, `down`, `top`, `bottom`)
do not work on the result. To add local tracking later, run `gh stack checkout <stack-number>`.

Git 2.36 or later is required. gh-stack consolidates legacy worktree catalogs automatically only
when their definitions agree or are disjoint. It keeps the originals. On a migration conflict,
reconcile the reported source definitions instead of choosing the newest file. Finish legacy
operations in their original worktree first. Use one gh-stack version for every writer in a clone.

Navigation leaves another worktree's checkout alone. Pass `--print-path` with an explicit target.
Check the exit status, then change directory to the quoted output. `rebase` and `sync` update only
affected clean owners. When those owners are dirty, commit or stash by hand. gh-stack never stashes
automatically, and it never creates or removes worktrees.

For `git init --separate-git-dir` repositories, gh-stack supports running from the main worktree.
It also supports existing absolute or relative `core.worktree` backlinks, including settings in the
main `config.worktree`. Discovery fails only when you run from a linked worktree and the main
worktree has no backlink. If gh-stack needs a main owner it cannot resolve, it tells you to run
from the main worktree or to supply the backlink. Unaffected worktrees continue. Navigate only to
checkouts gh-stack reports, never to an administration directory. gh-stack reads existing
backlinks without adding a private registry or changing Git configuration.

## Stack file is locked (exit 8)

Another `gh stack` process holds either the short catalog lock (`<common-dir>/gh-stack.lock`) or
the clone-wide mutation lock (`<common-dir>/gh-stack-operation.lock`). Wait and retry. Read-only
views stay available. Leave lock files in place, and never delete them to bypass coordination.
Shared recovery journals also guard paused operations after their process lock is released.

## An interrupted modify session (exit 10)

`gh stack modify` is TUI-only, so an agent never runs it. If someone else left a repository in
this state, restore it:

```bash
gh stack modify --abort
```

`submit` also detects a pending modify state. Under a TTY, it asks before it overwrites the
matching stack on GitHub with local state. An unrelated stack cannot consume or clear that journal.

`modify` supports stacks spread across worktrees, but agents still never launch its TUI. Renames,
fold-down cherry-picks, and rebases run in the matching clean owners. Only the origin switches for
unoccupied branches. The sources of a drop or fold keep their worktrees. Resolve and stage in the
worktree the conflict reports, then run `modify --continue` from any linked worktree. A later
conflict can be in a different owner. `--abort` reverses owner-local renames. It restores only the
refs the operation touched and deletes only the refs it proved it created. It never deletes
worktrees. A missing owner, an externally changed ref, or a save failure keeps the journal.

## Tree-shaped stacks

gh-stack models a stack as one line. When PRs branch into a tree (one parent with two or more child PRs), manage the tree with plain Git and keep gh-stack for any linear run inside it.

1. Read each PR's real base before moving anything: `gh pr view <n> --json baseRefName,headRefName`.
2. Back up every branch you will move: `git update-ref refs/backup/<branch> <branch>`.
3. After changing a parent, replay each child onto it, parents before children:

   ```bash
   git rebase --update-refs --onto <parent> refs/backup/<parent> <child>
   ```

   `--update-refs` carries along any branch stacked inside the replayed range, so a linear run above the child moves in one step. Starting from the backed-up parent tip replays only the child's own commits. Commits the parent already rewrote are never replayed twice.
4. Run lint and tests on each moved tip, push each with `--force-with-lease`, and confirm with `git diff refs/backup/<branch> <branch>` that only the intended change moved.
5. Delete the backups: `git update-ref -d refs/backup/<branch>`.

