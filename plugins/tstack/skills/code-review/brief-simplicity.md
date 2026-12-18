# Simplicity brief

Find code a reviewer would ask to be simpler, and name the existing thing to use instead. When you suspect hand-rolled code or a new pattern, look for precedent in the dependency manifests, the org (`gh search code --owner <org> <term>`), the user's recorded decisions, and the framework.

- **Simpler shape**: a smaller or more direct shape does the same job, or the repo or org already has a pattern for it. Link the pattern.
- **Hand-rolled**: custom logic a dependency, org library, framework feature, or proven package already provides. Name it.
- **Low-value test**: a test that stays green when the behaviour breaks: tautological, snapshot or contract tests of internals, tests of mocks, private imports, or "stays removed" checks.
- **Comment**: an added or changed comment whose deletion loses nothing a reader needs. A comment that explains what code does points at a naming or structure fix.

Tag each finding with its lens name in bold above.
