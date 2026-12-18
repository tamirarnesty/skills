# Command behavior

`gh stack <command> --help` is authoritative for flags and arguments. `gh stack help <command>`
prints only the top-level help. This file covers only the behavior that `--help` leaves out, such as
preconditions, side effects, atomicity, and failure modes.

## Contents

- [init](#init)
- [add](#add)
- [push](#push)
- [submit](#submit)
- [link](#link)
- [sync](#sync)
- [rebase](#rebase)
- [view](#view)
- [checkout](#checkout)
- [unstack](#unstack)
- [merge](#merge)
- [Navigation](#navigation)

## init

Creates the stack and checks out the **last** branch in the list, so a single `init` can lay down
the whole chain: `gh stack init auth api frontend`.

If another worktree already has the final existing branch checked out, adoption still succeeds.
The command reports the owner and leaves the invoking checkout unchanged.

`init` processes branch arguments from bottom to top. Existing branches are adopted. If the first
branch does not exist, `init` creates it from the trunk. It creates each later new branch from the
branch immediately before it. No separate adopt mode exists, because existence decides. `--base`
selects a non-default trunk.

`init` also enables `git rerere`. Under a TTY, the first run in a repo asks for confirmation. To
skip it, set `git config rerere.enabled true` beforehand.

## add

- **Run it from the top branch** of the stack, or from the trunk when the stack is still empty.
  Anywhere else, it exits **5** with `can only add branches on top of the stack`. Run `gh stack top`
  first.
- **Uncommitted changes carry over.** Without `-Am`, `add` does not touch the working tree, so
  staged and unstaged changes follow you onto the new branch. Commit or stash first for a clean start.
- **`add -Am` commits in place when the current branch has no commits yet**, for example right
  after `init`. It does not create a branch then. The first layer usually needs its content before
  a second layer exists.
- `-A` and `-u` are mutually exclusive, and both require `-m`.
- `add` can adopt an existing branch that another worktree owns without checking it out. It rejects
  the commit and stage shortcuts before any staging or membership change, so it never commits
  another worktree's files.

## push

Pushes every active branch, meaning every branch that is neither merged nor queued, in one atomic multi-ref push with per-branch
`--force-with-lease`.

All branch updates succeed or fail together. `push`, `submit`, `sync`, and `link` accept
`--no-atomic` to allow partial updates. Any non-empty `GH_STACK_NO_ATOMIC`, for example `1`, opts
out by default. `--no-atomic=false` overrides the environment. A failed atomic push never retries
non-atomically.

`push` never creates or updates pull requests. Use `submit` to do that.

## submit

Pushes all active branches together. It then creates a PR for every branch that lacks one, based on
the first non-merged ancestor. Last, it links the PRs into a Stack on GitHub.

- **Atomic pushes by default.** One multi-ref push with per-branch `--force-with-lease` precedes
  the bottom-to-top loop that creates and updates PRs, even with atomicity off. A failed push
  stops before that loop. PR and stack API operations are not atomic. A later API failure does not
  undo the push.
- **A fully merged stack cannot be extended.** When every PR in the current stack is already merged,
  `submit` forks the remaining unmerged branches into a **new** stack rooted at the trunk and creates
  it on GitHub, leaving the merged stack untouched.
- **Title generation with `--auto`:** a branch with a single commit uses that commit's subject as
  the title and its body as the PR body. A branch with multiple commits humanizes the branch name
  by turning hyphens and underscores into spaces. No flag sets a custom title or body. Use
  `gh pr edit` afterwards.
- `--open` marks new *and existing* PRs ready for review. Without it, new PRs are drafts.
- The repository must have stacked PRs enabled. If it does not, `submit` exits **9** when
  non-interactive. Under a TTY, it offers to create ordinary unstacked PRs instead.

## link

Creates or updates a stack on GitHub **without any local tracking state**. This is the path for
branches managed by another tool. Worktrees alone do not require `link`: local tracking is shared.

- Give arguments bottom to top. Each is a branch name or a PR number. `link` tries a numeric
  argument as a PR number first and falls back to a branch name.
- **A numeric first argument is treated as a stack number only when a stack with that number
  exists.** In that case the remaining arguments are appended to the top of that stack and you do
  not re-list its current PRs: `gh stack link 7 feature-c`. Arguments already in the stack are
  skipped. Arguments that belong to a different stack are rejected.
- `link` pushes branch arguments automatically, without force and atomically by default. It creates
  missing PRs with auto-generated titles and correctly chained bases. It corrects existing PRs that
  have a wrong base.
- Stack membership is **additive only**. `link` never removes a PR from a stack.

## sync

`sync` is the routine command. It runs these steps in order:

1. **Fetch** from the remote.
2. **Reconcile with the GitHub stack.** PRs added to the stack on github.com are pulled down and
   appended locally. On divergence, `sync` aborts when non-interactive. See `troubleshooting.md`.
3. **Fast-forward the trunk.** Skipped when already current. Warns when diverged.
4. **Cascade rebase when needed.** This runs if the trunk moved, a stack branch was fast-forwarded
   from its remote, or a branch no longer contains its expected parent. Merged PRs are handled
   automatically. On conflict, **all branches are restored** to their pre-rebase state and the
   command exits **3**.
5. **Push** all active branches, atomically by default.
6. **Refresh PR state** from GitHub.
7. **Sync the stack object.** Link open PRs into a stack, additively, only when two or more PRs
   exist. `sync` never opens PRs. `submit` opens them.
8. **Prune** local branches for merged PRs, only when `--prune` is passed in a non-interactive
   environment.

`sync` updates affected clean worktrees automatically. A dirty, busy, or unavailable owner stops
unsafe updates, and pruning skips branches occupied elsewhere. Cascade rollback does not undo
earlier fetches or completed fast-forwards. A partial restoration failure keeps the recovery state.

## rebase

Pulls from the remote and cascade-rebases. Use it when `sync` reported a conflict or when you need
to rebase only part of the stack.

- `--upstack` rebases from the current branch to the top. This is what you run after editing a
  lower layer.
- `--downstack` rebases from the trunk to the current branch.
- `--no-trunk` skips fetching and the trunk rebase entirely, aligning stack branches with each
  other only.
- Run `--continue` after you stage resolutions. `--abort` restores every branch.
- A merged PR is detected automatically and replayed with `--onto` against the correct target, so a
  squash-merged parent does not produce spurious conflicts.
- Starting a rebase while one is in progress exits **7**.
- Occupied branches are rebased in their clean owning worktrees. Unoccupied branches use the
  origin. Resolve and stage conflicts at the reported path. `--continue` and `--abort` can run from
  any linked worktree and use the recorded owners. `rebase` never auto-stashes, and it never
  creates or removes worktrees.

## view

- `--json` writes the machine-readable payload to stdout. Its schema is in `SKILL.md`.
- Bare `view` opens a full-screen TUI when stdout is a TTY, and prints static text when piped.
- `--short` prints a compact one-line-per-branch summary and never opens the TUI, but it is
  formatted for humans. Parse `--json` instead.
- `view` refreshes PR state from GitHub as a best-effort side effect. It still succeeds when the API
  is unreachable.

## checkout

Accepts a stack number, PR number, PR URL, or branch name.

- A bare number resolves as a **stack number first**, then a PR number, then a branch name.
- Stack numbers, PR numbers, and PR URLs fetch from GitHub, pull the branches down, and set the
  stack up locally.
- If a local stack already exists over those branches with a different composition, `checkout`
  cannot be forced past it. Run `gh stack unstack --local` first, then retry.
- `checkout` relies on `remote.pushDefault` when several remotes exist.
- `--print-path` requires an explicit target and never prompts. For a target another worktree owns,
  it prints that owner's path without switching. For an unoccupied target, it checks the target out
  here and prints the current root. Without path mode, a target another worktree owns exits nonzero
  and does not switch.

## unstack

Removes the stack **grouping** only. It never deletes pull requests or branches.

- With no argument, it targets the active stack, which is the one that contains the current branch.
  It removes that stack on GitHub and locally.
- With a stack number, it works through the API from anywhere in the repository, whether or not the
  stack is tracked locally. It also removes local tracking when present.
- `--local` removes local tracking only and never contacts GitHub. Combining `--local` with a stack
  number that is not tracked locally is an error.
- An unknown stack number exits **2**.

## merge

- Scope the merge with an argument. Pass a PR number to merge that PR and every unmerged PR below it in the
  stack, or pass a stack number to merge every unmerged PR in that stack.
- **All-or-nothing.** If any PR in that exact merge set cannot merge, none do, and `merge` reports
  the reason.
- The method comes from `--squash`, `--rebase`, `--merge`, or `--merge-method <method>`. Without
  one, `merge` reuses the last-used method.
- Before merging, `merge` checks only that each PR is open and not a draft. Stacks cannot bypass
  merge requirements.
- **A merge queue on the base branch overrides everything.** The stack joins the queue instead of
  merging. The queue chooses the method and ignores any method flag with a warning. Queued PRs
  enter the queue together but land as the queue processes them, so they can merge in separate
  groups.
- `gh pr merge` cannot merge a stack. Use `gh stack merge`.

## Navigation

`up`, `down`, `top`, `bottom`, and `trunk` are always non-interactive. `up` and `down` accept a
count (`gh stack up 3`). Movement clamps at the stack bounds, and merged branches are skipped when
navigating from an active branch, so `bottom` lands on the lowest *unmerged* branch.

`gh stack switch` is a selection menu with no non-interactive path. Use the commands above.

All five navigation commands support `--print-path`, as does explicit-target `checkout`. Success
writes only an absolute raw path and a newline to stdout. Diagnostics go to stderr, and errors leave
stdout empty. Check the exit status before using the path:

```bash
gscd() {
  local target
  target=$(gh stack "$@" --print-path) || return $?
  if [ -z "$target" ]; then
    printf '%s\n' 'gh stack returned an empty path' >&2
    return 1
  fi
  cd -- "$target"
}
gscd checkout auth
```

`gscd` is a Bash or Zsh function that you define yourself. gh-stack does not install it. Pass path
output to `cd` as shown, and never pass it to `eval`.
