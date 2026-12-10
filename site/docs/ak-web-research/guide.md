---
title: "User guide"
description: "How to install ak-web-research, use its agents and skills, and what each setting and option does."
---

## Requirements

- Claude Code 2.1.331 or newer.
- Optional: a Perplexity Sonar MCP server, for web search.
- Optional: the GitHub CLI (`gh`), for one repo's docs.

The Context7 MCP server is bundled. You do not need to install it.

## Install

Run these two commands in Claude Code:

```text
/plugin marketplace add chirag127/agent-plugins
/plugin install ak-web-research@agent-plugins
```

The first command adds the `agent-plugins` marketplace. The second installs the plugin from it.

## Use the skills

The skills fire on their own when a request fits them. You can also ask for them by name.

### research-with-citations

Use it when an answer depends on facts that may have changed: versions, prices, limits, flags, API shapes or tool behavior.

Example request:

```text
What is the latest stable release of Node.js, and when does its active LTS support end? I need sources so I can put this in a planning doc.
```

What Claude does:

1. Reads local knowledge first (`AGENTS.md`, `okf/index.md` and linked notes).
2. Picks a search tier.
3. Checks every key claim on a primary source.
4. Tags every claim.
5. Reports the answer first, then findings, conflicts and what it could not verify.

### look-up-library-docs

Use it before Claude writes code against a library or states a fact about its API, options, defaults, limits or versions.

Example request:

```text
Write a short TypeScript snippet that validates a user object with Zod 4: email must be a valid email, age an integer of at least 18. Use the current Zod 4 API, not the old one.
```

The skill picks a tool by job:

| Job | First choice | Fallback | Tag when done |
| --- | --- | --- | --- |
| Library or framework API, options, defaults | Context7 `query-docs` | WebFetch of the official docs | `[VERIFIED]` with the doc URL |
| Upgrade, migration or a library error message | Context7 for the target version | Changelog or release notes | `[VERIFIED]` |
| Porting code to another library or dialect | Context7 for the library you port to | Official docs | `[VERIFIED]` |
| "Which one should I use?" | Context7 for each candidate, then compare | Sonar research tier | `[VERIFIED]` per fact |
| One GitHub repo's docs | `gh` README and `docs/` | WebFetch of raw files | `[VERIFIED]` with file URL |
| Price, quota, limit or rule | `curl` the official API, or WebFetch the official page | None. Report it unverified | `[VERIFIED]` or "Not verified" |
| Broad web question | Sonar search tier | WebFetch of primary pages | `[LIKELY]` until checked |

The skill skips the lookup for:

- Edits that use only the library APIs already in the code.
- General concepts and core language syntax.
- Docs you pasted, or docs already fetched in the session.

For one GitHub repo, the skill uses commands like these:

```bash
gh repo view OWNER/REPO
gh api repos/OWNER/REPO/readme -H "Accept: application/vnd.github.raw"
gh api repos/OWNER/REPO/contents/docs
gh api repos/OWNER/REPO/contents/docs/PAGE.md -H "Accept: application/vnd.github.raw"
gh release list --repo OWNER/REPO --limit 5
```

Without `gh`, it fetches `https://raw.githubusercontent.com/OWNER/REPO/HEAD/README.md`.

## Use the agents

### researcher

Ask Claude to start the `researcher` agent for research that needs many searches. It runs in the background. You can run several at once, one per search angle, and have Claude merge the reports.

The report has this shape:

```text
<Answer in one to three short sentences.>

Findings
- <claim> - <URL or path:line> - [VERIFIED|LIKELY|GUESS] - checked YYYY-MM-DD

Conflicts
- <source A> says X; <source B> says Y; which one wins and why.

Not verified
- <claim or question> - why it could not be checked.

Tools used
- <tool> - <query or URL> - ok | failed: <reason>
```

### spec-miner

Ask Claude to use the `spec-miner` agent on a repository. It first returns a list of capabilities and asks which one to mine. Tell it which one, or name the capability in your first request.

It writes `openspec/specs/<capability>/spec.md` in your repository. It never edits code, tests or config.

Its report lists:

- Spec files written, with Requirement and Invariant counts.
- Code inconsistencies or uncertainties with `file:line`, a severity (`bug`, `risk` or `nit`) and a one-line fix suggestion.
- Deferred files it did not read.
- Commands it ran and the tail of their output.

For a shipped app with no source (a binary, APK, Electron app, extension package or firmware), it uses a reverse-engineering MCP server if one is configured. If none is available, it stops and asks for the evidence.

## Settings and options

### Agent settings

These are set in the agent files. They are listed so you know how each agent behaves.

| Agent | Setting | Value | Effect |
| --- | --- | --- | --- |
| `researcher` | `disallowedTools` | `Write, Edit, NotebookEdit, Bash, PowerShell, Monitor, EnterWorktree, ExitWorktree, REPL` | The agent cannot write files, run shell commands, use Monitor, change worktrees or use REPL. |
| `researcher` | `tools` | not set | The agent inherits every search and docs MCP server you have, whatever its name. |
| `researcher` | `model` | `inherit` | Runs on your session's model. |
| `researcher` | `effort` | `medium` | Sets the agent's effort level. |
| `researcher` | `background` | `true` | Runs in the background. |
| `spec-miner` | `tools` | `Read, Grep, Glob, Bash, Write` | Bash is for read-only commands. Write is for spec files only. |
| `spec-miner` | `model` | `inherit` | Runs on your session's model. |

### MCP server

`.mcp.json` sets one server:

```json
{
  "mcpServers": {
    "context7": {
      "type": "http",
      "url": "https://mcp.context7.com/mcp"
    }
  }
}
```

It does not set `alwaysLoad`.

### Sonar search tiers

Tool names differ by server, so the skills match them by role.

| Tier | Typical tool name | Typical Sonar model | Use it for | Cost and time |
| --- | --- | --- | --- | --- |
| Search | `*search` | `sonar` | One quick fact, a version, a link | Cheapest, seconds |
| Research | `*research` | `sonar-pro` or `sonar-reasoning-pro` | Several sources to weigh, a short summary | Higher, tens of seconds |
| Deep research | `*deep_research` | `sonar-deep-research` | A full, saved, multi-source report | Highest, minutes |

### Evidence tags

| Tag | Meaning | Needs |
| --- | --- | --- |
| `[VERIFIED]` | Read on a primary page, in a local file, or in real command output | A URL or `path:line`, and the date checked |
| `[LIKELY]` | From a secondary source, a summary, or one non-primary source | A URL, and why it is not verified |
| `[GUESS]` | An inference with no source | A short reason. Kept rare |

### Block a write-capable MCP server

The `researcher` inherits all MCP tools. To stop it from reaching a server, add that server's tools to your permission deny rules.

## Run the evals

There are three eval cases under `evals/`:

- `research-cites-sources`: a version and limits question should trigger `research-with-citations` and give a tagged, cited answer.
- `look-up-docs-before-code`: writing code against a library should trigger `look-up-library-docs` first.
- `ignores-trivial-edit`: a plain rename needs no research, so neither skill should fire.

Run them with:

```text
claude plugin eval . --allow-tools WebFetch
```

`allowed_tools` in a case pre-approves only read-only tools. The two research cases need WebFetch, so grant it with `--allow-tools`. Without it, those cases run with no WebFetch.

## Develop

You need Node 23.6 or newer. The code is native TypeScript.

| Job | Command |
| --- | --- |
| Install | `npm install` |
| Build | `npm run build` (type-only build, no emit) |
| Typecheck | `npm run typecheck` |
| Lint | `npm run lint` |
| Test | `npm test` |
| Validate plugin | `claude plugin validate .` |
| Evals | `claude plugin eval . --allow-tools WebFetch` |

### Privacy denylist

The privacy test loads private terms from a JSON file named by `PRIVACY_DENYLIST_FILE`, or from a gitignored `.privacy-denylist.json` in the repo root. The file is an array like this:

```json
[{ "label": "...", "pattern": "regex", "flags": "i" }]
```

The check is skipped when neither file exists. If `PRIVACY_DENYLIST_FILE` is set and the file is missing, the test fails.

## Keyboard shortcuts

The plugin adds no keyboard shortcuts.
