---
title: "Troubleshooting guide"
description: "Common errors and their fixes, platform notes and how to report a bug."
---

## Nothing is captured

Message: `memory capture: CLAUDE_PLUGIN_DATA is not set; nothing captured`.

- The hooks write only to the plugin data folder. Claude Code sets `CLAUDE_PLUGIN_DATA` for plugin hooks.
- Check that the plugin is installed and enabled.
- Check that Node 24.2 or newer is on your PATH. The hooks run `node`.

## "Fact queue skipped: no data folder"

The command line did not get a data folder. The Bash tool does not export plugin variables. Pass `--data "${CLAUDE_PLUGIN_DATA}"` on each command, as the skills do.

## "Not saved" or "Not queued"

The privacy module refused the fact. The reason is in the message:

- `the fact is empty` or `the fact is entirely private`: there was no text left after `<private>` blocks were removed.
- `the fact is longer than 500 characters`: write one short sentence.
- `the fact looks like it holds a secret`: keep keys and tokens in a credential store or an environment variable.
- `the fact looks like code or file content`: facts must not hold code fences or more than 3 lines.

## "no OKF bundle ... (index.md is missing)"

Lesson notes and OKF decision notes need a bundle. Create `okf/index.md` with the `write-knowledge-notes` skill, or point `okf_dir` at an existing bundle. Without a bundle, decisions fall back to auto-memory.

## Search says "plain scan"

The first result line says which mode ran and why.

- `node:sqlite is missing` or `FTS5 is missing`: your Node build lacks them. The plain scan still works.
- `no data folder for the cache`: pass `--data`.
- `the cache failed`: the cache was deleted and rebuilt once, and that failed too. Delete `index/search.db` in the data folder and try again. It rebuilds from the files.

## Search finds nothing

- Check the folders. A wrong `okf_dir` or `auto_memory_dir` points the search at an empty place.
- Search uses whole words and prefixes. Try fewer or different words.
- `MEMORY.md` itself is not indexed. The fact files next to it are.
- Notes inside folders that start with a dot, `node_modules` or `.git` are skipped.

## Gemini errors

- `Gemini store is off`: this is not an error. Set `gemini_memory_cli` to turn it on.
- `could not run`: the script path is wrong, or `node` cannot start it.
- `exited with code ...` or `failed: ...`: the script reported an error. Check the script.
- `printed no JSON` or `printed no results array`: the script does not follow the contract in the usage page.
- Calls time out after 30 seconds. `recall` times out after 120 seconds, because it drives a browser.

A failed forward to Gemini is retried on the next save.

## Resume finds nothing

`session resume` exits with code 1 when there is no snapshot or handoff note for this session or this folder. Snapshots are taken only before a compaction. Sessions older than 14 days are pruned. Pass `--cwd` with the same folder the session ran in.

## Nothing is restored after compaction

This is by design. Async hooks cannot shape the compaction summary, and nothing is injected afterwards. Run the `save-and-resume-session` skill by hand.

## MEMORY.md warning

`MEMORY.md has N lines; Claude Code loads only the first 200`. Merge or trim entries in the auto-memory index.

## The lesson gate fails

The output lists each reason. Common ones:

- `no baseline delta`: run the eval in the default two-arm mode, not `--ablation none`.
- `partial run`: the run was cut short. Run it again.
- `judge graders skipped` or `a run ended with an error`: the scores cannot be compared. Fix the run first.
- `gate needs --log`: every verdict must be recorded. Pass `--log <repo>/okf/decisions.md`.

`claude plugin eval` exits on `--threshold` only. It never checks the baseline delta, so always run the gate.

## Where to look for clues

The hooks write a log file, `memory-and-knowledge.log`, in the plugin data folder. It records saved and skipped snapshots, lesson capture results and capture failures.

## Platform notes

- Node 24.2 or newer is required. The plugin runs TypeScript through Node type stripping.
- Run the evals under WSL2 or Linux. A Bash grant in `claude plugin eval` needs an OS sandbox, and native Windows has none.
- On Windows, folder matching for `session resume` ignores letter case.
- The lesson worker starts detached at session end, because Claude Code may exit before an async hook finishes.

## Report a bug

Open an issue at [github.com/chirag127/memory-and-knowledge-agent-plugin/issues](https://github.com/chirag127/memory-and-knowledge-agent-plugin/issues).

Include:

- Your Node and Claude Code versions.
- The exact command or skill and its full error line.
- The relevant lines from `memory-and-knowledge.log`, with private text removed.

Do not paste secrets, transcripts or private notes into the issue.
