---
title: "How it works"
description: "One memory system for Claude Code and other coding agents, with one capture path, one privacy filter and one search over every store."
---

## What it does

ak-memory-and-knowledge is a Claude Code plugin. It gives a coding agent one memory system.

It keeps the stores you already use, in their own formats:

- OKF notes: plain Markdown notes with a type, provenance and dates.
- Dream lessons: small dated lesson notes distilled from finished sessions.
- Claude Code auto-memory: a `MEMORY.md` index plus one fact per file.
- Session snapshots and handoff notes, saved before compaction.
- A durable fact queue.
- Gemini memory, through a memory CLI you name.

On top of them it adds one capture path, one privacy filter and one search. It is one system, not a second store next to the first.

## Who it is for

- Claude Code users who want an agent to remember preferences, decisions and corrections across sessions.
- Teams that keep project knowledge in an OKF bundle (an `okf/` folder of Markdown notes).
- Users who want to recover detail after context compaction.
- Plugin authors who want lessons turned into skills only when an eval proves they help.

## Key features

- Async capture hooks append compact, privacy-stripped events to a local spool. Tool output is never kept.
- One privacy module strips `<private>` and harness blocks and redacts common secret shapes. Every writer uses it.
- Pre-compaction session snapshots. Each session keeps 5. Old sessions are pruned after 14 days.
- Save and resume handoff notes.
- A dream pass turns finished sessions into dated lesson notes.
- Typed facts go to auto-memory, OKF decision notes, dream notes, the fact queue and Gemini.
- An optional Gemini memory store, through a memory CLI script you name.
- An MCP server with `memory_search`, `memory_timeline`, `memory_get` and `memory_recall_remote`.
- A rebuildable `node:sqlite` FTS5 search cache, with a plain-scan fallback.
- OKF v0.3 note writing from four templates: concept, playbook, reference and decision.
- A dependency-free audit of OKF bundles and agent instruction files.
- Lesson candidates are gated on `claude plugin eval` before promotion.

## How it works

1. Capture. Async hooks on `UserPromptSubmit`, `PostToolUse` (edits and shell commands), `Stop` and `SessionEnd` each append one compact event to a spool in the plugin data folder.
2. Privacy. One module strips `<private>`, system-reminder and other harness blocks. Then it screens for secrets. Captured text is redacted. An explicit fact that holds a secret is refused.
3. Distill. The dream pass reads the compact spool events of a finished session. When a session has no events, it reads the transcript instead. It writes dated lesson notes. At session end a detached worker also collects stated rules and corrections as lesson candidates.
4. Save. The `remember` command sends each typed fact to the right stores. Preferences and corrections go to auto-memory. Decisions go to the OKF decision note. Lessons go to dream notes. Preferences, decisions, corrections, work and notes also go to the fact queue and to Gemini, once each.
5. Recall. One search covers every store. The FTS5 file in the data folder is only a cache of the files. Delete it and it rebuilds. Without `node:sqlite` or FTS5, the search falls back to a plain scan.

There is no daemon, no SessionStart injection, no telemetry and no cloud service of its own. Recall is pull-based: the agent searches when it needs past context.

## Components

### Skills

| Skill | Use it |
| --- | --- |
| `save-and-recall-memory` | Save a durable fact to every store it belongs in. |
| `recall-past-work` | Search past work: `memory_search`, then `memory_timeline` and `memory_get`. |
| `save-and-resume-session` | Save a handoff note, or resume from the last snapshot. |
| `distill-session-lessons` | The dream pass: turn finished sessions into dated lesson notes. |
| `promote-proven-lessons` | Triage lesson candidates and gate them on `claude plugin eval`. |
| `write-knowledge-notes` | Write or update OKF v0.3 notes from four templates. |
| `audit-knowledge-notes` | Audit an OKF bundle and agent instruction files. |

### Agents

- `docs-keeper`: updates OKF notes, `AGENTS.md`, instruction modules and READMEs after a change. It edits Markdown only and has no shell.
- `learning-curator`: drafts an OKF note, or a skill plus one eval case, from a lesson. It never promotes.

### MCP server `memory`

The server is a small local stdio process. It only reads. Writes go through the command line and the privacy module. Its tools load as names only (no `alwaysLoad`).

| Tool | What it does |
| --- | --- |
| `memory_search` | Compact rows of id, store, date, title and snippet, over every store. |
| `memory_timeline` | What came before and after one result, in time order. |
| `memory_get` | Full text of chosen ids, up to 20 at once. |
| `memory_recall_remote` | Asks Gemini itself. Slow, because it drives a browser. |

### Hooks

Every hook is `async: true` and never blocks the session.

| Event | What it does |
| --- | --- |
| `UserPromptSubmit`, `PostToolUse`, `Stop` | Append one compact event to the spool. |
| `PreCompact` | Save a sanitized snapshot. |
| `SessionEnd` | Append an end event, prune old spool files and start a detached lesson worker. |

## Data and privacy

- All data stays on local disk. The plugin's own code makes no network requests.
- Prompt text is clipped to 1,200 characters, shell commands and file paths to 300, and the last reply to 1,500.
- Spool files and session folders not touched for 14 days are deleted. The fact queue, lesson files, log, search cache, auto-memory files and OKF notes stay until you remove them.
- When you set the Gemini option, screened facts and search queries are passed to that local script. Which hosts the script contacts is outside this plugin.

## Limits

- Secret screening is pattern based. It catches common token shapes, not every secret.
- Async hooks cannot shape the compaction summary. Resume by hand with `save-and-resume-session`.
- An explicit fact must be one short sentence: at most 500 characters, no code, no more than 3 lines.
- Lesson notes and OKF decision notes need an OKF bundle (an `index.md` in the bundle folder).

## Credits

Ideas come from claude-mem (Apache-2.0), claude-md-management and the `remember` plugin in anthropics/claude-plugins-official, ctxlint, schliff, ECC, gstack and superpowers. No code was copied. The plugin is MIT licensed.
