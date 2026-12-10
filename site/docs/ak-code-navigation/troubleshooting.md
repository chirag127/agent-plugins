---
title: "Troubleshooting guide"
description: "Likely problems with the ak-code-navigation plugin, their fixes, platform notes and how to report a bug."
---

## The mcp-debugger server does not start

The launcher writes its errors to stderr with the prefix `ak-code-navigation:`.

- `mcp-debugger not found. Install it with: npm install -g @debugmcp/mcp-debugger`
  - The CLI is not in the global npm folder or on `PATH`. Install it, or set the `debugger_cli` plugin option to its `dist/cli.mjs`.
- `debugger_cli path not found: <path>`
  - The `debugger_cli` option points to a file that does not exist. Fix the path, or clear the option to use auto-detection.
- `could not start mcp-debugger (<source>): <message>`
  - The CLI was found but could not start. The source says where it was found: `debugger_cli option`, `global npm folder` or `PATH`. Check that the file runs on its own.

## The monitor sends no notifications

- Check that the session is interactive. The monitor does not start in `-p` headless runs.
- Check that `AK_CODE_NAVIGATION_WATCH` is not `0`. The monitor logs `disabled by AK_CODE_NAVIGATION_WATCH=0` in that case.
- Check the working folder. The monitor will not watch a filesystem root or your home folder. It logs `not watching <folder>: it is a filesystem root or the home folder`. Start Claude Code in a project folder.
- Check that the file is not skipped. Ignored folders, lock, map, log and minified files, binary files and files over 512 KB are not scanned. Folders listed in `AK_CODE_NAVIGATION_WATCH_IGNORE` are skipped too.
- Check the marker position. `AI!` or `AI?` must start or end the comment text, for example `// AI! fix this` or `// fix this AI!`.
- Check the comment opener. `//`, `#`, `--`, `/*` and `<!--` work anywhere on a line. `;`, `%` and `*` work only at the start of a line. A marker inside a quoted string is ignored.
- Check that the marker is new. A marker with the same kind and text in the same file is sent only once while the monitor runs.

## Too many or unwanted marker notifications

Changes from `git pull`, package installs or downloads can send markers. Set `AK_CODE_NAVIGATION_WATCH=0` in untrusted repos, or add folders to `AK_CODE_NAVIGATION_WATCH_IGNORE` as a comma-separated list.

## ast-grep finds no matches

1. Run `ast-grep run --debug-query=ast -p '<pattern>' -l <lang>`. Check that the pattern parses as the expected node kind, not an `ERROR` node.
2. Wrap fragments that need context, such as `{ key: $V }`, and pass `--selector pair`.
3. Try `--strictness relaxed` if comments sit inside the target code.
4. Remember that a metavariable must cover a whole node. `get$NAME()` does not work. Use a YAML `regex` constraint instead.
5. Pass `-l <lang>` when searching mixed trees or reading from stdin.

## CodeGraph results look stale or wrong

- Run `codegraph sync` after edits, before you trust `affected` or `callers`.
- Run `codegraph status --strict`. It exits 1 if the index is stale or incomplete.
- If an earlier crash left a stale lock, run `codegraph unlock`.
- Use `-f <file-suffix>` when a symbol name exists in more than one module.
- Static graphs can miss dynamic dispatch and reflection. Check critical call sites in the source.

## Serena problems

- Missing Python after a Python upgrade on Windows: `uv tool` shims point to the Python used at install time. Run `uv tool install --reinstall -p 3.13 serena-agent`.
- Missing language server binary: run `serena download-ls-dependencies`, or install the language's LSP binary on `PATH`.
- Slow first query: language servers index on first activation. Give large projects more time, or raise `--tool-timeout`.
- A browser tab opens on every start: start Serena with `--open-web-dashboard false`.
- An untracked `.serena/` folder appears: add `.serena/` to your `.gitignore` or global git excludes so caches and memories stay out of public commits.

## Platform notes

### Windows

- In PowerShell, wrap ast-grep patterns in single quotes (`'foo($A)'`), never double quotes. In Git Bash, also use single quotes so `$A` is not expanded.
- Avoid inline patterns with newlines on the command line. Use a YAML rule file or `--inline-rules`.
- The launcher runs a `.mjs` CLI with the same Node, which avoids `.cmd` shims and shell quoting. It also checks `%APPDATA%\npm\node_modules`.
- Running the full eval suite with shell grants needs Claude Code's OS sandbox. On Windows, run it under WSL2.

### Linux

- The launcher also checks `<prefix>/lib/node_modules` and `/usr/local/lib/node_modules`.
- Running the full eval suite with shell grants needs `bubblewrap` and `socat`.

## Developer checks

Run these from the repo root to check a local copy:

```text
npm install
npm run typecheck
npm run lint
npm test
claude plugin validate .
```

The `ast-grep-rewrite` eval case needs write and shell grants:

```text
claude plugin eval . --allow-tools Write Edit "Bash(ast-grep *)"
```

Without these grants that case cannot create `calls.ts` and scores 0. Use `--case <glob>` to run only the read-only cases.

## Report a bug

Open an issue at <https://github.com/chirag127/code-navigation-agent-plugin/issues>. Include:

- Your Claude Code, Node.js and plugin versions.
- Your operating system and shell.
- The exact error line, such as the `ak-code-navigation:` or `ai-comments:` stderr message.
- The steps that cause the problem.

Do not paste tokens, keys or private paths into the issue.
