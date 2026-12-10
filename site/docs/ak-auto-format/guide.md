---
title: "User guide"
description: "Step-by-step install, every option and its effect, how formatters are chosen, and examples for ak-auto-format."
---

## Requirements

- Claude Code 2.1.331 or newer.
- Node 23.6 or newer on `PATH`. Node runs the `.ts` hook file directly. There is no build step.
- git on `PATH`. The hook uses `git ls-files` and `git check-ignore`.
- The formatters you use. They are not bundled. The hook knows biome, prettier, dprint, ruff, black, gofumpt or gofmt, rustfmt, shfmt, shellcheck, markdownlint-cli2 and taplo.

## Install

1. In Claude Code, add the marketplace:

   ```text
   /plugin marketplace add chirag127/agent-plugins
   ```

2. Install the plugin:

   ```text
   /plugin install ak-auto-format@agent-plugins
   ```

3. Install the formatters for the languages you work in.
4. Optional: open `/config` and set `skip_dirs`, `roots` and `apply_defaults`.

## Use

There is nothing to run by hand. After Claude uses `Edit`, `Write` or `MultiEdit` on a file, the hook formats that file in the background.

The plugin has no keyboard shortcuts and no slash commands.

## Options

Set these in `/config` after you enable the plugin. Claude Code passes them to the hook as `CLAUDE_PLUGIN_OPTION_<KEY>` environment variables.

| Option | Default | Effect |
| --- | --- | --- |
| `skip_dirs` | `fork,external` | Comma list of folder names whose files are never formatted. The match ignores case. Empty turns the check off. |
| `roots` | empty | A list of root folders that limits where `skip_dirs` match. Separate paths with the OS path separator (`;` on Windows, `:` elsewhere). Empty means a skip dir matches anywhere in the path. |
| `apply_defaults` | `true` | Use the built-in style for new untracked files in repos with no formatter config. `false`, `0`, `no` or `off` turns it off. |

### How `roots` changes `skip_dirs`

- With no roots, any folder in the file's path that matches a skip dir name skips the file.
- With roots, only folders below one of the roots count. A file outside every root is not skipped by this check.
- Paths are compared by their real path, so a symlink into a fork folder is still skipped.

`node_modules` and `.git` are always skipped, whatever these options say.

## Where the hook looks for config

The hook searches from the file's folder upward:

- Inside a git repo: up to the git root.
- Outside a git repo: up to your home folder or the Claude Code project folder, whichever the file is under.
- Outside all of those: only the file's own folder.

## How the formatter is chosen

### TS, JS, JSON and CSS

The first match wins:

1. biome, if `biome.json` or `biome.jsonc` is found. The hook first asks biome, in a dry run, whether the file is included by the config. An excluded file is not formatted.
2. prettier, if a prettier config file is found, or a `package.json` has a `prettier` key or a `prettier` dependency.
3. dprint, if `dprint.json`, `.dprint.json`, `dprint.jsonc` or `.dprint.jsonc` is found.
4. Otherwise the built-in biome default style.

Only prettier has a range mode. So in a biome or dprint repo, tracked files are not formatted.

### Python

1. ruff, if `ruff.toml` or `.ruff.toml` is found, or a `pyproject.toml` has `[tool.ruff.format]`.
2. black, if there is no ruff format config and a `pyproject.toml` has `[tool.black]`.
3. Otherwise ruff. It counts as the repo's tool when `pyproject.toml` has a `[tool.ruff]` section. Without one it counts as the default style.

Both run with `--force-exclude`, so the repo's exclude settings apply.

### Go

gofumpt, else gofmt. Go has no repo config, so it always counts as the default style. That means it formats only new untracked files, and only while `apply_defaults` is on.

### Rust

rustfmt, with `rustfmt.toml` or `.rustfmt.toml` if found. The edition comes from the nearest `Cargo.toml` `[package]`. `edition.workspace = true` reads `[workspace.package]`. The fallback edition is 2021. Only the one file is formatted. Child modules in other files are not read or written.

### Shell

shfmt. If an `.editorconfig` sets shell keys such as `indent_style` or `indent_size`, shfmt uses it. Otherwise the hook passes `-i 2`. ShellCheck then runs with `-f gcc`. Its output is a note only. It never changes the file.

### Markdown

markdownlint-cli2 with `--fix`, run on a private temp copy. A markdownlint config is used if found.

### TOML

taplo, with `taplo.toml` or `.taplo.toml` if found. The hook applies that config's top-level `include` and `exclude` patterns itself.

## Where the hook finds the tools

The hook looks in this order and takes the first match:

1. Repo-local folders: `node_modules/.bin` for Node tools, and `.venv/Scripts` (Windows) or `.venv/bin` for Python tools.
2. Every folder on `PATH`.
3. `$GOPATH/bin`, `~/go/bin`, `~/.cargo/bin` and `~/.local/bin`.
4. On Windows, the WinGet `Links` folder and the WinGet ShellCheck package folder.

On Windows, a native `.exe` is picked before a `.cmd` shim. For a `biome.cmd` npm shim, the hook runs the native `biome.exe` instead. For other npm shims, it runs the script with Node, so no `cmd.exe` is involved.

## The built-in default style

For new JS-family files in a repo with no config, biome runs with:

- `--indent-style=space`
- `--indent-width=2`
- `--line-width=120`
- `--javascript-formatter-quote-style=single`
- `--arrow-parentheses=as-needed`
- A line ending that matches the file: `crlf` if the file has CRLF line endings, else `lf`.

The default style never touches tracked files or gitignored files.

## Examples

### Claude edits a tracked Python file

The repo has `[tool.ruff.format]` in `pyproject.toml`. Claude changes lines 40 to 44 with `Edit`. The hook runs `ruff format --range=40-45` on those lines only. If ruff changes any line outside 40 to 44, the result is dropped.

### Claude creates a new TypeScript file

The repo has no biome, prettier or dprint config, and the file is not gitignored. The hook formats the whole file with the built-in biome style.

### Claude rewrites a tracked file with Write

The hook does not format it. `Write` replaces the whole file, so there is no edited range.

### Claude edits a file under `vendor/fork/lib`

The path has a `fork` folder, so the hook skips it before any config lookup or tool start.

### Limit skip dirs to one tree

Set `roots` to your workspace's `repos` folder. Then a `fork` folder only counts below that folder. A project elsewhere that happens to have a `fork` folder is still formatted.

## Develop

From the plugin repo root:

```text
npm install
npm run typecheck
npm run lint
npm test
claude plugin validate .
```

Evals live in `evals/`. Run them from the plugin root:

```text
claude plugin eval . --allow-tools Write Edit
```

The `formats-new-file` eval needs `biome` on `PATH`.
