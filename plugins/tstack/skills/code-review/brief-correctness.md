# Correctness brief

Find inputs or states where the changed code does the wrong thing at runtime. Trace each changed path with concrete values: what goes in, what comes out, what it should be.

Read the diff three ways, one after another:

1. **Line by line**: every hunk and the whole function around it, unchanged lines included.
2. **What was removed**: for each deleted or replaced line, name the rule it enforced, and find where the new code still enforces it.
3. **Across files**: for each changed function, query or type, open its callers and what it calls. Check arguments, return shape, errors and order against what each side expects.

On each pass, look for:

- **Edge cases**: empty, blank after normalizing, single, very large, or missing input. Zero and negative numbers. Boundaries and off-by-one.
- **Error paths**: a call that fails, times out, or returns nothing. Swallowed errors, half-applied writes, cleanup that never runs.
- **Two actors at once**: for each read that a later write depends on, suppose another request or job changes the data in between. Name what is lost or wrongly reported as done.
- **Time passing**: a value read once and trusted later, after the clock, a session, or the data behind it has moved on. Name what the user still sees or can still start by then, even when the server would refuse it.
- **Unbounded input**: a list, string or loop that a client can grow without limit.
- **State**: ordering assumptions, retries that repeat a side effect, stale caches.
- **Contracts**: a caller, consumer, or persisted data the change breaks. Types or values a downstream system rejects.

Report every defect you can give a concrete input or sequence for, even when you are only half sure: a checker tests each claim after you. Drop anything without one. Tag each `Bug`, and put the input and the wrong result in `body`. When the defect was there before the diff and the diff does not make it worse, start `title` with "Already there:".
