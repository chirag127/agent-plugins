---
title: "How it works"
description: "What the ak-build-and-test Claude Code plugin does, who it is for, its skills, agents and finish advisor hook, and its limits."
---

## What it does

`ak-build-and-test` is a Claude Code plugin for building, testing, debugging and verifying work with discipline.

It helps Claude:

- Build a multi-task change one task at a time, with a fresh implementer per task, a review after each, a capped fix loop and a ledger.
- Write the failing test first.
- Find the root cause before any fix.
- Take the simplest change that works.
- Build a website, app or tool as a real first version, then stop before any deploy and open a review page.
- Prove every "done" with fresh evidence.

The current version is 0.3.0. The license is MIT.

## Who it is for

It is for people who use Claude Code and want Claude to show real check output before it says work is done. It suits multi-step builds, test-first work and bug hunts.

## Key features

- Six skills, which Claude also loads on its own when a task matches.
- Five agents, including a fresh-context `verifier`.
- One async `Stop` hook, the finish advisor, which reminds Claude when a turn changed files but shows no check output.
- An append-only JSONL build ledger that survives context compaction.
- A QA fix-loop counter with hard caps.
- A review page with screenshots at 390, 820 and 1440 px, a feature checklist and check output.
- Per-language build notes for TypeScript, React, Rust, Go, Kotlin, Java and Swift.
- Three options: `enabled`, `max_rounds` and `check_pattern`.
- Eight `claude plugin eval` cases.

## Skills

| Skill | Use it for |
| --- | --- |
| `/ak-build-and-test:build-feature-task-by-task` | A change with two or more tasks. One fresh implementer per task, per-task review, a fix loop of at most 5 rounds, a ledger, a whole-branch review, then the verifier. |
| `/ak-build-and-test:write-test-first` | Features, bug fixes and refactors. A failing test first, in tracer-bullet slices through public seams. |
| `/ak-build-and-test:debug-root-cause` | Bugs and failing tests. A fast pass/fail loop first, then hypotheses. The QA fix loop allows 1 retry, then a revert, and stops after 2 reverts or 50 fixes. |
| `/ak-build-and-test:make-simplest-change` | Before writing code. A ladder from no code to minimal code. Ends with a skipped, not checked and risk line. |
| `/ak-build-and-test:build-and-show-for-approval` | "Build a website, app or tool" requests. Builds a real first version, runs the checks once, stops before any deploy and opens a review page. |
| `/ak-build-and-test:verify-before-done` | Before any "done", "fixed" or "passing" claim. Name the command, run it, read it, then claim. |

## Agents

| Agent | Role |
| --- | --- |
| `tdd-guide` | Drives test-first work with RED and GREEN evidence. |
| `debugger` | Read-only root-cause hunt for one failure. Returns a fix plan and does not edit files. |
| `build-resolver` | Fixes build and type errors with minimal diffs. Reads the per-language notes. |
| `performance-optimizer` | Measures, profiles, changes one thing, then measures again. |
| `verifier` | Reads the diff, runs build, test and lint fresh, and fills a claim-to-evidence table. Reports `VERDICT: PASS`, `FAIL` or `UNTESTED`. Runs on `opus` at `xhigh` effort. |

Verifier rules:

- Only output it ran in this run counts. Reports from the delegator are claims.
- A missing tool, reviewer or browser is `UNTESTED`, never `PASS`.
- Weakened tests or relaxed lint and test config are a `FAIL`.
- It only runs checks and read-only version-control commands.

## How it works

### The finish advisor

The finish advisor is one `Stop` hook. It is `async` with `asyncRewake` and a 30 second timeout. It runs in the background and never blocks a turn.

After each turn it waits 1.5 seconds, then reads the turn from the session transcript. If the turn edited files, no build, test or lint command returned, and no subagent returned a report whose first line is `VERDICT: PASS`, it exits with code 2. Claude Code then wakes the session and shows the reminder.

It counts edits made with `Edit`, `Write`, `MultiEdit` and `NotebookEdit`. It looks for checks in `Bash` and `PowerShell` calls. It looks for verifier reports in `Agent` and `Task` calls.

Built-in check commands include `npm`, `pnpm`, `yarn` and `bun` scripts named `test`, `lint`, `typecheck`, `type-check`, `build`, `check` or `verify`. They also include `node --test`, `tsc`, `biome`, `eslint`, `ruff`, `pytest`, `mypy`, `pyright`, `vitest`, `jest`, `mocha`, `stylelint`, `shellcheck`, `golangci-lint`, `markdownlint`, `cargo test|build|check|clippy|nextest`, `go test|build|vet`, `make`, `just` or `task` with a check target, Gradle, Maven, `dotnet test|build`, `swift test|build`, `python -m pytest` and similar, and `claude plugin validate|eval`. Wrappers such as `npx`, `timeout`, `env`, `sudo` and `uv run` are skipped first.

### The build ledger

`ledger.ts` writes one JSON Lines file per plan. It records task status, fix rounds and rulings. With `git log` it is the recovery map after compaction. Fix rounds 1 to 3 resume the same implementer. Rounds 4 and 5 start a fresh implementer on a stronger model. Round 6 and later park the finding with a ruling.

### The QA fix loop

`qa-loop.ts` keeps counts in a JSON file and says what to do next. A failed fix gets 1 retry. Then it is reverted and deferred. The loop stops after 2 reverts or 50 fixes. A self-review is due every 5 fixes and after any revert.

### The review page

`review-page.ts` takes screenshots of each page at phone (390 px), tablet (820 px) and desktop (1440 px) widths with Playwright. It writes a self-contained `review.html` with the preview URL, the checklist and the check output, and opens it in the default browser.

## Where state lives

- Finish advisor: one small JSON file per session in `${CLAUDE_PLUGIN_DATA}/finish-advisor/`.
- Ledger: `--dir`, else `<--data>/ledgers`, else `${CLAUDE_PLUGIN_DATA}/ledgers`, else the OS temp dir under `ak-build-and-test/ledgers`.
- QA loop: the same pattern under `qa-loops`.
- Review page: `--out`, else a new `review-page-*` folder in the OS temp dir.

Nothing is written inside the plugin folder, because that folder changes on every update. The code has no automatic cleanup for these files.

## Privacy

The plugin code sends no data to any server. Opening `review.html` makes the browser request the Atkinson Hyperlegible font from Google Fonts. The optional Playwright install fetches packages from the npm registry and a Chromium build.

## Limits

- Async hooks cannot block. The finish advisor is a reminder, not a gate.
- The transcript may lag. The advisor waits 1.5 seconds and skips a partly written last line.
- A check counts when it ran and returned, even if it failed. The verifier, not the hook, judges the result.
- A check counts only when its tool is the command, such as `npx tsc` or `cd app && npm test`. A tool name as an argument, such as `cat biome.json`, does not count.
- Edits made through Bash or PowerShell are not seen.
- The wake itself is UNTESTED in a live session. The tests spawn the script and check its exit code and stderr. A `-p` run cannot show it, since async hooks are killed at teardown there.
- The review page needs Playwright, which you install yourself into the plugin data folder.
- The plugin has no MCP servers and no `bin/` folder.
