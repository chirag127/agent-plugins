---
title: "User guide"
description: "Step-by-step install of the ak-code-navigation plugin and its tools, every option and environment variable, and examples for each skill."
---

## 1. Install the plugin

Run these commands in Claude Code:

```text
/plugin marketplace add chirag127/agent-plugins
/plugin install ak-code-navigation@agent-plugins
```

The plugin needs Claude Code 2.1.331 or later.

## 2. Install Node.js

Install Node.js 23.6 or later and keep it on `PATH`. This is required. The monitor and the MCP launcher run `.ts` files with `node`.

## 3. Install the tools you use

Claude Code does not install external CLIs. Install only the tools you need and keep them on `PATH`.

| Tool | Install command | Used by |
| --- | --- | --- |
| `ast-grep` (`sg`) | `npm install -g @ast-grep/cli` | `search-code-by-syntax` |
| `codegraph` | `npm install -g @colbymchenry/codegraph` | `map-code-dependencies` |
| `serena` (optional) | `uv tool install -p 3.13 serena-agent` | `navigate-code-symbols` |
| `mcp-debugger` | `npm install -g @debugmcp/mcp-debugger` | `mcp-debugger` server |

## 4. Install the official LSP plugins (optional)

For the built-in `LSP` tool, install the official LSP plugins for your languages. Each one needs its language server binary on `PATH`.

```text
/plugin install typescript-lsp@claude-plugins-official
/plugin install pyright-lsp@claude-plugins-official
/plugin install gopls-lsp@claude-plugins-official
/plugin install rust-analyzer-lsp@claude-plugins-official
```

## 5. Set up Serena (optional)

Serena is not registered by this plugin. Install and register it yourself:

```bash
uv tool install -p 3.13 serena-agent
serena init
serena --version
serena tools list
```

Then register it with Claude Code. Use the built-in helper:

```bash
serena setup claude-code
```

Or add it by hand:

```bash
claude mcp add serena -- \
  serena start-mcp-server \
  --context claude-code \
  --project-from-cwd \
  --open-web-dashboard false
```

What the Serena flags do:

- `--context claude-code`: turns off duplicate file and shell tools.
- `--project-from-cwd`: activates the nearest folder with `.serena/project.yml` or `.git`.
- `--open-web-dashboard false`: stops a browser tab from opening on every session start.
- `--enable-web-dashboard false`: turns off the dashboard server completely.
- `--log-level WARNING`: keeps stderr logs quiet.

## Options and settings

### Plugin option: `debugger_cli`

| Field | Value |
| --- | --- |
| Type | string |
| Title | mcp-debugger CLI path |
| Default | empty |

Set it to the path of `@debugmcp/mcp-debugger`'s `dist/cli.mjs` or its executable. Claude Code passes it to the launcher as `AK_MCP_DEBUGGER_CLI`. If the path does not exist, the launcher stops with `debugger_cli path not found: <path>`. Leave it empty to search the global npm folder and then `PATH`.

### Environment variables

All are optional. See `.env.example` in the repo.

| Variable | Effect |
| --- | --- |
| `AK_MCP_DEBUGGER_CLI` | Explicit path to the mcp-debugger `dist/cli.mjs` or binary. `.mcp.json` fills it from `debugger_cli`. |
| `AK_CODE_NAVIGATION_WATCH` | Set to `0` to turn off the comment watcher. Any other value leaves it on. |
| `AK_CODE_NAVIGATION_WATCH_IGNORE` | Extra folder names for the watcher to ignore, comma-separated, for example `dir1,dir2`. |
| `AK_PRIVACY_PATTERNS_FILE` | Path to an untracked file of extra regex patterns, one per line, checked during `npm test`. |
| `AK_PRIVATE_PATTERNS` | Newline-separated regex patterns checked during `npm test`. |

## Use the comment monitor

The monitor starts by itself in interactive sessions. Add a comment in any source file and save it:

```ts
// AI! validate empty input before parsing
```

```python
# AI? why is this retry loop capped at 3?
```

- `AI!` sends a task notification. Claude is told to confirm with you before acting on markers you did not write, and then to remove the `AI!` marker.
- `AI?` sends a question notification. Claude is told to answer in chat and leave the file unchanged.

The marker must start or end the comment text. These openers count anywhere on a line: `//`, `#`, `--`, `/*` and `<!--`. These count only at the start of a line: `;`, `%` and `*`. Openers inside a quoted string are ignored.

## Use `search-code-by-syntax`

Check the CLI first: `ast-grep --version`.

```bash
# Structural search
ast-grep run -p 'console.log($$$ARGS)' -l ts src/

# Preview a rewrite (prints a diff, does not edit files)
ast-grep run -p 'oldFn($A, $B)' -r 'newFn($B, $A)' -l ts src/

# Apply a verified rewrite in place
ast-grep run -p 'oldFn($A, $B)' -r 'newFn($B, $A)' -l ts -U src/

# Outline symbols, imports and exports
ast-grep outline -l ts src/
```

- Use `ast-grep run` for one-off searches and rewrites.
- Use `ast-grep scan` for multi-condition rules (`inside`, `has`, `not`, `constraints`) with `--inline-rules` or a YAML rule file.
- Use `ast-grep test` to run YAML rule unit tests declared in `sgconfig.yml`.

Metavariables:

| Syntax | Matches |
| --- | --- |
| `$NAME` | One named node. Repeated `$NAME` must match identical text. |
| `$$$ARGS` | Zero or more nodes. |
| `$_` | One wildcard node, not captured. |
| `$$$` | Zero or more wildcard nodes, not captured. |

Safety rules from the skill:

- Always check the dry-run output before passing `-U` (`--update-all`).
- Quote patterns with single quotes, in POSIX shells and in PowerShell.
- Limit paths to the narrowest source folder, not the repo root or `node_modules`.
- Run the project's typecheck and tests after any rewrite.

## Use `map-code-dependencies`

```bash
codegraph status
codegraph init --yes --local-only
codegraph sync
```

| Goal | Command |
| --- | --- |
| Map layout and symbol counts | `codegraph files --format tree --max-depth 3` |
| Explore an area | `codegraph explore "<topic or symbol>" --max-files 6` |
| Inspect one symbol or file | `codegraph node <symbol>` or `codegraph node -f <file> --symbols-only` |
| Find every caller | `codegraph callers <symbol> -f <file-suffix>` |
| Trace change impact | `codegraph impact <symbol> -d 3` |
| Detect circular imports | `codegraph cycles` (exits 1 if any exist) |
| Build task context | `codegraph context "<task>" --no-code` |

Find tests affected by changed files:

```bash
git diff --name-only | codegraph affected --stdin -q
```

Before indexing a repo with `.env*` files, keys or caches, add a `codegraph.json` exclude list at the repo root. To turn off anonymous telemetry, run `codegraph telemetry off`.

## Use `navigate-code-symbols`

1. Check that Serena tools such as `find_symbol` or `get_symbols_overview` are connected.
2. If Serena was not started with `--project-from-cwd`, call `activate_project`.
3. Use `get_symbols_overview` and `find_symbol` with `include_body: false` to browse.
4. Use `find_referencing_symbols` and `find_implementations` before an edit.
5. Edit with `replace_symbol_body`, `insert_before_symbol`, `insert_after_symbol` or `rename_symbol`.
6. Check errors with `get_diagnostics_for_file`.

## Use the debugger

Install `@debugmcp/mcp-debugger`. The `mcp-debugger` server then starts on demand. Its tools are deferred, so only their names are listed until Claude loads them.

## Keyboard shortcuts

The plugin defines no keyboard shortcuts.
