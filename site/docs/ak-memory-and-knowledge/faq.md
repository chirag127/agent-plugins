---
title: "Frequently asked questions"
description: "Answers to common questions about storage, privacy, search, Gemini, snapshots and the lesson gate."
---

## Does the plugin send my data anywhere?

The plugin's own code makes no network requests. All data stays on local disk. The one exception is the optional Gemini store. When you set `gemini_memory_cli`, screened facts and search queries are passed to that local script. What the script contacts is up to the script.

## Where is my data stored?

Most of it is in the Claude Code plugin data folder (`CLAUDE_PLUGIN_DATA`):

- `spool/<session>.jsonl` and `spool/distilled.json`: captured events.
- `sessions/<session>/`: snapshots, `meta.json` and `handoff.md`.
- `lessons/candidates.jsonl` and `lessons/decisions.jsonl`: lesson candidates and gate verdicts.
- `memory/queue.jsonl` and `memory/forwarded.jsonl`: the fact queue and what Gemini already holds.
- `index/search.db`: the search cache.

Saved facts also go to the auto-memory folder and to the project's OKF bundle (`okf/` and `okf/dream/` by default).

## What does the capture hook record?

It records your prompt text (up to 1,200 characters), the file path of each edit, the text of each Bash or PowerShell command (up to 300 characters), the last assistant reply (up to 1,500 characters) and the session end reason. It never keeps tool output. All text passes the privacy filter first.

## How do I keep something out of memory?

Wrap it in `<private>` and `</private>`. The privacy module removes balanced `<private>` blocks before anything is written. A prompt that is entirely private leaves no record. An unclosed tag is left alone, so close it.

## Will it store my API keys or passwords?

It tries not to. The filter redacts common secret shapes in captured text: private keys, `sk-` style keys, GitHub tokens, AWS and Google keys, Slack tokens, JWTs, Bearer tokens and `password=` or `token=` pairs. An explicit fact that holds one is refused. The screening is pattern based, so it does not catch every secret.

## Does it inject memory at the start of each session?

No. There are no SessionStart hooks. Recall is pull-based. The agent calls `memory_search` when the task needs past context. This keeps every session from paying for context it may not use.

## What happens to the search cache if it breaks?

The files are the truth. The cache is keyed by the path, size and time of every source file. A changed, deleted or damaged cache is rebuilt from the files. Without `node:sqlite` or FTS5, the search uses a plain scan and gives the same kind of results.

## Do I need Gemini?

No. All options are empty by default. With `gemini_memory_cli` empty, the Gemini store is off and every tool says "Gemini store is off". Everything else works.

## Why did my decision go to auto-memory instead of the OKF bundle?

A decision goes to `okf/decisions.md` only when the bundle exists, which means its `index.md` is present. With no bundle, the decision goes to auto-memory as a `project` fact. Create the bundle with the `write-knowledge-notes` skill.

## What if I save the same fact twice?

It is saved once. Each store checks the normalized text first. A repeat prints "already". Gemini gets each fact once. A failed forward to Gemini is retried on the next save.

## How long are snapshots kept?

Each session keeps its newest 5 snapshots. Session folders and spool files not touched for 14 days are deleted. You can also run `session prune --days <n>`. The fact queue, lessons, log, cache, auto-memory and OKF notes are never deleted automatically.

## How does a lesson become a skill?

The SessionEnd worker collects prompts that state a rule or correct the agent, up to 10 per session. You triage them. The `learning-curator` agent drafts a skill or note and one eval case. Then `lesson gate` reads the eval result. A lesson passes only when its score is at least 0.8 and it beats the no-plugin baseline by at least 0.10. Every verdict is logged in the OKF decision note.

## Does it work with agents other than Claude Code?

The repo describes it as one memory system for Claude Code and other coding agents. The hooks, plugin options and install steps in the repo are for Claude Code.
