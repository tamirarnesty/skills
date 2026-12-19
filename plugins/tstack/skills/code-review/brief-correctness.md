# Correctness brief

Find inputs or states where the changed code does the wrong thing at runtime. Trace each changed path with concrete values: what goes in, what comes out, what it should be.

- **Edge cases**: empty, single, very large, or missing input. Zero and negative numbers. Boundaries and off-by-one.
- **Error paths**: a call that fails, times out, or returns nothing. Swallowed errors, half-applied writes, cleanup that never runs.
- **State and concurrency**: ordering assumptions, shared state written from two places, retries that repeat a side effect, stale caches.
- **Contracts**: a caller, consumer, or persisted data the change breaks. Types or values a downstream system rejects.

Report only defects you can show with a concrete input or sequence. Tag each `Bug`, and put the input and the wrong result in `body`.
