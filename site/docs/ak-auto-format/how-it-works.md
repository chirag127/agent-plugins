---
title: "How it works"
description: "What the ak-auto-format Claude Code plugin does, who it is for, and how it decides what to format."
---

ak-auto-format is a Claude Code plugin with one async hook. After Claude edits a file, the hook formats that one file in the background.

In files you already track in git, it formats only the lines Claude changed. It never blocks a turn, and it does not touch third-party code.

The plugin has no skills, agents, MCP servers or `bin/` folder. It is released under the MIT license.

## Who it is for

- Claude Code users who want edited files to match the repo's own formatter.
- People who do not want formatter noise in their diffs. Tracked files get only the edited lines formatted.
- People who keep forks or vendored code in their tree. Those folders are skipped by default.

## Key features

- Async `PostToolUse` hook on `Edit`, `Write` and `MultiEdit`. It never blocks a turn.
- Range-only formatting for git-tracked files, with `ruff --range`, `black --line-ranges` and `prettier --range-start` / `--range-end`.
- Drops any range result that changes lines outside the edit.
- Formats the whole file for new untracked files that are not gitignored.
- Uses the repo's own formatter config, found from the file's folder up to the git root.
- A built-in default style (biome) for new files in repos with no config. You can turn it off with `apply_defaults`.
- Skips `fork`, `external`, `node_modules` and `.git` paths. `skip_dirs` and `roots` change this.
- Supports TS, JS, JSON, CSS, Python, Go, Rust, shell, Markdown and TOML.
- A per-file lock and a compare-and-swap atomic write-back. Hard links and symlinks are kept.
- No lint autofixes. ShellCheck output is a note only.
- A binary the OS refuses to run is cached for one day, so it is not retried on every edit.
- Its own 15 second time budget per run. Missing formatters are skipped.

## How it works

The hook reads the Claude Code hook payload from stdin and takes the edited file path. Then it decides in this order:

1. Skip the file if a folder in its path is a skip dir (`fork` or `external` by default), or if the path has `node_modules` or `.git`.
2. Find the repo's own formatter config, from the file's folder up to the git root.
3. Tracked file: format only the edited lines, and only with a tool that has a range mode. A result that changes any other line is dropped. A `Write` of a tracked file is not formatted.
4. Untracked file: format the whole file with the repo's tool, unless the file is gitignored.
5. No repo config: the built-in default style applies only to new untracked files that are not gitignored.

The formatter gets the file content through stdin and returns the result on stdout. Markdown is the one exception. markdownlint-cli2 has no stdin fix mode, so the hook fixes a private temp copy.

The write-back is safe:

- A per-file lock stops two runs from racing.
- The file is written only if it is still byte-identical to what was read.
- The write is atomic (a temp file plus a rename in the same folder).
- A symlink stays a link. The hook rewrites the target, not the link.
- A file with hard links is written in place, so the links keep sharing one file.

The hook always exits 0. Its notes go to stderr only.

## Formatters

| Files | Tool |
| --- | --- |
| `.ts .tsx .js .jsx .mjs .cjs .json .jsonc .css` | biome, prettier or dprint |
| `.py .pyi` | ruff format or black |
| `.go` | gofumpt, else gofmt |
| `.rs` | rustfmt |
| `.sh .bash` | shfmt, plus ShellCheck notes |
| `.md` | markdownlint-cli2 |
| `.toml` | taplo |

The formatters are not bundled. Install the ones you use.

## Which languages have a range mode

| Language | Repo config it looks for | Range mode |
| --- | --- | --- |
| TS, JS, JSON, CSS | biome, prettier, dprint | prettier only |
| Python | ruff, black | ruff, black |
| Go | none (gofumpt, gofmt) | none |
| Rust | `rustfmt.toml` | none |
| Shell | `.editorconfig` | none |
| Markdown | markdownlint config | none |
| TOML | `taplo.toml` | none |

A tracked file is formatted only when its tool has a range mode. So a tracked Go, Rust, shell, Markdown or TOML file is not formatted. A tracked JS file in a biome or dprint repo is not formatted either.

## Limits

- Files larger than 1,000,000 bytes are skipped.
- Files that are not valid UTF-8 are skipped.
- A tracked file with more than 12 edited ranges is not formatted.
- Each formatter call has at most 10 seconds. The whole run has a 15 second budget.
- The hook waits up to 5 seconds for another run's lock on the same file, then skips.
- An edit that only removed lines is not formatted.
- If git cannot say whether a file is tracked or ignored, the hook treats it as tracked or ignored. That means it does not format the whole file.
- Lint autofixes never run.
- Needs Claude Code 2.1.331 or newer and Node 23.6 or newer on `PATH`.

## Privacy

- No personal data is collected.
- Nothing is sent over the network. The plugin code makes no HTTP or socket calls.
- File content goes only to local formatter processes and the local git CLI.
- The plugin stores a blocked-binary cache, short-lived lock files and temp files on local disk. See the FAQ for details.
