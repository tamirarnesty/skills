---
name: tdd
description: Test-driven development. Use when the user wants to build features or fix bugs test-first, mentions "red-green-refactor", or wants integration tests.
metadata:
  upstream: "mattpocock/skills@a496f55 skills/engineering/tdd"
---

# Test-Driven Development

TDD is the red-green loop. This skill makes that loop produce tests worth keeping. It covers what a good test is, where tests go, the anti-patterns, and the rules of the loop. Apply every section on every cycle, before and during the loop.

When you explore the codebase, read `GLOSSARY.md` if it exists. Match test names and interface vocabulary to the project's domain language. Follow the ADRs in the area you touch.

## What a good test is

A good test verifies behavior through a public interface. The code behind it can change entirely while the test stays the same. A good test reads like a specification. "user can checkout with valid cart" names a capability, and the test survives refactors because it ignores internal structure.

See [tests.md](tests.md) for examples and [mocking.md](mocking.md) for mocking guidelines.

## Seams: where tests go

A **seam** is the public boundary you test at. At a seam you observe behavior without reaching inside. Tests live at seams, never against internals.

**Test only at pre-agreed seams.** Before you write any test, write down the seams under test and confirm them with the user. Write tests only at confirmed seams. You can't test everything, so agreeing the seams up front puts the testing effort on the critical paths and complex logic, not on every edge case.

Ask: "What's the public interface, and which seams should we test?" Give each proposed seam a one-line note on what it catches and what it misses.

When the shape of that interface is itself in question, call the Skill tool with "codebase-design" for the vocabulary. Examples are how deep the module is, where the seam belongs, and what the interface exposes. That skill is the shared source of the module, interface, depth, seam, adapter, leverage, and locality terms. Consult it as reference. It is not a session to run.

## Anti-patterns

- **Implementation-coupled**: the test mocks internal collaborators, tests private methods, or verifies through a side channel, such as querying the database instead of using the interface. The tell is that the test breaks on a refactor that changes no behavior.
- **Tautological**: the assertion recomputes the expected value the way the code does, so it passes by construction and can never disagree with the code. Examples are `expect(add(a, b)).toBe(a + b)`, a snapshot derived by hand the same way, and a constant asserted equal to itself. Take expected values from an independent source of truth, such as a known-good literal, a worked example, or the spec.
- **Horizontal slicing**: writing all tests first, then all implementation. Bulk tests verify _imagined_ behavior. They test the _shape_ of things rather than user-facing behavior, they stop reacting to real changes, and they lock in test structure before you understand the implementation. Work in **vertical slices** instead. Write one test, then one implementation, and repeat. Each test is a **tracer bullet** that responds to what the last cycle taught you.

## Rules of the loop

- **Red before green.** Write the failing test first. Then write only enough code to pass it. Build for the current test only.
- **One slice at a time.** Each cycle covers one seam, one test, and one minimal implementation.
- **Refactor in review, outside the loop.** Refactoring belongs to the review stage (see the `code-review` skill), not to the red-green implementation cycle.
