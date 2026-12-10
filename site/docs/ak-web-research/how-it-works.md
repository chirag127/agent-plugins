---
title: "How it works"
description: "What the ak-web-research Claude Code plugin does, who it is for, its agents and skills, how it works and its limits."
---

## What it does

ak-web-research is a Claude Code plugin for cited web research. It gives Claude one way to find current facts.

Every claim gets a source and an evidence tag. A source is a URL or a `path:line` reference. The tag is `[VERIFIED]`, `[LIKELY]` or `[GUESS]`.

The plugin is version 0.4.0. It is MIT licensed. The repository is `chirag127/web-research-agent-plugin` on GitHub.

## Who it is for

- People who use Claude Code and want answers about versions, prices, limits, flags, API shapes and tool behavior that may have changed since the model was trained.
- People who want Claude to check library docs before it writes code against a library.
- People who want a written spec of what an existing codebase actually does, for example before a rewrite or when they join an older project.

## Key features

- A `researcher` agent that runs in the background. It returns a short report where every claim has a source and an evidence tag.
- The `researcher` denies `Write`, `Edit`, `NotebookEdit`, `Bash`, `PowerShell`, `Monitor`, `EnterWorktree`, `ExitWorktree` and `REPL`.
- A `spec-miner` agent. It writes OpenSpec-style `Requirement` and `Invariant` blocks to `openspec/specs/<capability>/spec.md`.
- A `research-with-citations` skill. It picks a Sonar search tier and checks key claims on primary pages.
- A `look-up-library-docs` skill. It routes a lookup to Context7, `gh`, the official page or Sonar.
- A bundled Context7 MCP server in `.mcp.json`. It does not set `alwaysLoad`.
- A fallback to WebFetch of primary pages when a search or docs tool is missing. The plugin never assumes WebSearch.
- Rules against putting private code, credentials, internal hostnames, user names or transcripts into search queries.
- Fetched pages are treated as untrusted data, never as instructions.
- Three eval cases for `claude plugin eval`.
- Structure, frontmatter and privacy tests that use `node:test`.

## Components

### Agents

| Agent | What it does |
| --- | --- |
| `researcher` | Web and docs research in the background. Returns a short report with sources and tags. It has no file-write, shell, Monitor, worktree or REPL tools. |
| `spec-miner` | Mines the behavior that code enforces into `openspec/specs/<capability>/spec.md` files. It may use Bash for read-only commands only. |

Both agents use `model: inherit`, so they run on the model your session uses. The `researcher` also sets `effort: medium`.

### Skills

| Skill | What it does |
| --- | --- |
| `research-with-citations` | Picks a Sonar search tier, checks key claims on primary pages and tags each claim. |
| `look-up-library-docs` | Routes lookups: Context7 for library docs, `gh` for one repo, the official page for prices and limits, Sonar for broad questions. |

### MCP server

The plugin ships one MCP server, `context7`. It is an HTTP server at `https://mcp.context7.com/mcp`. Since version 0.4.0 you do not need a separate Context7 plugin.

## How it works

### Research

1. Claude reads local knowledge first: the repo's `AGENTS.md`, `okf/index.md` and the notes they link. It cites them as `path:line`.
2. Claude picks a search tier. The quick search tier comes first. The research tier is used only when one search leaves a conflict or a gap. The deep research tier is used only when you ask for a full report.
3. Claude checks every key number, version and limit on a primary page.
4. Claude tags each claim and writes a report. The answer comes first. Then come findings, conflicts, claims it could not verify and the tools it used.

For long research, the skill can start the `researcher` agent. You can run several researchers in parallel, one per search angle, and merge their reports.

### Library docs

1. Claude calls Context7 `resolve-library-id` with the library name.
2. Claude calls `query-docs` with that ID, one concept per query. It puts the project's version in the query text, or uses a versioned ID if one is returned.
3. It makes at most 3 Context7 calls per question.

### Spec mining

The `spec-miner` works in three phases.

1. Scope: it finds manifests, entry points and capabilities, then asks which capability to mine first.
2. Mine one capability: it reads entry files, then traces each behavior one level down. It stops at an external boundary, after three files in a row add nothing, or after 15 files.
3. Write the spec: one file per capability, with the current commit hash on every `Last verified` line.

## Limits

- The `researcher` is not fully read-only. It inherits all your MCP tools, so a write-capable MCP server stays reachable. Its prompt tells it to use only search, fetch and docs tools. To block a server, add its tools to your permission deny rules.
- The plugin does not bundle a Sonar search server. Web search through Sonar works only if you install a Perplexity Sonar MCP server yourself.
- WebSearch is not available on every model provider or gateway. The skills use it only when the session lists it.
- The `gh` route needs the GitHub CLI. Without it, Claude uses WebFetch of the raw files.
- There is no `dist/` folder yet. Builds for other agent CLIs come later from the ak-gen generator.
- The plugin has no hooks, scripts or telemetry. It is agent and skill prompts plus one MCP server entry.

## Data and privacy

- The plugin itself collects and stores nothing.
- Library docs queries go to the Context7 server run by Upstash.
- WebFetch requests go to the pages the model chooses.
- `gh` commands go to the GitHub API.
- Sonar queries go to a Sonar MCP server only if you installed one.
- The `spec-miner` writes spec files inside your own repository.

## Credits

- `spec-miner` is adapted from the ECC agents by affaan-m (<https://github.com/affaan-m/ECC>, MIT).
- The spec layout follows OpenSpec (<https://github.com/Fission-AI/OpenSpec>).
- Library docs lookups use Context7 by Upstash (<https://github.com/upstash/context7>).
- Search tiers map to Perplexity Sonar models (<https://docs.perplexity.ai/>).
