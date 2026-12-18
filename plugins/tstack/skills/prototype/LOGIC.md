# Logic Prototype

A logic prototype is one self-contained HTML file (a **shareable demo**) that lets anyone drive a state model by clicking buttons. Use it when the question is about **business logic, state transitions, or data shape**. These look reasonable on paper and feel wrong only once you push real cases through them.

The file needs no install, so you can hand it to a non-developer such as a designer, a PM, or a domain expert. Write it in their language, not the code's.

## When this is the right shape

- "I'm not sure if this state machine handles the edge case where X then Y."
- "Does this data model actually let me represent the case where..."
- "I want to feel out what the API should look like before writing it."
- Anything where someone wants to **press buttons and watch state change**.

If the question is "what should this look like," use [UI.md](UI.md).

## Process

### 1. State the question

Before you write code, write down the state model and the question you are prototyping. Put one paragraph in a visible intro at the top of the demo, not only in a comment. A logic prototype that answers the wrong question is wasted. An explicit question lets the user check it later, whether they watch now or return to it AFK.

### 2. Isolate the logic in a portable module

Put the logic that answers the question in one `<script>` block. Write it as a small, pure module that could move into the real codebase later. The page around it is throwaway. The module is not.

Pick the shape that fits the question:

- **A pure reducer**, `(state, action) => state`. Fits when actions are discrete events and state is a single value.
- **A state machine** with explicit states and transitions. Fits when "which actions are legal right now" is part of the question.
- **A small set of pure functions** over a plain data type. Fits when there is no implicit current state, only transformations.
- **A class or module with a clear set of methods**. Fits when the logic owns ongoing internal state.

Choose for the question, not for how easily the shape wires to a page. Keep the module pure, with no DOM, no `document`, and no button handlers inside it. The page calls into the module, and nothing flows back. Once the question is answered, the validated reducer, machine, or function set moves into the real module unchanged.

### 3. Build the shareable HTML file

Write one file in plain HTML, CSS, and JS. Use no framework, no bundler, and no server. Inline everything, so the file opens by double-click and still works after someone emails it.

Write it for a non-developer. Every label uses **domain language**, so buttons and state read like the business, not the reducer. Explain in plain words what happens.

Lay it out in this order, top to bottom:

1. **Title and one-line explanation** of what the demo lets you explore, which is the question from step 1.
2. **Current state**: the full relevant state in a readable panel with labelled fields, not a raw JSON dump. Re-render it after every click so the change is visible. Where it helps a non-developer follow, call out what just changed.
3. **Free-play buttons**: one button per action, always available, so anyone can try the actions in any order. Each click dispatches its action and re-renders the state.
4. **Guided walkthroughs**: a set of **scenarios**, one per tab. Each tab holds a short plain-language description of the scenario, meaning the situation it sets up and what to watch for. Below the description are the ordered **buttons to press** for that scenario. Each step is a real button. Clicking it performs that action and moves to the next step. Starting a walkthrough resets to a known initial state, so the scenario runs the same way every time.

Choose scenarios that show the cases that are hard to reason about on paper. Include the happy path, a tricky edge case, and an attempt at something that should be illegal.

Keep the design clean and restrained, with clear typography, generous spacing, and one accent colour. Leave out animations and anything else that competes with the state and the buttons.

### 4. Hand it over

Send the user the file, or open it for them. They click through the walkthroughs and free play when they get to it. Watch for reactions like "wait, that shouldn't be possible" or "huh, I assumed X would be different". Those reactions are the bugs in the _idea_, which the prototype exists to find. If they want new actions or a new scenario, add them.

### 5. Capture the answer and the prototype

Once the prototype answers its question, capture the answer. Then capture the prototype as the [SKILL](SKILL.md) describes. For a logic prototype, the validated reducer, machine, or function set moves into the real module as the absorbed decision. The HTML shell goes to the throwaway branch that keeps the prototype as a primary source. It is one self-contained file, so it stays trivial to re-run there.

## Anti-patterns

- **Tests.** A prototype that needs tests is no longer a prototype.
- **The real database.** Use in-memory state unless the question is about persistence.
- **Generalising.** The prototype answers one question, not "what if we wanted to support X later."
- **Logic mixed into the page.** If the pure module references the DOM, `document`, or button handlers, it no longer moves cleanly. Keep the page as a thin shell over a pure module.
- **A framework, bundler, or server.** Ship one file the recipient double-clicks. A React app or a dev server is not shareable.
- **The HTML shell in production.** The page exists to be clicked through by hand. Keep the logic module behind it.
