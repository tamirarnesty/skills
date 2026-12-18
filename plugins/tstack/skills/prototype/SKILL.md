---
name: prototype
description: Build a throwaway prototype to answer a design question. Use when the user wants to sanity-check whether a state model or logic feels right, or explore what a UI should look like.
metadata:
  upstream: "mattpocock/skills@a496f55 skills/engineering/prototype"
---

# Prototype

A prototype is **throwaway code that answers a question**. The question decides the shape.

## Pick a branch

Identify the question from the user's prompt and the surrounding code. Ask the user if they are around.

- **"Does this logic or state model feel right?"** Read [LOGIC.md](LOGIC.md). Build one shareable HTML file with free-play buttons and tabbed guided walkthroughs. It pushes the state machine through cases that are hard to reason about on paper, and a non-developer can drive it.
- **"What should this look like?"** Read [UI.md](UI.md). Build several radically different UI variations on one route. A URL search param and a floating bottom bar switch between them.

The two branches produce different artifacts, so the wrong branch wastes the whole prototype. If the question is ambiguous and the user is not reachable, pick the branch that matches the surrounding code. A backend module means logic. A page or component means UI. State the assumption at the top of the prototype.

## Rules that apply to both

1. **Throwaway from day one, and clearly marked as such.** Put the prototype code next to the module or page it prototypes, so the context is obvious. Name it so a casual reader sees it is a prototype. For throwaway UI routes, follow the project's existing routing convention and its existing top-level structure.
2. **Trivial to run.** A UI prototype starts from one command in the project's task runner, such as `pnpm <name>`, `python <path>`, or `bun <path>`. A logic demo is one HTML file the user double-clicks.
3. **In-memory state by default.** Persistence is what the prototype _checks_, so the prototype does not depend on it. If the question involves a database, use a scratch DB or a local file with a clear "PROTOTYPE, wipe me" name.
4. **Skip the polish.** Write no tests and no abstractions. Handle errors only as far as the prototype needs to run. The goal is to learn something fast.
5. **Surface the state.** After every action (logic) or on every variant switch (UI), print or render the full relevant state so the user sees what changed.
6. **Capture it when done.** Fold any validated decision into the real code. Then capture the prototype itself as a **primary source**. Commit it to a throwaway branch, outside main, and leave a context pointer to that branch on the implementation issue. Record the answer, meaning the verdict and the question it settled, in the issue or a commit. The main branch keeps only the validated decision.
