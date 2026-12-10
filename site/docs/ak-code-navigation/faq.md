---
title: "Frequently asked questions"
description: "Common questions about the ak-code-navigation plugin, answered from its code and docs."
---

## Does the plugin install ast-grep, codegraph, Serena or mcp-debugger for me?

No. Claude Code does not install external CLIs. Install only the tools you use and keep them on `PATH`. The install commands are on the usage page.

## Does it ship language servers?

No. Version 0.2.1 removed `.lsp.json`. The official `typescript-lsp`, `pyright-lsp`, `gopls-lsp` and `rust-analyzer-lsp` plugins provide those servers. Install them for the built-in `LSP` tool.

## Why do I need Node.js 23.6 or later?

The monitor and the MCP launcher are TypeScript files. Claude Code runs them with `node` directly, with no build step. Node 23.6 and later can run `.ts` files natively.

## How does the plugin find the mcp-debugger CLI?

It checks three places in order. First the `debugger_cli` plugin option. Then the global npm folders, from `npm_config_prefix`, `APPDATA` on Windows, or next to the Node binary. Then each folder on `PATH`. On Windows it looks for `mcp-debugger.exe` and `mcp-debugger.cmd`. If none is found, it prints `mcp-debugger not found. Install it with: npm install -g @debugmcp/mcp-debugger`.

## Why are the debugger tools not loaded at startup?

The `.mcp.json` entry does not set `alwaysLoad`. The tools load as names only, so they do not fill the context until Claude needs them.

## What is the difference between AI! and AI? comments?

`AI!` is a task. Claude is told to confirm with you before acting on markers you did not write, then remove the marker. `AI?` is a question. Claude is told to answer in chat and leave the file unchanged.

## Will the same marker notify me twice?

Not while the monitor runs. It remembers each marker per file by its kind and text. A marker is sent again only if its text or kind changes, or if the file is deleted and comes back. The memory is lost when the monitor stops.

## Which files does the monitor skip?

It skips these folders: `.git`, `.hg`, `.svn`, `node_modules`, `dist`, `build`, `out`, `target`, `coverage`, `vendor`, `.next`, `.nuxt`, `.cache`, `.venv`, `venv`, `__pycache__`, `.mypy_cache`, `.pytest_cache`, `.ruff_cache`, `.codegraph`, `.serena`, `.idea` and `.vscode`. It also skips `.lock`, `.map`, `.min.js`, `.min.css` and `.log` files, `package-lock.json`, binary files and files over 512 KB. You can add more folder names with `AK_CODE_NAVIGATION_WATCH_IGNORE`.

## Is the monitor safe in an untrusted repo?

Any changed file under the watched folder can send a marker notification. That includes `git pull`, package installs outside ignored folders and downloads. The monitor asks Claude to confirm with you before acting on markers you did not write. In untrusted repos, set `AK_CODE_NAVIGATION_WATCH=0` or add folders to `AK_CODE_NAVIGATION_WATCH_IGNORE`.

## Does the plugin collect data or call the network?

The plugin's own scripts collect no personal data and no telemetry. They make no network requests and write nothing to disk. The monitor keeps seen markers in memory only. The third-party tools may keep their own data, for example `.codegraph/` or `.serena/` folders. CodeGraph has anonymous telemetry, which you can turn off with `codegraph telemetry off`.

## When should I use Serena instead of the built-in LSP tool?

Use the built-in `LSP` tool for quick definition, reference and hover lookups in TypeScript, Python, Go or Rust. Use Serena to replace or rename a symbol across a large repo, or for languages with no installed LSP plugin, such as Java, C#, C++, Ruby or PHP.

## When should I use ast-grep instead of Grep?

Use `Grep` for plain string or regex lookups. Use `ast-grep` when text search breaks on formatting, multiline calls, comments or nested blocks, or when you rewrite many call sites.

## Can I trust CodeGraph to prove a symbol is unused?

No. Static call graphs can miss dynamic `eval`, reflection, dependency-injection containers and string-based routing. Confirm with `LSP` references and `Grep`.

## What were the old names?

Before 0.2.0 the plugin was `ak-code-intel` in the repo `code-intel-agent-plugin`. The skills were `ast-grep`, `codegraph` and `serena`. They are now `search-code-by-syntax`, `map-code-dependencies` and `navigate-code-symbols`.
