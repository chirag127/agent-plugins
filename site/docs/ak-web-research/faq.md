---
title: "Frequently asked questions"
description: "Common questions about the ak-web-research plugin, answered from its source."
---

## Do I need to install Context7 separately?

No. Since version 0.4.0 the plugin ships the Context7 MCP server in its own `.mcp.json`. The separate Context7 plugin is no longer needed.

## Do I need a Sonar server?

No, it is optional. Without one, the plugin says the tool is missing and falls back to WebFetch of primary pages, such as official docs, changelogs, release notes and the GitHub repo.

## Why does the plugin never rely on WebSearch?

WebSearch is not available on every model provider or gateway. The skills use it only when the session lists it.

## Is the researcher agent read-only?

Not fully. It denies `Write`, `Edit`, `NotebookEdit`, `Bash`, `PowerShell`, `Monitor`, `EnterWorktree`, `ExitWorktree` and `REPL`. But it inherits all your MCP tools, so a write-capable MCP server stays reachable. Its prompt tells it never to call an MCP tool that writes, posts, creates or deletes anything. To block a server for sure, add its tools to your permission deny rules.

## Why does the researcher have no tools list?

MCP server names differ per user and per plugin. A fixed list would break for anyone whose server has another name. With no list, the agent inherits every search and docs server you have.

## Why does it deny Monitor and the worktree tools?

A background subagent keeps `Monitor`, `EnterWorktree`, `ExitWorktree` and `REPL`. `Monitor` runs shell commands like Bash, and the worktree tools change the repo. So all four are denied.

## What do VERIFIED, LIKELY and GUESS mean?

- `[VERIFIED]`: read on a primary page, in a local file, or in real command output.
- `[LIKELY]`: from a secondary source, a summary, or one non-primary source. A search-tool summary stays `[LIKELY]` until the cited page is read.
- `[GUESS]`: an inference with no source. These are kept rare.

The rules say never to decide money, security or data on a `[LIKELY]` or `[GUESS]` claim.

## What counts as a primary source?

The plugin ranks sources in five levels. Levels 1 to 3 are primary:

1. The thing itself: the official API, the CLI's `--help` or `--version`, the installed package's files.
2. Official docs, changelogs, release notes and specs.
3. The project's own GitHub repo: README, `docs/`, source and issues by maintainers.

Levels 4 (reputable secondary sources) and 5 (forums, answer sites, AI summaries) are not primary.

## Which model do the agents use?

Both agents use `model: inherit`. They run on your session's model. The plugin uses no raw model IDs.

## What does the spec-miner write, and where?

It writes one file per capability at `openspec/specs/<capability>/spec.md` in your repository. It uses only two block types, `### Requirement:` and `### Invariant:`. It never edits code, tests or config, and it does not mine every module at once.

## Will my private code end up in search queries?

The prompts tell the model never to put private code, credentials, internal hostnames, user names, employer names or transcripts into a query. The plugin has no code of its own that collects data. It has no hooks, scripts or telemetry.

## Does the plugin work with agent CLIs other than Claude Code?

There is no `dist/` folder yet. The ak-gen generator will write builds for other agent CLIs later.

## Why was the plugin renamed?

In 0.2.0 the plugin moved from `ak-research` to `ak-web-research`, so the name says its goal. The skills `research` and `docs-lookup` became `research-with-citations` and `look-up-library-docs`. Users of 0.1.0 reinstall under the new name.
