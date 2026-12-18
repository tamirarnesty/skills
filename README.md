# skills

The `tstack` plugin.

## Claude Code

```
claude plugin marketplace add tamirarnesty/skills
claude plugin install tstack@tstack --scope user
```

Skills are invoked as `/tstack:<name>`.

## Cursor

Customize > Plugins > From GitHub Repository > `tamirarnesty/skills`.

For local development, symlink `plugins/tstack` into `~/.cursor/plugins/local/tstack` and reload the window.

## Antigravity

Clone this repository, then install the Antigravity plugin directory:

```sh
git clone https://github.com/tamirarnesty/skills.git
agy plugin install ./skills/plugins/tstack
```

Run the install command from the directory containing the clone, replacing `./skills` with the clone's actual path. Validate the plugin with `agy plugin validate ./skills/plugins/tstack`.

## Other Agent Skills harnesses

Symlink each folder in `plugins/tstack/skills/` into `~/.agents/skills/`.
