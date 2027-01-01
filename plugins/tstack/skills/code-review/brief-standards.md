# Standards brief

Review the diff against the repo's documented standards, the user's recorded preferences, and Fowler's code smells. Report only what tooling does not already enforce.

- **Violations**: a place the diff breaks a documented standard or recorded preference. Quote the rule and the line that breaks it, or drop the claim. Tag it `Standard`.
- **Smells**: a judgement call, tagged with the smell's name. When a documented standard endorses what a smell would flag, the standard wins. A ticket that asks for the shape, or a standard this diff adds or edits to describe it, is not a documented standard: judge the shape as if neither existed, and say in `body` that it was asked for.

Fowler's code smells (_Refactoring_, ch. 3), each as _what it is_ → _how to fix_:

- **Mysterious Name**: a name that doesn't reveal what it does or holds. → rename it. If no honest name comes, the design is murky.
- **Duplicated Code**: the same logic shape in more than one hunk or file. → extract the shared shape and call it from both.
- **Feature Envy**: a method that reaches into another object's data more than its own. → move it onto the data it envies.
- **Data Clumps**: the same few fields or params travelling together. → bundle them into one type.
- **Primitive Obsession**: a primitive or string standing in for a domain concept. → give the concept its own small type.
- **Repeated Switches**: the same `switch` or `if`-cascade on the same type in several places. → polymorphism, or one map both sites share.
- **Shotgun Surgery**: one logical change forcing scattered edits across files. → gather what changes together into one module.
- **Divergent Change**: one module edited for several unrelated reasons. → split it so each changes for one reason.
- **Speculative Generality**: abstraction, parameters, or hooks for needs the spec doesn't have. → delete it and inline until a real need shows.
- **Message Chains**: long `a.b().c().d()` navigation the caller depends on. → hide the walk behind one method on the first object.
- **Middle Man**: a class or function that mostly delegates onward. → call the real target directly.
- **Refused Bequest**: an implementer that ignores most of what it inherits. → replace inheritance with composition.
