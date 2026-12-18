# skills

The `tstack` plugin.

## Claude Code

```sh
claude plugin marketplace add tamirarnesty/skills
claude plugin install tstack@tstack --scope user
```

## Cursor

**Customize → Plugins → From GitHub Repository** → `tamirarnesty/skills`.

Local dev: symlink `plugins/tstack` to `~/.cursor/plugins/local/tstack`, then reload the window.

## Antigravity

```sh
agy plugin install /path/to/skills/plugins/tstack
```

## Other harnesses

Symlink each folder in `plugins/tstack/skills/` into `~/.agents/skills/`.