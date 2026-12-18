# Simplicity brief

Read the diff and commit log from the `diff.patch` and `log.txt` paths in your prompt, never from a fresh `git diff` or `git log`. Read any full file at head with `git show <head>:<path>`.

Find code a reviewer would ask to be simpler. For each finding, name the existing thing to use instead.

## 1. Search for precedent first

Before you judge anything:

1. Read the dependency manifests.
2. For each new helper, pattern, or concept the diff introduces, run `gh search code --owner <org> <term>`.
3. Search the user's context system for a recorded decision or pattern on the same problem.
4. Check the framework's own features.

## 2. Look through four lenses

- **Simplest solution**: a smaller or more direct shape does the same job, or the diff adds a new pattern where the repo or org already has one. Name the existing pattern, with a link.
- **Hand-rolled code**: custom logic that something else already provides. That can be a dependency already in the manifest, an org library, a framework feature, or a battle-tested package. Name it.
- **Low-value tests**: a test earns its place when breaking the behaviour turns it red.
  Flag tests that stay green either way. These include tautological tests that assert what the test set up, contract or snapshot tests of internals, and tests of mocks. They also include tests that import private internals and tests that a removed thing stays removed.
- **Comments**: apply the deletion test to every added or changed comment and docstring. Give each a keep or delete verdict.
  A comment stays only when deleting it loses something a reader needs. A comment that explains what code does points at a naming or structure fix. Put a ticket key in code only inside a `TODO(KEY)` for a real follow-up.

## 3. Report

Give each finding as the lens, `file:line`, the issue, and the replacement. Keep the report under 400 words.

End with a **Searched** line. List each org and context-system search you ran and what it turned up. The report is done when that line is present and every changed file has been through all four lenses.
