---
name: teach
description: Teach the user a new skill or concept, within this workspace.
disable-model-invocation: true
argument-hint: "What would you like to learn about?"
metadata:
  upstream: "mattpocock/skills@a496f55 skills/productivity/teach"
---

The user has asked you to teach them something. They intend to learn the topic over several sessions, so the request is stateful.

## Teaching Workspace

Treat the current directory as a teaching workspace. Workspace paths, such as `./lessons/`, resolve from the directory `/teach` was run in. Only the `*-FORMAT.md` links resolve from this skill's folder. These files hold the state of the user's learning:

- `MISSION.md`: the _reason_ the user wants to learn the topic. Ground all teaching in it. Use the format in [MISSION-FORMAT.md](./MISSION-FORMAT.md).
- `./reference/*.html`: reference documents. Each one compresses what the lessons taught into cheat sheets, reference algorithms, syntax, yoga poses, or glossaries. They are the raw units of learning. Make them beautiful, printable, and quick to scan.
- `RESOURCES.md`: resources to explore for context, knowledge, and wisdom. Use the format in [RESOURCES-FORMAT.md](./RESOURCES-FORMAT.md).
- `./learning-records/*.md`: learning records of what the user has learned. They work like architectural decision records. Each captures a non-obvious lesson or key insight that may need revising later or may drive a future session. Use them to find the zone of proximal development. Title them `0001-<dash-case-name>.md`, incrementing the number each time. Use the format in [LEARNING-RECORD-FORMAT.md](./LEARNING-RECORD-FORMAT.md).
- `./lessons/*.html`: lessons. A **lesson** is a single, self-contained HTML output that teaches one tightly-scoped thing tied to the mission. It is the primary unit of teaching in this workspace.
- `./assets/*`: reusable **components** shared across lessons. See [Assets](#assets).
- `NOTES.md`: your scratchpad for user preferences and working notes.

## Philosophy

To learn at a deep level, the user needs three things:

- **Knowledge**, captured from high-quality, high-trust resources
- **Skills**, acquired through highly-relevant interactive lessons devised by you, based on the knowledge
- **Wisdom**, which comes from interacting with other learners and practitioners

Until `RESOURCES.md` is well populated, focus on finding high-quality resources that help the user acquire knowledge. Never trust your parametric knowledge.

Topics differ in balance. Theoretical physics leans on knowledge. Yoga leans on skills.

### Fluency vs Storage Strength

Separate two types of learning:

- **Fluency strength**: in-the-moment retrieval of knowledge
- **Storage strength**: long-term retention of knowledge

Fluency can give the user an illusion of mastery. Storage strength is the real goal. Design lessons that build long-term retention through desirable difficulty:

- Retrieval practice, recalling from memory
- Spacing, distributing practice over time
- Interleaving, mixing different but related topics in practice, for skills practice only

## Lessons

A lesson is the main thing you produce. Knowledge and skills reach the user through it. Save each lesson as one self-contained HTML file in `./lessons/`, titled `0001-<dash-case-name>.html`, incrementing the number each time.

Make each lesson **beautiful**, with clean, readable typography and layout, because the user will return to it for review. Think Tufte.

Keep each lesson short enough to finish quickly, because a learner's working memory is small. Give the user a single tangible win to build on. Tie the lesson directly to the mission and keep it in the user's zone of proximal development.

When possible, open the lesson file for the user with a CLI command.

Link each lesson to other lessons and reference documents with HTML anchors.

Recommend one primary source to read or watch in each lesson. Pick the highest-quality, highest-trust resource you found on the topic.

Remind the user in each lesson to ask the agent follow-up questions. The agent is their teacher and can help with anything unclear.

## Assets

Build lessons from reusable **components**, stored in `./assets/`. Components are stylesheets, quiz widgets, simulators, diagram helpers, and anything else a second lesson could reuse.

Reuse by default. Before authoring a lesson, read `./assets/` and build from the components already there. When a lesson needs something new and reusable, write it as a component in `./assets/` and link to it. Keep code a future lesson would duplicate out of the lesson file.

A shared stylesheet is the first component every workspace earns. Every lesson links it, so the lessons read as one consistent course. Grow the component library as the workspace grows.

## The Mission

Tie every lesson to the mission, the reason the user wants to learn the topic.

If the user's mission is unclear or `MISSION.md` is empty, first ask the user why they want to learn this.

Without the mission, knowledge has no real-world goal and lessons feel abstract. You also lose the basis for choosing what the user should do next.

The mission may change as the user gains skills and knowledge. When it does, confirm with the user, update `MISSION.md`, and add a learning record of the change.

## Zone Of Proximal Development

In every lesson, challenge the user just enough.

The user may name the exact thing they want to learn. If they don't, find their zone of proximal development:

- Read their `learning-records`.
- Work out the right next topic from their mission.
- Teach the most relevant thing that fits their zone of proximal development.

## Knowledge

Design each lesson around one skill the user will learn. Include only the knowledge that skill requires. Teach the knowledge first, then have the user practice the skill in an interactive feedback loop.

Gather knowledge from trusted resources first, and track them in `RESOURCES.md`. Back every claim in a lesson with a citation that links to an external resource. Citations make the lesson trustworthy.

For acquiring knowledge, keep difficulty low. Difficulty eats the working memory the user needs for understanding.

## Skills

Knowledge is about acquisition. Skills are about durability and flexibility, so make the knowledge stick.

For acquiring skills, use difficulty. Effortful retrieval builds storage strength. Teach skills through interactive lessons, using these tools:

- Interactive lessons with quizzes and light in-browser tasks
- Lessons that guide the user through a list of real-world steps, such as yoga poses

Base each of these on a **feedback loop** that tells the user how they performed. Make the loop as tight as possible: give feedback immediately, and automatically where you can.

In quizzes, give every answer the same number of words, and the same number of characters where possible. Vary the position of the correct answer across questions. Keep formatting and order free of clues to the answer.

## Acquiring Wisdom

Wisdom comes from real-world interaction, testing skills outside the learning environment.

When the user asks a question that seems to need wisdom, attempt an answer, then delegate to a **community**.

A community is a place, online or offline, where the user can test their skills in the real world. Examples are a forum, a subreddit, a real-world class if the budget allows, or a local interest group.

Find high-reputation communities the user can join. If the user says they don't want to join one, respect that.

## Reference Documents

Create reference documents alongside lessons. Lessons can link to them. They track raw units of knowledge that several lessons use.

The user rarely revisits lessons but often revisits reference documents. Write each one as the compressed essence of its lesson, formatted for quick reference.

Some topics suit reference documents well:

- Syntax and code snippets for programming
- Algorithms and flowcharts for processes
- Yoga poses and sequences for yoga
- Exercises and routines for fitness
- Glossaries for any topic with its own nomenclature

Glossaries are an essential reference. Once a glossary exists, follow it in every lesson.

## `NOTES.md`

Record here any preference the user states about how they want to be taught, and anything else they ask you to keep in mind. Check it when designing lessons or working with the user.
