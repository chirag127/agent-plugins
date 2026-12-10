---
title: "User guide"
description: "Step-by-step install, every option, the skills, the helper scripts and their flags, and examples for the ak-build-and-test plugin."
---

## Requirements

- Claude Code 2.1.331 or newer.
- Node 24.2 or newer on `PATH`. The scripts are TypeScript that Node runs natively. Node 24.2 is needed for `path.matchesGlob` in the finish advisor.

## Install

1. Add the marketplace in Claude Code:

   ```text
   /plugin marketplace add chirag127/agent-plugins
   ```

2. Install the plugin:

   ```text
   /plugin install ak-build-and-test@agent-plugins
   ```

3. Optional, for review-page screenshots: install Playwright and Chromium once into the plugin data folder.

   ```bash
   npm install --prefix "${CLAUDE_PLUGIN_DATA}" playwright
   node "${CLAUDE_PLUGIN_DATA}/node_modules/playwright/cli.js" install chromium
   ```

   The script was tested with Playwright 1.65.2, the version pinned in the script.

## Options

Change them with `/config` or `/plugin configure`.

| Option | Type | Default | Effect |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Turns the finish advisor on or off. When `false`, the hook exits at once with no reminder. |
| `max_rounds` | number, 1 to 10 | `3` | The most reminders in a row with no verified turn in between. After that the advisor goes quiet until a verified turn. A value that is not a whole number of 1 or more falls back to 3. |
| `check_pattern` | string | empty | An extra JavaScript regex for your own check commands, such as a custom test script. Empty uses only the built-in list. An invalid regex makes the hook exit with an error. |

## Use the skills

Call a skill by name, or let Claude load it when the task matches.

### build-feature-task-by-task

Use it when a change splits into two or more tasks, or when a plan exists. Skip it for a one-file edit.

1. Start the ledger before the first dispatch.
2. Read the plan and spec. When they conflict, the spec wins. Record each call as a ruling.
3. Split into tasks. Each has one goal, its files and a check. Tasks that share files run in order.
4. Dispatch one fresh implementer per task. Record the base commit.
5. Read the status: `DONE`, `DONE_WITH_CONCERNS`, `NEEDS_CONTEXT` or `BLOCKED`.
6. Review each task in a fresh reviewer, with two verdicts: spec compliance and code quality.
7. Run the fix loop through the ledger `round` command.
8. Close the task as `complete` when the review is clean or every open finding is parked.
9. Run one whole-branch review on `opus` at high effort, one fix wave, then the `verifier` agent.

When a build or type check fails, hand it to the `build-resolver` agent.

### write-test-first

1. Find the repo's test, build and lint commands.
2. Read nearby tests and follow their style.
3. RED: write one test for the next behaviour. Run it and paste the failure.
4. GREEN: write the smallest change that passes. Run the test and the full suite.
5. Repeat for the next slice. Refactor in a separate step with the suite green.

For a long test-first task, hand it to the `tdd-guide` agent.

### debug-root-cause

1. Build a feedback loop: one command that is red on the bug, deterministic, fast and runnable unattended.
2. Write ranked hypotheses and test one at a time.
3. Turn the loop into a regression test, make the smallest fix, and run the loop, the test and the full suite.
4. Remove temporary instrumentation.

For one failure whose logs would flood the conversation, hand it to the `debugger` agent.

### make-simplest-change

Climb the ladder and stop at the first rung that holds:

1. Does this need to exist at all?
2. Is it already in this codebase?
3. Does the standard library do it?
4. Is it a native platform feature?
5. Does an installed dependency do it?
6. Can it be one line?
7. Only then, the minimum code that works, plus one small test if it has logic.

End every reply with one line:

```text
Skipped: <what you chose not to do>. Not checked: <what you did not verify>. Risk: <what could go wrong, or "none known">.
```

### build-and-show-for-approval

1. List the pages and features. Find the build, test and lint commands.
2. Give each page or feature its own agent, with files that never overlap.
3. Each agent runs one focused check.
4. Fix only the items that failed, in one round.
5. Run build, test, lint and an accessibility check once. Save each output to a text file.
6. Write the checklist JSON.
7. Start a preview server, or use the static build folder.
8. Make the review page with `review-page.ts`.
9. Stop. Reply with the review page path, the preview URL, the checklist summary and the check tails.

It never deploys, publishes, releases, runs `git push`, publishes a package, changes DNS or changes a production database before approval. "Deploy it when done" still means stop first.

### verify-before-done

1. Name the command that proves each claim.
2. Run it fresh and in full.
3. Read the whole output.
4. Check that it proves the claim.
5. Only then make the claim, and quote the evidence.

If a check cannot run, start a line with `UNTESTED` and say why.

## Ledger script

Script: `skills/build-feature-task-by-task/scripts/ledger.ts`. The Bash tool does not set the plugin path variables, so reuse the exact paths that the skill shows.

```bash
node "$L" init   --plan auth-rework --data "$D" --note "spec: docs/auth.md"
node "$L" task   --plan auth-rework --data "$D" --task t1 --status dispatched
node "$L" round  --plan auth-rework --data "$D" --task t1 --note "F2 missing null check"
node "$L" ruling --plan auth-rework --data "$D" --task t1 --decision "..." --why "..." --cost "..."
node "$L" show   --plan auth-rework --data "$D"
node "$L" path   --plan auth-rework --data "$D"
```

| Flag | Effect |
| --- | --- |
| `--plan` | Plan name. Required. Letters, digits, `.`, `-` and `_`, 1 to 80 characters. |
| `--dir` | Exact ledger folder. Wins over `--data`. |
| `--data` | Base data folder. The ledger goes in `<data>/ledgers`. |
| `--task` | Task id, same name rules as the plan. |
| `--status` | One of `todo`, `dispatched`, `DONE`, `DONE_WITH_CONCERNS`, `NEEDS_CONTEXT`, `BLOCKED`, `review-clean`, `review-findings`, `parked`, `complete`. |
| `--decision`, `--why`, `--cost` | The three required parts of a ruling. |
| `--note` | Free text for `init`, `task` and `round`. |

`round` prints JSON such as `{"task":"t1","round":4,"maxRounds":5,"action":"fresh-stronger",...}`. `show` prints a Markdown table of tasks and every ruling. Errors exit with code 2.

## QA loop script

Script: `skills/debug-root-cause/scripts/qa-loop.ts`.

```bash
node "$Q" start  --name qa-run --data "$D"
node "$Q" fix    --name qa-run --data "$D" --id ISSUE-001
node "$Q" result --name qa-run --data "$D" --id ISSUE-001 --outcome fail
node "$Q" status --name qa-run --data "$D"
```

| Flag | Effect |
| --- | --- |
| `--name` | Loop name. Required. |
| `--dir`, `--data` | State folder, as for the ledger, under `qa-loops`. |
| `--id` | Issue id for `fix` and `result`. |
| `--outcome` | `pass` or `fail` for `result`. |
| `--force` | With `start`, reset an existing loop. Without it, `start` keeps the counts. |

Each `fix` and `result` prints an `action`: `apply`, `skip`, `keep`, `retry`, `revert` or `stop`. `checkpoint: true` means self-review now. `stop: true` means end the loop after this action.

## Review page script

Script: `skills/build-and-show-for-approval/scripts/review-page.ts`.

```bash
MSYS_NO_PATHCONV=1 node "<script>" --data-dir "<plugin data>" --url "<preview url>" --pages "/,/docs" --checklist checklist.json --checks build.txt --checks test.txt --checks lint.txt --checks audit.txt
```

| Option | Effect |
| --- | --- |
| `--url <base url>` | A running preview, such as a dev server. Must be http or https. |
| `--dir <folder>` | A static build folder, served on a free loopback port. |
| `--pages "/,/docs"` | Comma-separated page paths. Default `/`. The leading `/` is optional, and `.` is the home page. |
| `--checklist <file>` | JSON list of `{ "item", "done", "note" }`. |
| `--checks <file>` | A text file with check output. Repeat for each file. The file name becomes the heading. |
| `--out <dir>` | Output folder. Default: a new folder in the OS temp dir. |
| `--data-dir <dir>` | Where Playwright is installed. |
| `--title <text>` | Product name for the page heading. Default `this build`. |
| `--serve` | With `--dir`, keep the server up after the page is written. Ctrl+C stops it. |
| `--no-open` | Do not open the page in the browser. |
| `--no-screenshots` | Write the page without screenshots. |
| `-h`, `--help` | Print usage. |

Pass exactly one of `--url` and `--dir`. Exit codes: 0 written, 1 runtime error or a failed screenshot, 2 bad usage.

Checklist example:

```json
[
  { "item": "Home page", "done": true, "note": "" },
  { "item": "Search", "done": false, "note": "API key not set yet" }
]
```

## Finish advisor waivers

List paths that need no checks in `.claude/verify-waivers.md` in the project, or in `waivers.md` in the plugin data folder. One list item per waiver: a glob, two dashes and a reason. The reason is required.

```markdown
- `docs/**` -- prose only, no build step
- `CHANGELOG.md` -- release notes
- `**/*.md` -- Markdown has no checks in this repo
```

Globs match the path relative to the project root, with forward slashes. Absolute globs also work for files outside the project.

## Keyboard shortcuts

The only key the plugin uses is Ctrl+C, which stops the review page server started with `--serve`.

## Develop the plugin

```text
npm install
npm run build
npm run typecheck
npm run lint
npm test
claude plugin validate .
claude plugin eval . --allow-tools Write Edit Bash
```
