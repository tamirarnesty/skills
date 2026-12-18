# Spec brief

Read the diff and commit log from the `diff.patch` and `log.txt` paths in your prompt, never from a fresh `git diff` or `git log`. Read any full file at head with `git show <head>:<path>`.

Review the diff against the spec. Report:

- **Missing**: requirements the spec asks for that are absent or partial.
- **Wrong**: requirements that look implemented, where the implementation looks wrong.
- **Untrue**: claims in the PR description that the diff or the repo contradicts. Check what it says changed, why, and what was tested.
- **Unasked**: behaviour the spec didn't ask for. When the PR description or the user marks a change as intended, review its quality instead.

Quote the spec line for each finding. Give `file:line` for the code. Keep the report under 400 words. The report is done when you have checked every requirement in the spec against the diff.
