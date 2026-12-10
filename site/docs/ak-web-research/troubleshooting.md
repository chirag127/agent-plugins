---
title: "Troubleshooting guide"
description: "Likely problems with the ak-web-research plugin, how to fix them, platform notes and how to report a bug."
---

## The plugin will not install

- Check your Claude Code version. The plugin needs 2.1.331 or newer.
- Add the marketplace before you install:

```text
/plugin marketplace add chirag127/agent-plugins
/plugin install ak-web-research@agent-plugins
```

## The old skill names do not work

Version 0.2.0 renamed the plugin and its skills.

| Old name | New name |
| --- | --- |
| `ak-research` (plugin) | `ak-web-research` |
| `research` (skill) | `research-with-citations` |
| `docs-lookup` (skill) | `look-up-library-docs` |

If you installed 0.1.0, reinstall under the new name.

## The report says a search tool is missing

The plugin does not bundle a Sonar server. Install a Perplexity Sonar MCP server if you want web search. Without one, Claude falls back to WebFetch of primary pages and says so in the report.

Sonar servers name their tools differently. The skills match them by role (`*search`, `*research`, `*deep_research`). Check your server's own tool list for the real names.

## WebSearch is never used

This is by design. WebSearch is not available on every model provider or gateway. The skills use it only when the session lists it.

## Context7 fails or hits a quota

The skill says which tool failed and what it did not check. It then falls back to WebFetch of the official docs. It does not retry after a quota or sign-in error.

Context7 is an HTTP MCP server at `https://mcp.context7.com/mcp`. It needs network access to that host.

## Context7 returns docs for the wrong version

The skill puts the project's version in the `query` text, or uses a versioned library ID when `resolve-library-id` returns one. Tell Claude the version you use, or make sure it is in `package.json` or a lockfile.

## The gh route does not work

The `gh` route needs the GitHub CLI installed and signed in. Without `gh`, the skill fetches `https://raw.githubusercontent.com/OWNER/REPO/HEAD/README.md` instead.

## The researcher calls a tool I did not expect

The `researcher` inherits all your MCP tools. A write-capable MCP server stays reachable. To block a server, add its tools to your permission deny rules.

## The spec-miner stops and asks for evidence

When there is no source code (a binary, APK, Electron app, extension package or firmware), the `spec-miner` needs a reverse-engineering MCP server. If none is available to it, it stops and asks you or the calling agent to run those tools and pass the evidence.

## The spec-miner asks which capability to mine

This is by design. It does not mine every module at once. Name the capability you want, in kebab-case such as `orders` or `user-auth`.

## Eval cases fail without WebFetch

`allowed_tools` in a case pre-approves only read-only tools. The two research cases need WebFetch. Run:

```text
claude plugin eval . --allow-tools WebFetch
```

## Development problems

### Tests or typecheck fail to start

You need Node 23.6 or newer, because the code is native TypeScript. Run `npm install` first.

### One privacy test is skipped

The private-denylist test skips when there is no `.privacy-denylist.json` in the repo root and `PRIVACY_DENYLIST_FILE` is not set. A healthy plain `npm test` shows 24 passed and 1 skipped. With a denylist, it shows 25 passed and 0 skipped.

### The privacy test fails with "PRIVACY_DENYLIST_FILE not found"

`PRIVACY_DENYLIST_FILE` is set, but the file does not exist. Fix the path. The file must be a JSON array of `{ "label": "...", "pattern": "regex", "flags": "i" }` entries.

### A structure test fails on a description

Skill descriptions must be one line under 200 characters. Agent descriptions must be under 300 characters.

## Platform notes

- The `spec-miner` runs read-only commands that must work in Git Bash or PowerShell on Windows, and in a POSIX shell elsewhere. It puts scratch files in the system temp folder.
- The plugin has no hooks or scripts, so it adds no per-call delay to Claude Code.

## Report a bug

Open an issue at <https://github.com/chirag127/web-research-agent-plugin/issues>.

Include:

- Your Claude Code version.
- The plugin version (see `.claude-plugin/plugin.json`).
- Which agent or skill you used, and the request you gave.
- Which search or docs MCP servers you have installed.
- The "Tools used" part of the report, if there is one.

Do not paste credentials, private code or internal hostnames into the issue.
