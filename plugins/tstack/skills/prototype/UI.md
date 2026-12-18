# UI Prototype

Generate **several radically different UI variations** on one route, switchable from a floating bottom bar. The user flips between variants in the browser and picks one, or takes parts from several. Then the rest is thrown away.

If the question is about logic or state rather than looks, use [LOGIC.md](LOGIC.md).

## When this is the right shape

- "What should this page look like?"
- "I want to see a few options for this dashboard before committing."
- "Try a different layout for the settings screen."
- Any time the user would otherwise spend a day choosing between three vague mockups in their head.

## Two sub-shapes: strongly prefer sub-shape A

A UI prototype is much easier to judge inside the rest of the app, with the real header, sidebar, data, and density. On an empty throwaway route, every variant looks fine. Use sub-shape A whenever an existing page can plausibly host the variants. Use sub-shape B only when the prototype has no nearby home.

### Sub-shape A: adjustment to an existing page (preferred)

The route already exists. Render the variants **on the same route**, gated by a `?variant=` URL search param. The existing data fetching, params, and auth stay. Only the rendering changes.

A thing with no page yet that would naturally live inside one is still sub-shape A. Examples are a new dashboard section, a new card on the settings screen, or a new step in an existing flow. Mount the variants inside the host page.

### Sub-shape B: a new page (last resort)

Use sub-shape B only when the thing has no existing page to live in. Examples are an entirely new top-level page, or a flow that cannot be embedded anywhere sensible.

Create a **throwaway route** that follows the project's existing routing convention and top-level structure. Name it so it is obviously a prototype, for example with the word `prototype` in the path or filename. Use the same `?variant=` pattern.

Before you commit to sub-shape B, confirm that no existing page could host it. An empty route hides design problems that a populated one exposes.

Both sub-shapes use the same floating bottom bar.

## Process

### 1. State the question and pick N

Default to **3 variants**. Cap at 5, because past that the variants stop being radically different.

Write the plan in one line, in the prototype's location or a top-of-file comment:

> "Three variants of the settings page, switchable via `?variant=`, on the existing `/settings` route."

The written plan lets the user push back now or later.

### 2. Generate radically different variants

Draft each variant. Hold each one to:

- The page's purpose and the data it has access to.
- The project's component library or styling system, such as TailwindCSS, shadcn, MUI, or plain CSS.
- A clear exported component name, such as `VariantA`, `VariantB`, or `VariantC`.

Make variants **structurally different**, with a different layout, information hierarchy, and primary affordance. Different colours alone do not count. Three slightly tweaked card grids are wallpaper, not a UI prototype. If two drafts come out too similar, redo one with explicit "do not use a card grid" guidance.

### 3. Wire them together

Create one switcher component on the route:

```tsx
// pseudo-code, adapt to the project's framework
const variant = searchParams.get('variant') ?? 'A';
return (
  <>
    {variant === 'A' && <VariantA {...data} />}
    {variant === 'B' && <VariantB {...data} />}
    {variant === 'C' && <VariantC {...data} />}
    <PrototypeSwitcher variants={['A','B','C']} current={variant} />
  </>
);
```

For sub-shape A, keep all the existing data fetching above the switcher. Only the rendered subtree changes per variant.

For sub-shape B, the throwaway route under `/prototype/<name>` mounts the same switcher.

### 4. Build the floating switcher

Build a small fixed-position bar at the bottom centre of the screen with three parts:

- **Left arrow** cycles to the previous variant and wraps around.
- **Variant label** shows the current variant key, plus the variant's exported name if it has one, for example `B (Sidebar layout)`.
- **Right arrow** cycles forward and wraps around.

Behaviour:

- Clicking an arrow updates the URL search param through the framework's router, so the variant is shareable and survives a reload. Examples are `router.replace` on Next and `navigate` on React Router.
- The `←` and `→` arrow keys also cycle. Let arrow keys pass through when an `<input>`, `<textarea>`, or `[contenteditable]` has focus.
- Make the bar visually distinct from the page, for example a high-contrast pill with a subtle shadow, so it is obviously not part of the design under review.
- Hide the bar in production builds. Gate it on `process.env.NODE_ENV !== 'production'` or an equivalent check, so a stray prototype merge cannot ship the bar to users.

Put the switcher in one shared component that both sub-shapes reuse. Place it where the project keeps shared UI.

### 5. Hand it over

Give the user the URL and the `?variant=` keys. They flip through when they get to it. The most useful feedback is usually **"I want the header from B with the sidebar from C"**. That combination is the design they want.

### 6. Capture the answer and clean up

Once a variant wins, capture the answer, meaning which variant and why. Then capture the prototype as the [SKILL](SKILL.md) describes. Fold the winner into the real code and move the rest onto the throwaway branch, not into main:

- **Sub-shape A**: fold the winner into the existing page. Remove the losing variants and the switcher from main.
- **Sub-shape B**: promote the winning variant to a real route. Remove the throwaway route and the switcher from main.

The full set of variants is the primary source, so it goes to the throwaway branch instead of being deleted. Variant components and a switcher left in main go stale fast and confuse the next reader.

## Anti-patterns

- **Variants that differ only in colour or copy.** That is a tweak. Real variants disagree about structure.
- **Too much shared code between variants.** A shared `<Header>` is fine. A shared `<Layout>` defeats the purpose. Each variant must be free to discard the layout.
- **Variants wired to real mutations.** Read-only variants are fine. Point a variant that must mutate at a stub. The question is "what should this look like", not "does the backend work".
- **The prototype promoted straight to production.** Variant code was written under prototype constraints, with no tests and minimal error handling. Rewrite it properly when you fold it in.
