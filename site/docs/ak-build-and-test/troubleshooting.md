---
title: "Troubleshooting guide"
description: "Common problems with the ak-build-and-test plugin and their fixes, platform notes, and how to report a bug."
---

## The finish advisor never reminds me

- Check that the `enabled` option is not `false`.
- Edits made through Bash or PowerShell are not seen. Only `Edit`, `Write`, `MultiEdit` and `NotebookEdit` count.
- Check whether every changed file matches a waiver in `.claude/verify-waivers.md` or the plugin data `waivers.md`.
- After `max_rounds` reminders (default 3) with no verified turn in between, it goes quiet. Turns with no edits do not reset the count. Run a check or a verifier to reset it.
- It stays quiet while background tasks still run.
- In a `-p` run, async hooks are killed at teardown, so no wake can happen there.

## The finish advisor reminds me even though I ran a check

- A check counts only when its tool is the command. `cat biome.json` does not count. `npx tsc` and `cd app && npm test` do.
- The check must have returned a result in the same turn.
- If your check is a custom command, add a regex for it in the `check_pattern` option.

## The hook exits with an error

- `hook input is not JSON`: the hook got bad input from the host.
- `CLAUDE_PLUGIN_DATA is not set`: the host did not supply the plugin data folder.
- `check_pattern is not a valid regex`: fix or clear the `check_pattern` option.

## My waiver line is ignored

Each waiver needs a list marker, a glob, two dashes and a reason, such as ``- `docs/**` -- prose only``. A line without a reason is ignored. Globs match the path relative to the project root, with forward slashes.

## Ledger or QA loop counts are lost

Pass the same `--data` path on every call. A call without it can land in the OS temp dir, in a different file from `init` or `start`. The Bash tool does not set `CLAUDE_PLUGIN_DATA`, so reuse the exact path the skill shows.

A second QA loop `start` keeps the counts. Only `--force` resets them.

## Ledger or QA loop errors

- `invalid plan name` or `invalid task id`: use 1 to 80 letters, digits, dot, dash or underscore.
- `invalid --status`: use one of the listed statuses.
- `ruling needs a non-empty --decision` (or `--why`, `--cost`): give all three.
- `no pending fix for issue`: run `fix` before `result`.
- `line is not valid JSON` or `state is not valid JSON`: the state file was damaged. Check the file shown in the message.

These errors exit with code 2.

## The review page says it needs Playwright

Install it once into the plugin data folder, then pass that folder as `--data-dir`:

```bash
npm install --prefix "<data-dir>" playwright@1.65.2
node "<data-dir>/node_modules/playwright/cli.js" install chromium
```

Or pass `--no-screenshots`. The script looks for Playwright next to itself, then in `--data-dir`, then in `CLAUDE_PLUGIN_DATA`, then in the current project.

## A screenshot failed

The page still gets a slot that says why, and the script exits with code 1. A page that answers HTTP 400 or higher is also counted as a problem. Each page load times out after 30 seconds. Check that the preview server is running and that the page paths are right.

## Review page usage errors

- `pass exactly one of --url or --dir`: give one, not both.
- `--url must be an http or https URL`: include the scheme.
- `--serve works only with --dir`.
- `unexpected argument`: repeat `--checks` for each file.

## The browser does not open

The script opens `review.html` with `rundll32` on Windows, `open` on macOS or `xdg-open` on Linux. If that fails, it prints `could not open the browser`. Open the printed path yourself.

## Platform notes

- Windows with Git Bash: an argument that starts with `/` is rewritten into a Windows path, so `--pages "/,/docs"` breaks. Prefix the command with `MSYS_NO_PATHCONV=1`, or write `--pages ".,docs"`. The script stops with a clear message when it sees a rewritten path.
- Windows: run plugin evals under WSL2. A Bash grant needs Claude Code's OS sandbox, which native Windows lacks.
- Linux: install `bubblewrap` and `socat` before running evals.
- A clone with `core.autocrlf=true` used to fail lint. The repo's `.gitattributes` now keeps every text file LF.
- Node older than 24.2 lacks `path.matchesGlob`, which the finish advisor needs.

## Report a bug

Open an issue at <https://github.com/chirag127/build-and-test-agent-plugin/issues>. Include your Claude Code and Node versions, the command you ran and the error text. Replace any secrets with `<REDACTED>`.
