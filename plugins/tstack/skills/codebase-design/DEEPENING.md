# Deepening

How to deepen a cluster of shallow modules safely, given its dependencies. Uses the vocabulary in [SKILL.md](SKILL.md): **module**, **interface**, **seam**, **adapter**.

## Dependency categories

When assessing a candidate for deepening, classify its dependencies. The category decides how you test the deepened module across its seam.

### 1. In-process

Pure computation, in-memory state, no I/O. Always deepenable. Merge the modules and test through the new interface directly. No adapter needed.

### 2. Local-substitutable

Dependencies with local test stand-ins, such as PGLite for Postgres. Deepenable when the stand-in exists. Run the stand-in in the test suite. The seam stays internal, with no port at the external interface.

### 3. Remote but owned (Ports & Adapters)

Your own networked services, such as microservices or internal APIs. Define a **port**, an interface at the seam. The deep module owns the logic, and the transport is injected as an **adapter**. Tests use an in-memory adapter. Production uses an HTTP, gRPC, or queue adapter.

Recommendation shape: *"Define a port at the seam, implement an HTTP adapter for production and an in-memory adapter for testing, so the logic sits in one deep module even though it's deployed across a network."*

### 4. True external (Mock)

Third-party services you don't control, such as Stripe or Twilio. The deepened module takes the external dependency as an injected port. Tests provide a mock adapter.

## Seam discipline

- **One adapter means a hypothetical seam. Two adapters means a real one.** Introduce a port only when at least two adapters are justified, typically production and test. A single-adapter seam is just indirection.
- **Internal seams vs external seams.** A deep module can have internal seams, private to its implementation and used by its own tests, as well as the external seam at its interface. Keep internal seams out of the interface even when tests use them.

## Testing strategy: replace, don't layer

- Once tests exist at the deepened module's interface, delete the old unit tests on the shallow modules.
- Write new tests at the deepened module's interface. The **interface is the test surface**.
- Assert on observable outcomes through the interface.
- Write tests that survive internal refactors because they describe behaviour. A test that must change when the implementation changes is testing past the interface.
