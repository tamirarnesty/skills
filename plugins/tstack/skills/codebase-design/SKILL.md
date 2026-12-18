---
name: codebase-design
description: Shared vocabulary for designing deep modules. Use when the user wants to design or improve a module's interface, find deepening opportunities, decide where a seam goes, make code more testable or AI-navigable, or when another skill needs the deep-module vocabulary.
metadata:
  upstream: "mattpocock/skills@a496f55 skills/engineering/codebase-design"
---

# Codebase Design

Design **deep modules**. A deep module puts a lot of behaviour behind a small interface, sits at a clean seam, and is testable through that interface.

Use this language and these principles wherever code is designed or restructured. The aim is leverage for callers, locality for maintainers, and testability for everyone.

## Glossary

Use these terms exactly, every time. Consistent language is the whole point.

**Module**: anything with an interface and an implementation. The term is deliberately scale-agnostic. A module can be a function, class, package, or tier-spanning slice. _Avoid_: unit, component, service.

**Interface**: everything a caller must know to use the module correctly. That covers the type signature, invariants, ordering, error modes, required configuration, and performance. _Avoid_: API, signature, which name only the type-level surface.

**Implementation**: what's inside a module, its body of code. It differs from **Adapter**. A Postgres repo is a small adapter with a large implementation. An in-memory fake is the reverse. Say "adapter" when the seam is the topic and "implementation" otherwise.

**Depth**: leverage at the interface. It measures behaviour exercised per unit of interface learned. A module is **deep** when much behaviour sits behind a small interface. It is **shallow** when the interface is nearly as complex as the implementation.

**Seam** _(Michael Feathers)_: a place where you can alter behaviour without editing in that place. It is the *location* where a module's interface lives. Where the seam goes is a design decision separate from what goes behind it. _Avoid_: boundary.

**Adapter**: a concrete thing that satisfies an interface at a seam. The term describes *role*, the slot it fills, and says nothing about what's inside.

**Leverage**: what callers get from depth. Callers get more capability per unit of interface they learn. One implementation pays back across N call sites and M tests.

**Locality**: what maintainers get from depth. Change, bugs, knowledge, and verification concentrate in one place instead of spreading across callers. Fix once, fixed everywhere.

## Deep vs shallow

**Deep module** = small interface + lots of implementation:

```
┌─────────────────────┐
│   Small Interface   │  ← Few methods, simple params
├─────────────────────┤
│                     │
│  Deep Implementation│  ← Complex logic hidden
│                     │
└─────────────────────┘
```

**Shallow module** = large interface + little implementation (avoid):

```
┌─────────────────────────────────┐
│       Large Interface           │  ← Many methods, complex params
├─────────────────────────────────┤
│  Thin Implementation            │  ← Just passes through
└─────────────────────────────────┘
```

When designing an interface, ask:

- Can I reduce the number of methods?
- Can I simplify the parameters?
- Can I hide more complexity inside?

## Principles

- **Depth is a property of the interface, not the implementation.** A deep module can contain small, mockable, swappable parts that stay out of the interface. Besides the **external seam** at its interface, it can have **internal seams** used only by its implementation and tests.
- **The deletion test.** Imagine deleting the module. If complexity vanishes, it was a pass-through. If complexity reappears across N callers, it was earning its keep.
- **The interface is the test surface.** Callers and tests cross the same seam. If you want to test *past* the interface, the module is probably the wrong shape.
- **One adapter means a hypothetical seam. Two adapters means a real one.** Introduce a seam only when something actually varies across it.

## Designing for testability

Good interfaces make testing natural:

1. **Accept dependencies, don't create them.**

   ```typescript
   // Testable
   function processOrder(order, paymentGateway) {}

   // Hard to test
   function processOrder(order) {
     const gateway = new StripeGateway();
   }
   ```

2. **Return results, don't produce side effects.**

   ```typescript
   // Testable
   function calculateDiscount(cart): Discount {}

   // Hard to test
   function applyDiscount(cart): void {
     cart.total -= discount;
   }
   ```

3. **Small surface area.** Fewer methods = fewer tests needed. Fewer params = simpler test setup.

## Relationships

- A **Module** has exactly one **Interface**, the surface it presents to callers and tests.
- **Depth** is a property of a **Module**, measured against its **Interface**.
- A **Seam** is where a **Module**'s **Interface** lives.
- An **Adapter** sits at a **Seam** and satisfies the **Interface**.
- **Depth** produces **Leverage** for callers and **Locality** for maintainers.

## Rejected framings

- **Depth as ratio of implementation-lines to interface-lines** (Ousterhout) rewards padding the implementation. Measure depth as leverage.
- **"Interface" as the TypeScript `interface` keyword or a class's public methods** is too narrow. Interface here includes every fact a caller must know.
- **"Boundary"** collides with DDD's bounded context. Say **seam** or **interface**.

## Going deeper

- **Deepening a cluster given its dependencies**: read [DEEPENING.md](DEEPENING.md) for dependency categories, seam discipline, and replace-don't-layer testing.
- **Exploring alternative interfaces**: read [DESIGN-IT-TWICE.md](DESIGN-IT-TWICE.md) to run parallel sub-agents that design the interface several radically different ways, then compare them on depth, locality, and seam placement.
