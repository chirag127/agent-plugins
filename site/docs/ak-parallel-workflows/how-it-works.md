---
title: "How it works"
description: "What the ak-parallel-workflows Claude Code plugin does, who it is for, its key features, how it works and its limits."
---

## What it does

`ak-parallel-workflows` is a Claude Code plugin. It ships six fan-out workflow scripts, three skills, and read-only health checks for workflow runs.

It spreads a big task across many agents. It checks their results, merges them in bounded batches, and reports stuck or failed agents.

The plugin repo is `parallel-workflows-agent-plugin`. The current version is 0.3.0. It is MIT licensed.

## Who it is for

- Claude Code users who run big multi-part tasks: many files, items, findings or research angles.
- People who want a ready-made pattern for review, audit, research, cleanup or fix loops with many agents.
- People who need to find out why a workflow run is slow or stuck.

## Key features

### Six workflows

Each runs as `/ak-parallel-workflows:<name>`.

| Command | What it does |
| --- | --- |
| `/ak-parallel-workflows:token-max` | Wide parallel work. Fast mode by default, with an opt-in thorough mode. |
| `/ak-parallel-workflows:review-diff` | One reviewer per changed file, skeptic checks, and a ranked P0 to P3 review. |
| `/ak-parallel-workflows:audit-repo` | Loop-until-dry, multi-angle repository audit with skeptic checks. |
| `/ak-parallel-workflows:fix-until-green` | Runs a check command and fans out per-file fixers until it passes or stops making progress. |
| `/ak-parallel-workflows:research-fanout` | Plans research angles, investigates them in parallel, and cross-checks claims against primary sources. |
| `/ak-parallel-workflows:cleanse` | Sweeps for dead code, unused exports, stale markers and duplication. Dry-run by default. |

### Three skills

| Skill | What it does |
| --- | --- |
| `fan-out-parallel-agents` | Helps choose between a Workflow, nested subagents or solo work, and sets the core fan-out rules. |
| `run-big-task-fast` | Claude picks it by itself for big multi-part tasks. It starts `ak-parallel-workflows:token-max` with the Workflow tool. |
| `find-stuck-workflows` | Read-only scan for idle agents, wait loops, `NULL_RESULT` entries and API error markers. |

### Health tools

- `workflow-watchdog.mjs` scans workflow journals and agent transcripts for stuck and waiting agents.
- `agent-stalls.mjs` shows the longest waits and the total wait time by tool.
- A background monitor, `workflow-log-tail`, streams new health findings when the `find-stuck-workflows` skill runs.

## How it works

### Shared helpers inlined into every workflow

Workflow scripts cannot call `import()`. So the shared code lives in `src/workflow-fragments/` and is copied into each workflow file by `npm run inline`:

- `retry-null.js`: model roles, null retries, an agent cap reserve and a circuit breaker.
- `dedupe.js`: exact-key dedup against everything seen, argument checks and grouping.
- `open-questions.js`: the `open_questions` and `rulings` contract, worker rules and the nested fan-out rule.
- `tree-merge.js`: bounded tree-merge.

### Null retries and the circuit breaker

An agent call can return `null` after an API failure or a user skip. The workflows retry a null up to 2 more times by default. Each retry asks the agent to wait about 30 seconds per attempt first. After 8 nulls in a row, retries pause until one agent succeeds. A thrown agent error is never retried.

### Skeptic votes

`review-diff`, `audit-repo` and `token-max` check each result with skeptics. A failed (null) skeptic is a missing vote, never a refute. A result is confirmed on a held majority and dropped on a refute majority. A split vote is marked `unverified`.

### Bounded tree-merge

Exact keys are deduped in plain code first. Large result sets then merge in batches of at most 60,000 characters on level 1 and 15,000 characters on levels 2 to 4. Merging stops after 4 levels. If merges fail, the digest is capped at 30,000 characters and the rest is returned in `unmerged`. Nothing is dropped.

### No mid-run questions

Workflows cannot ask the user anything while they run. Every structured worker returns `open_questions` and `rulings`. A ruling has the form `Ruling: <decision> - <why> - <cost if wrong>`. The lead asks the open questions once, after the run. Merge agents are the one exception: they return plain text and make no decisions.

### Model roles

The workflows use model aliases only: `default`, `opus`, `sonnet` and `haiku`. Raw model IDs are rejected.

| Role | Default model | Default effort | Default stall window |
| --- | --- | --- | --- |
| `discover` | `haiku` | session | session |
| `work` | session model | session | 1,200,000 ms (20 minutes) |
| `verify` | `opus` | `xhigh` | session |
| `judge` | `opus` | `xhigh` | session |
| `merge` | session model | session | session |

### No hidden failures

- Failed reviewers, auditors and investigators are named in the synthesis prompt and in the result.
- `review-diff` never approves when any review failed.
- `fix-until-green` reports `passed: false` when the final verifier returns null.
- `audit-repo` throws when no scope round was healthy, instead of reporting a clean audit.

## Limits

- One workflow run can use at most 1,000 agents. The skill advises keeping one run under about 900 and chaining a second run for the rest.
- One `pipeline()` or `parallel()` call takes at most 4,096 items.
- `workflow()` nests only one level.
- Workflows take no user input mid-run.
- Workflow scripts cannot use `import()`, `Date.now()`, `Math.random()` or argless `new Date()`.
- The monitor runs only in interactive user-scoped sessions. It does not start in `-p` headless runs or project-only scope.
- This repo ships the Claude Code plugin only. Outputs for other agents (OpenCode, agy, Codex, Kilo, Copilot CLI and skills-only tools) are planned for the marketplace `ak-gen` generator.
- Requires Claude Code 2.1.331 or later.

## Privacy

- The plugin code collects no personal data and makes no network calls.
- The health scripts read local workflow journals (`journal.jsonl`) and agent transcripts (`agent-*.jsonl`) under the Claude Code config folder.
- `workflow-watchdog.mjs` writes `report.json` and `watchdog.log` to `CLAUDE_PLUGIN_DATA`, or to `<OS temp dir>/ak-parallel-workflows`, or to the `--log-dir` you pass.
- Workflow agents run through Claude Code and use your session's tools and permissions.

## Credits

- The `Ruling:` log pattern is adapted from obra/superpowers.
- Skill routing by keyword, model-role tiers and the cleanse ideas were inspired by can1357/oh-my-pi.
- Multi-angle review and specialist verification ideas were informed by affaan-m/everything-claude-code.
