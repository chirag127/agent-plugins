---
title: "Frequently asked questions"
description: "Common questions about the ak-parallel-workflows plugin, answered from its code and docs."
---

## Which workflow should I use?

- Many independent items or a big open task: `token-max`.
- Reviewing changed files: `review-diff`.
- Auditing a repo for one question: `audit-repo`.
- Making a failing check pass: `fix-until-green`.
- Answering a research question with sources: `research-fanout`.
- Finding dead code and duplication: `cleanse`.

For 2 to 6 focused investigations, the `fan-out-parallel-agents` skill suggests nested subagents with the Agent tool. For a one-line edit or a tight edit-test loop on one file, it suggests solo work.

## What is the difference between fast mode and thorough mode?

Fast mode is the `token-max` default: `skeptics: 1`, `fixRounds: 1`, `criticRounds: 0` and `rounds: 1`. It runs one light check per result.

Thorough mode is `skeptics: 3`, `fixRounds: 2`, `criticRounds: 2` and `rounds: 2`. The plugin advises it only when you ask, or for security, data loss or a public release.

The other workflows default to 3 skeptics.

## Will cleanse delete my code?

Not by default. `cleanse` is a dry-run unless you pass `apply: true`. Even then, it only edits candidates that a majority of skeptics marked safe, and each edit agent owns one file. The dry-run choice is recorded as a ruling in the result.

## Can I use a different model?

Yes, with `args.models`. Map a role to `default`, `opus`, `sonnet`, `haiku` or `inherit`. Raw model IDs and unknown roles throw an error at once.

By default, discovery runs on `haiku`, verify and judge run on `opus` at `xhigh` effort, and work and merge use the session model.

## Why does discovery run on haiku?

For speed and a separate rate bucket. The code comments say it is never meant to save tokens.

## What happens when an agent fails?

A null agent result is retried up to 2 more times by default (`retries`, 0 to 5). After 8 nulls in a row, retries pause until one agent succeeds. Every call that still fails is listed in `failedCalls` and named in the synthesis prompt.

## Does a failed skeptic count against a finding?

No. A null skeptic is a missing vote. A finding is confirmed on a held majority and dropped on a refute majority. Anything else, such as one hold, one refute and one null, is `unverified`.

## Can a workflow ask me a question while it runs?

No. Workflows take no user input mid-run. Agents take sensible defaults and log them in `rulings`. Real blockers go into `open_questions`, which the lead asks you once after the run.

## How many agents can one run use?

At most 1,000. Each workflow keeps a few seats in reserve for closing stages such as merge and synthesis. `token-max` throws if the item count times the minimum per item plus the reserve is over 1,000. It logs a warning when the worst case is over 900.

## Why did review-diff say "comment" instead of "approve"?

`review-diff` never approves when any file was unreviewed or any agent call failed. If the synthesis agent returns `approve` in that case, the workflow changes it to `comment` and logs why. Check `unreviewed` and `failedCalls`.

## Does the health scan change or kill anything?

No. `workflow-watchdog.mjs` and `agent-stalls.mjs` are read-only. The watchdog only writes `report.json` and `watchdog.log` in its log dir. `agent-stalls.mjs` only prints to the console.

## Does the plugin send my data anywhere?

The plugin's own code makes no network calls. Workflows start agents through Claude Code, and Claude Code sends those prompts to the model provider you have set up.

## Does it work with other agents than Claude Code?

Not yet. This repo ships the Claude Code plugin only. The `dist/` outputs for other agents are planned for the marketplace `ak-gen` generator.
