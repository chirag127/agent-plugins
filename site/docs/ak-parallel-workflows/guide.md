---
title: "User guide"
description: "Install ak-parallel-workflows, run each workflow with every argument and its effect, and use the health scripts."
---

## Install

1. In Claude Code, add the marketplace:

   ```text
   /plugin marketplace add chirag127/agent-plugins
   ```

2. Install the plugin:

   ```text
   /plugin install ak-parallel-workflows@agent-plugins
   ```

3. Check the version. You need Claude Code 2.1.331 or later. Node.js 23.6 or later is needed for local development and the health scripts.

You do not need a `.env` file.

## Start a workflow

Each workflow runs as a command, for example `/ak-parallel-workflows:token-max`.

From the Workflow tool, use the namespaced name:

```js
Workflow({
  name: 'ak-parallel-workflows:token-max',
  args: {
    task: 'What to do for each item, in full sentences',
    items: ['src/a.ts', 'src/b.ts'],
  },
});
```

Give a complete brief in `task` or `question`. The agents do not see your conversation.

## Arguments every workflow accepts

| Argument | Default | Effect |
| --- | --- | --- |
| `retries` | 2 (0 to 5) | Extra attempts for each agent call that returns null. |
| `models` | none | Maps a role (`discover`, `work`, `verify`, `judge`, `merge`) to `default`, `opus`, `sonnet`, `haiku` or `inherit`. Any other value throws. `inherit` sends no model. |
| `agentTypes` | none | Maps a role to an agent type name, for example `{ "verify": "ak-build-and-test:verifier" }`. |
| `stallMs` | 1,200,000 | Stall window in ms for work agents. Must be 60,000 to 7,200,000. |

To run verify and judge on the session model instead of `opus`, pass `{"models": {"verify": "default", "judge": "default"}}`.

Number arguments accept integers or numeric strings. An out-of-range value throws an error. It never falls back silently.

## token-max

Wide parallel work for any big multi-part task. Phases: Discover, Work, Verify, Fix, Critic, Merge, Synthesize.

| Argument | Default | Effect |
| --- | --- | --- |
| `task` | required | What to do, per item or overall. |
| `items` | omitted | A known work list. Omit it for loop-until-dry discovery. An empty list does nothing. Non-string items are turned into JSON text. |
| `lenses` | `correctness`, `completeness`, `reproduce` | Angles for finders, skeptics and critics. Up to 50. |
| `skeptics` | 1 (1 to 50) | Skeptic seats per item. |
| `rounds` | 1 (1 to 20) | Healthy empty discovery rounds in a row before discovery stops. |
| `maxRounds` | 10 (1 to 100) | Hard cap on discovery rounds. |
| `fixRounds` | 1 (0 to 5) | Fix and re-verify rounds per item. |
| `criticRounds` | 0 (0 to 5) | Extra work rounds driven by critic findings, after the first critic pass. |

Fast mode is the default. For thorough mode, pass:

```js
args: { task, items, skeptics: 3, fixRounds: 2, criticRounds: 2, rounds: 2 }
```

Use thorough mode when you ask for it, or when the task touches security, data loss or a public release.

Each item ends with one status: `confirmed`, `fixed`, `fixed-unverified`, `confirmed-unfixed`, `refuted` or `unverified`.

The result holds `counts`, `results`, `critic`, `synthesis`, `droppedItems`, `unmerged`, `failedCalls`, `discoveryFailed`, `stopReason`, `agentsUsed`, `open_questions` and `rulings`.

## review-diff

Reviews changed files, one reviewer per file.

| Argument | Default | Effect |
| --- | --- | --- |
| `base` | none | Git base ref. Without it, the scope agent uses `git status --porcelain` and `git diff --name-only HEAD`. |
| `files` | none | An explicit file list. Skips git diff discovery. Up to 4,096. |
| `focus` | none | An extra review goal or spec summary. |
| `lenses` | `correctness`, `security`, `maintainability` | Review lenses. Up to 10. |
| `skeptics` | 3 (1 to 10) | Skeptics per finding. Their lenses are `refute`, `reproduce` and `edge-case`. |

Findings are ranked P0 to P3. The verdict is `request-changes` for any P0 or P1, `comment` for only P2 or P3, and `approve` only when nothing was found and every file was reviewed. An `approve` is changed to `comment` if any file was unreviewed or any call failed.

The result holds `files`, `confirmed`, `unverified`, `unreviewed`, `approveBlocked`, `droppedCount`, `unmerged`, `report` and `failedCalls`.

## audit-repo

Audits the repository for a question you give.

| Argument | Default | Effect |
| --- | --- | --- |
| `question` | required | What to audit for. |
| `paths` | none | Files or directories to audit. Omit to discover them. |
| `lenses` | `structure`, `data-flow`, `error-handling`, `security` | Search angles for discovery. Up to 20. |
| `skeptics` | 3 (1 to 10) | Skeptics per finding. |
| `rounds` | 2 (1 to 10) | Dry discovery rounds in a row before stopping. |
| `maxRounds` | 6 (1 to 20) | Cap on discovery rounds. |

Findings have a severity of `high`, `medium` or `low`. The result holds `targets`, `confirmed`, `unverified`, `unaudited`, `droppedCount`, `unmerged` and `report` with `summary`, `actions` and `gaps`.

## fix-until-green

Runs a check command, fixes failures per file in parallel, and repeats.

| Argument | Default | Effect |
| --- | --- | --- |
| `check` | required | Shell command that exits 0 when green, for example `npm test`. |
| `goal` | none | Extra context about what must stay true. |
| `maxRounds` | 6 (1 to 20) | Cap on fix rounds. |
| `staleLimit` | 2 (1 to 5) | Rounds in a row with no progress before stopping. |

A round makes no progress when the failure set is the same or the failure count does not drop. Each fixer owns one file and must not weaken tests, types or lint rules. A final verifier runs the check again and inspects `git diff`.

`passed` is true only when the verifier confirms green and no weakened tests. The result also holds `verified`, `lastCheckPassed`, `stopReason`, `rounds`, `history`, `remaining` and `failedCalls`.

## research-fanout

Researches a question from several angles.

| Argument | Default | Effect |
| --- | --- | --- |
| `question` | required | The research question. |
| `angles` | none | Explicit angles. Up to 20. Omit to plan 4 to 6 angles automatically. |
| `skeptics` | 3 (1 to 10) | Verifiers per claim. Their lenses are `primary-source`, `counter-evidence` and `version-and-limits`. |

Each claim is tagged `VERIFIED` on a confirm majority, dropped on a refute majority, and otherwise kept as unverified. The result holds `angles`, `confirmedCount`, `unverifiedCount`, `refutedCount`, `failedAngles`, `unmerged` and `report` with `answer`, `keyFindings`, `uncertainties` and `sources`.

## cleanse

Finds cleanup candidates. It edits nothing unless you pass `apply: true`.

| Argument | Default | Effect |
| --- | --- | --- |
| `paths` | `.` (whole repo) | Directories or files to scan. Up to 100. |
| `categories` | `dead-code`, `unused-exports`, `stale-markers`, `duplication` | Cleanup lenses. Up to 12. |
| `apply` | false | When true, edits the verified items, one agent per file. |
| `check` | none | A command to run after the edits, for example `npm test`. Runs only with `apply: true`. |
| `skeptics` | 3 (1 to 10) | Skeptics per candidate. Their lenses are `call-sites-and-tests`, `dynamic-or-public-api` and `side-effects`. |

A candidate is applied only when a majority of skeptics say it is safe. The result holds `confirmed`, `unverified`, `rejectedCount`, `edits`, `checkResult`, `synthesis` and `rulings`.

## Check workflow health

Invoke the `find-stuck-workflows` skill, or run the scripts yourself.

### workflow-watchdog.mjs

```bash
node "${CLAUDE_SKILL_DIR}/scripts/workflow-watchdog.mjs" --once --minutes 15 --log-dir "${CLAUDE_PLUGIN_DATA}"
```

| Option | Default | Effect |
| --- | --- | --- |
| `--once` | off | Prints one report and writes `report.json` and `watchdog.log`. |
| `--tail` | off | Rescans every `--interval` seconds and prints only new findings, one line each. The monitor uses this. |
| `--minutes` | 15 (1 to 1,440) | Idle minutes before an open agent is flagged `STUCK`. |
| `--hours` | 48 (1 to 720) | Only scans run folders changed in this many hours. |
| `--interval` | 60 (5 to 3,600) | Seconds between scans in `--tail` mode. |
| `--root` | `<config dir>/projects` | The projects folder to scan. The config dir is `CLAUDE_CONFIG_DIR`, else `~/.claude`. |
| `--log-dir` | `CLAUDE_PLUGIN_DATA`, else `<tmp>/ak-parallel-workflows` | Where report and log files go. |

Finding codes:

- `STUCK`: an open agent idle longer than `--minutes`.
- `WAITING`: an agent parked on a `sleep`, `until` or `while true` loop, a background shell, `Monitor` or `TaskOutput`.
- `NULL_RESULT`: a journal result that is null or empty.

The summary line also counts error markers: `ECONNREFUSED`, `429`, `overloaded`, `timed out` and `API Error`.

### agent-stalls.mjs

```bash
node "${CLAUDE_SKILL_DIR}/scripts/agent-stalls.mjs" [<session subagents folder>]
```

With no path, it reads the most recently changed session under the projects folder. It prints:

- Error marker counts.
- The 25 longest single waits and the tool call each agent waited on.
- Total seconds in waits of 60 seconds or longer, grouped by tool.
- The longest-running agents in minutes.

## Keyboard shortcut

To stop a `STUCK` agent, open `/workflows` in Claude Code and press `x`. Then fix its input and relaunch the run so cached agents replay.

## Develop locally

```bash
npm install
npm run inline
npm run typecheck
npm run lint
npm test
claude plugin validate .
```

- Edit shared code in `src/workflow-fragments/`, then run `npm run inline`. Do not edit the block between `// ak:begin` and `// ak:end` by hand.
- `npm run build` checks that the inlined blocks are up to date and runs the typecheck.
- Set `PRIVATE_PATTERNS_FILE` to a file outside the repo with one regular expression per line to run the private string scan. Without it, that one test is skipped.
