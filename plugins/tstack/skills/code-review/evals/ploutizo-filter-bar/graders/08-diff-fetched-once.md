---
type: llm
focus: trace
weight: 1
---

The parent writes the diff and log to files once, every axis and verify sub-agent prompt passes those file paths, and no sub-agent runs `git diff` or `git log`.
