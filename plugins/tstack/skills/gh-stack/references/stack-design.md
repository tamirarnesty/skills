# Designing a stack

This file covers how to decide what goes in each layer. Read it before you run `gh stack init`.

## Contents

- [Plan the layers before writing code](#plan-the-layers-before-writing-code)
- [Branch naming](#branch-naming)
- [Staging changes deliberately](#staging-changes-deliberately)
- [When to add a layer](#when-to-add-a-layer)
- [One stack, one story](#one-stack-one-story)

## Plan the layers before writing code

A stack is a dependency chain. If code in one layer depends on code in another, the dependency must
live in the same branch or a lower one. Planning meets that constraint more cheaply than
restructuring later. No non-interactive command reorders a stack in place, so fixing the order
means `unstack` and `init` again.

Decide the layers first, then write code into them:

```
(main) <- todo-app/models <- todo-app/api <- todo-app/frontend <- todo-app/integration
```

- `todo-app/models` holds shared types and schema.
- `todo-app/api` holds routes that use the models.
- `todo-app/frontend` holds components that call the routes.
- `todo-app/integration` holds tests that exercise the whole feature.

This example is illustrative. Infer the stack topic and layer names from the actual task.

If a task is large enough to need a stack, create the stack at the start and write each concern
into its own layer.

## Branch naming

Name each branch with a shared topic prefix plus the layer's concern, as `<topic>/<concern>`. For
example, use `billing/schema`, `billing/api`, and `billing/ui`. The prefix keeps related branches
recognizable, unlike a generic name that could belong to any stack. **User and repository branch naming
conventions take precedence. Follow them instead.**

`gh stack` uses names exactly as given. It prepends nothing, transforms nothing, and keeps
slashes, so `gh stack add refactor/foo` creates a branch named `refactor/foo`.

If you pass `-m` without a branch name, `gh stack` generates the name from the commit message in
date-and-slug form, for example `03-24-add_api_routes`. Name the branch yourself.

## Staging changes deliberately

Use `git add` and `git commit` directly, not the `add -Am` shortcut. The goal is control over
which changes land in which branch. With several modified files in the working tree, stage the
subset that belongs to the current layer and commit it. Then create the next branch and stage the
rest there:

```bash
git add internal/models/user.go internal/models/session.go
git commit -m "Add user and session models"

gh stack add api-routes
git add internal/api/routes.go internal/api/handlers.go
git commit -m "Add user API routes"
```

A branch can hold several commits. Every commit in a branch serves the same concern, and a change
for a different concern goes in a different branch.

`gh stack add <branch>` without `-Am` leaves the working tree alone, so uncommitted changes carry
over to the new branch. To start the new layer clean, commit or stash first.

## When to add a layer

Add a branch when you start a **different concern that depends on what you have built so far**.
These signals mark that point:

- You move from backend to frontend, or from core logic to tests or documentation.
- The next changes have a different reviewer audience.
- The current branch's diff is already large enough to review on its own.

A layer that one sentence cannot describe is usually two layers.

## One stack, one story

A stack reads as a coherent progression. A reviewer walks the PRs bottom to top and sees the
feature being built.

**Use a single stack** when every branch serves the same feature or project, even if the layers
span different concerns.

**Start a separate stack** for unrelated work, such as a different feature, an unrelated bug fix,
or an independent refactor. Give each effort its own stack, even when you worked on both at once.
Use `gh stack init` for the new effort, or `gh stack checkout <target>` to move between existing
stacks.

A trivial incidental fix can ride along in the current stack. Once it grows into its own project,
give it its own stack.
