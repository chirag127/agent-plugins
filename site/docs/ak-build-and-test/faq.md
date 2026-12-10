---
title: "Frequently asked questions"
description: "Answers to common questions about the ak-build-and-test plugin, its finish advisor, ledger, verifier and review page."
---

## Does the finish advisor block Claude from finishing?

No. It is an async `Stop` hook. Async hooks cannot block. It runs in the background and only wakes the session with a reminder when it finds a problem.

## When does the finish advisor remind me?

When the turn edited files, no build, test or lint command ran and returned, and no subagent returned a report whose first line is `VERDICT: PASS`. It then exits with code 2 and Claude Code shows the reminder.

## When does it stay quiet?

- The turn changed no files.
- A check ran, or a verifier passed.
- A line of the final message starts with `UNTESTED` or `VERDICT: UNTESTED`.
- Background tasks still run.
- Every changed file is waived.
- It already reminded for this turn.
- It already gave `max_rounds` reminders with no verified turn in between.

## Does a failing test count as a check?

Yes. A check counts when it ran and returned, even if it failed. The verifier, not the hook, judges the result.

## Why did "Nothing is UNTESTED" not silence the advisor?

Only a line that starts with `UNTESTED` or `VERDICT: UNTESTED` counts. A mention inside a sentence does not. Write `UNTESTED: lint, biome is missing.` instead.

## My own test script is not seen as a check. What can I do?

Set the `check_pattern` option to a JavaScript regex that matches your command. It is tested against the whole command line.

## How do I stop reminders for docs or changelog edits?

Add waivers to `.claude/verify-waivers.md` in the project, or to `waivers.md` in the plugin data folder. Each line needs a glob, two dashes and a reason, such as ``- `docs/**` -- prose only``.

## How do I turn the finish advisor off?

Set the `enabled` option to `false` with `/config` or `/plugin configure`.

## What does the verifier report?

`VERDICT: PASS`, `VERDICT: FAIL` or `VERDICT: UNTESTED` on the first line, then the target, a claim-to-evidence table, each command with its exit code and output tail, and each gap with `file:line`. A missing tool, reviewer or browser is `UNTESTED`, never `PASS`.

## Does a verifier report with a later "VERDICT: PASS" count as a pass?

No. The verdict must be on the first non-empty line. A report is also not a pass when it contains `VERDICT: FAIL` or `VERDICT: UNTESTED` anywhere, or a table row ends with a `FAIL` or `UNTESTED` result.

## What happens to the ledger after context compaction?

The ledger is a file on disk, so it survives. Run `show`, then `git log --oneline <base>..HEAD`, and resume from the first task that is not `complete` or `parked`.

## Will the build-and-show skill deploy my site?

No. It stops before any deploy, publish, release, `git push`, package publish, DNS change or production database change. It asks you to approve first, even if the request said "deploy it when done".

## Do I need Playwright?

Only for review-page screenshots. Install it into the plugin data folder, or pass `--no-screenshots` to write the page without them.

## Does the plugin send my data anywhere?

The plugin code sends no data to any server. Opening `review.html` loads a font from Google Fonts. The optional Playwright install downloads from the npm registry and Playwright's download hosts.

## Are old state files cleaned up?

No. The code has no automatic cleanup for finish-advisor state, ledgers, QA loop state or review pages. Delete them yourself when you no longer need them.
