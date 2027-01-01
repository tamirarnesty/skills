# Simplicity brief

Find code a reviewer would ask to be simpler, and name the existing thing to use instead. A ticket that asks for a shape does not settle it.

Make four passes before the list below:

1. **Each new function, constant, type or component**: search the shared modules and the files next to the change for one that already does the job.
2. **Each import added to code that runs in a browser or at startup**: open the imported module and read its own imports. Name anything heavy that comes along and is not needed there.
3. **Each new script, parser, formatter, lint rule, config or manual setup step**: name the platform feature, framework feature or package that already does it. Look in the dependency manifests, the org (`gh search code --owner <org> <term>`), the user's recorded decisions, and the docs of the platform and framework. When nothing does, say in your reply what you checked.
4. **Each new branch, special case and state**: find the test that fails when it breaks. Put every one without such a test in one `Untested` claim, each named. Leave out code the diff only moves, one-off scripts, internals, and anything whose only test would be a low-value one.

- **Simpler shape**: a smaller or more direct shape does the same job, or the repo or org already has a pattern for it. Link the pattern.
- **Reuse**: new code that repeats something this repo already has. Name the existing helper and its file.
- **Redundant state**: a stored value that can be derived from another, or two that must be kept in step.
- **Tangled code**: near-copies that differ in one value, deep nesting, or dead code the change leaves behind.
- **Hand-rolled**: custom logic a dependency, org library, framework feature, or proven package already provides. Name it.
- **Low-value test**: a test that stays green when the behaviour breaks: tautological, snapshot or contract tests of internals, tests of mocks, private imports, or "stays removed" checks.
- **Comment**: an added or changed comment whose deletion loses nothing a reader needs. A comment that explains what code does points at a naming or structure fix.
- **Wasted work**: work or weight nobody needs. Give the measured cost when a build or log shows it.
  - A repeated query, a result computed twice, or independent calls run one after another.
  - Blocking work added to startup or a hot path.
  - Code or data loaded where it is never used.
  - A long-lived object or closure that keeps large values alive.
- **Wrong layer**: a rule enforced in one caller that belongs in the shared module, or a special case patched where the cause is elsewhere. Name the more general change.

Tag each finding with its lens name in bold above, or `Untested` for the fourth pass.
