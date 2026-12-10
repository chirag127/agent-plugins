---
title: "Troubleshooting guide"
description: "Fixes for common ak-parallel-workflows problems, platform notes, and how to report a bug."
---

## A workflow throws an args error at start

The workflows check their arguments and throw instead of guessing.

- `args object with args.task is required` (or `args.question`, `args.check`): pass the required field as a non-empty string. `token-max` needs `task`. `audit-repo` and `research-fanout` need `question`. `fix-until-green` needs `check`.
- `must be an integer from <min> to <max>`: pass a whole number in the range. See the usage page for each range.
- `args.models.<role>: use an alias`: use `default`, `opus`, `sonnet`, `haiku` or `inherit`. Raw model IDs are rejected.
- `args.models: unknown role`: the roles are `discover`, `work`, `verify`, `judge` and `merge`.
- `args.agentTypes.<role> must be an agent type name`: use letters, digits, `_`, `.`, `:` or `-`, such as `my-plugin:verifier`.
- `must be a non-empty array of non-empty strings`: check `items`, `lenses`, `paths`, `files`, `angles` or `categories`.

## token-max says the item count exceeds the agent cap

One run can use at most 1,000 agents. Split the list across chained runs. Lower `skeptics` if you raised it, since each item needs at least `skeptics + 2` agents. The plugin advises keeping one run under about 900 planned agents.

More than 4,096 items in one call also throws. Split the list.

## An agent is stuck

1. Run the health scan:

   ```bash
   node "${CLAUDE_SKILL_DIR}/scripts/workflow-watchdog.mjs" --once --minutes 15 --log-dir "${CLAUDE_PLUGIN_DATA}"
   ```

2. For a `STUCK` agent idle 15 minutes or more with no new turn, stop it in `/workflows` with `x`.
3. Fix its input. An oversized merge prompt is a common cause.
4. Relaunch the run so cached agents replay.

## An agent is WAITING on a sleep loop or background shell

The agent is polling. Stop it, and tell workers to use bounded waits.

## Many NULL_RESULT entries or 429 markers

The model gateway is under pressure. Retry the run. The plugin advises against shrinking the fan-out. If the log shows `circuit breaker: ... null agents in a row`, retries are paused until one agent succeeds.

## A long build or test agent times out

Work agents get a 20-minute stall window by default. Raise it with `stallMs`, from 60,000 to 7,200,000 ms.

## audit-repo throws "scope discovery failed"

Every scope finder failed, so there was no healthy scope round. The workflow throws instead of reporting a clean audit. Retry, or pass `paths` to skip discovery.

If the result says `scopeIncomplete: true`, the scope search was cut short. Read `report.gaps` for each failed call.

## review-diff throws "scope discovery failed"

The scope agent that lists changed files returned null. Retry, or pass `files` with an explicit list.

## research-fanout throws "failed to plan angles"

The planning agent returned null or no angles. Retry, or pass `angles` yourself.

## fix-until-green reports passed: false after a green check

`passed` is true only when the final verifier confirms the check exits 0 and no tests were weakened. If the verifier returned null, `verified` is false and `passed` is false, whatever the last check said. Run the check again yourself or rerun the workflow.

## The report mentions unmerged parts

Tree-merges failed, so the digest was capped at 30,000 characters. The rest is in `unmerged`. Read it there. Nothing was dropped.

## The monitor does not start

The `workflow-log-tail` monitor runs only in interactive user-scoped sessions. It does not start in `-p` headless runs or project-only scope. Run `workflow-watchdog.mjs --once` directly there.

## agent-stalls.mjs prints a usage message

No subagents folder was found. Pass the path to a session `subagents` folder. Without a path, it looks under `CLAUDE_CONFIG_DIR/projects`, else `~/.claude/projects`.

## The watchdog log keeps growing

`watchdog.log` is never trimmed. Delete it when you like. `report.json` is replaced on each `--once` run.

## Platform notes

- Claude Code 2.1.331 or later is required.
- Node.js 23.6 or later is needed for local development and the health scripts.
- The watchdog detects wait loops in both `Bash` and `PowerShell` tool calls.
- Log files go to `CLAUDE_PLUGIN_DATA`, else the OS temp folder under `ak-parallel-workflows`. Files in the temp folder may be removed by normal OS cleanup.

## Development checks fail

- `npm run build` fails on the inline check: you edited a workflow's generated block. Edit `src/workflow-fragments/` instead and run `npm run inline`.
- Biome does not lint `workflows/*.js` on purpose, because workflow scripts use top-level `return`. The tests parse and run every workflow.
- One test is skipped unless `PRIVATE_PATTERNS_FILE` is set. That is expected.

## Report a bug

Open an issue at <https://github.com/chirag127/parallel-workflows-agent-plugin/issues>.

Include:

- The workflow name and the args you passed.
- The Claude Code version.
- The `failedCalls`, `stopReason` and log lines from the run.
- The output of `workflow-watchdog.mjs --once`, if a run was stuck. Remove any private paths or text first.
