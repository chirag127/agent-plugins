---
title: "How it works"
description: "What the ak-code-navigation Claude Code plugin does, who it is for, its parts, how they work and their limits."
---

`ak-code-navigation` is a code navigation plugin for Claude Code. Its repository is `code-navigation-agent-plugin`. The current version is 0.2.1, under the MIT license.

It bundles three skills, an on-demand step debugger (`mcp-debugger`) and a background comment monitor (`ai-comments`). It ships no language servers. The official LSP plugins provide those.

## Who it is for

- Developers who use Claude Code on large or unfamiliar codebases.
- People who want structural search and safe rewrites, not only regex.
- People who want call graphs, change impact and affected tests before an edit.
- People who want to leave `AI!` and `AI?` notes in code for Claude to pick up.

## Components

| Kind | Name | What it provides |
| --- | --- | --- |
| Skill | `search-code-by-syntax` | Structural search, outline and safe AST rewrites with `ast-grep` (`sg`). |
| Skill | `map-code-dependencies` | Symbol index, callers, impact, affected tests and import cycles with `codegraph`. |
| Skill | `navigate-code-symbols` | Semantic symbol navigation and body-level edits with Serena's LSP MCP server. |
| MCP server | `mcp-debugger` | Step-through debugger through `@debugmcp/mcp-debugger`. |
| Monitor | `ai-comments` | Watches changed files for new `AI!` (task) and `AI?` (question) comments. |

## Key features

- Structural code search that matches syntax trees, not raw characters.
- Rewrite previews before any change is written to disk.
- Callers, callees, change impact, affected tests and circular import checks.
- Symbol-level edits such as `replace_symbol_body` and `rename_symbol` through Serena.
- A step debugger whose tools load as names only. The `.mcp.json` entry has no `alwaysLoad`.
- Cross-platform discovery of the debugger CLI.
- A comment watcher that turns new `AI!` comments into task notifications and `AI?` comments into questions.
- The watcher refuses to watch a filesystem root or the home folder.
- Eval cases and `node:test` structure and behavior tests.

## How it works

### Skills

Each skill is a set of instructions for Claude. It tells Claude when and how to call an external tool that you install yourself.

- `search-code-by-syntax` calls `ast-grep`. It parses code with tree-sitter. The skill says to prefer the built-in `Grep` for plain string or regex lookups.
- `map-code-dependencies` calls the `codegraph` CLI. It builds an index in `.codegraph/` and answers multi-hop graph queries.
- `navigate-code-symbols` uses Serena's MCP tools. Serena is optional and is not registered by this plugin.

### Debugger launcher

The `.mcp.json` file registers a stdio server named `mcp-debugger`. It runs `scripts/mcp-debugger-launch.ts` with `node`. The launcher looks for the `@debugmcp/mcp-debugger` CLI in this order:

1. The `debugger_cli` plugin option, passed in as `AK_MCP_DEBUGGER_CLI`.
2. The global npm folders (from `npm_config_prefix`, `APPDATA` on Windows, or next to the Node binary).
3. `PATH`.

It then starts the CLI in `stdio` mode and passes input and output through. If it runs a `.js`, `.mjs` or `.cjs` file, it runs it with the same Node. This avoids Windows `.cmd` shims and shell quoting.

### Comment monitor

The `ai-comments` monitor runs `scripts/ai-comment-watch.ts`. It watches the session's working folder recursively. When a file changes, it waits about 300 ms for the file to settle and scans it again. It prints one line for each marker it has not seen before in that file. Claude Code turns each line into a notification.

## Limits

- Claude Code does not install the external CLIs. You install `ast-grep`, `codegraph`, `serena` and `mcp-debugger` yourself.
- Node.js 23.6 or later must be on `PATH`. The monitor and launcher run `.ts` files with `node`.
- The plugin needs Claude Code 2.1.331 or later.
- The monitor runs only in interactive sessions. It does not start in `-p` headless runs.
- The monitor skips files over 512 KB, binary files, lock, map, log and minified files, and common build, cache, VCS and dependency folders.
- Marker text in a notification is cut at 300 characters.
- Static call graphs from CodeGraph can miss dynamic dispatch, reflection, dependency-injection containers and string-based routing.
- The plugin's own scripts make no network requests and write nothing to disk. The third-party tools may keep their own data, such as `.codegraph/` or `.serena/` folders.

## Credits

- Comment watcher idea: Aider watch-files.
- Repo-map workflow idea: Aider repomap.
- Wrapped tools: ast-grep, CodeGraph, Serena and mcp-debugger.
- Language servers come from Anthropic's official LSP plugins in `claude-plugins-official`.
