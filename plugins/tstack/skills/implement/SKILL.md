---
name: implement
description: "Implement a piece of work based on a spec or set of tickets."
disable-model-invocation: true
metadata:
  upstream: "mattpocock/skills@a496f55 skills/engineering/implement"
---

Implement the work that the user's spec or tickets describe.

If the user passes a ticket reference, fetch it from the issue tracker and state its title before you start. If the reference is ambiguous, ask.

Call the Skill tool with "tdd" where possible, at pre-agreed seams.

Run typechecking and single test files regularly. Run the full test suite once at the end.

When you finish, call the Skill tool with "code-review" to review the work.

Commit your work to the current branch.
