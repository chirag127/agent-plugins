---
title: "User guide"
description: "Step-by-step install, every option and environment variable, the command line, the MCP tools and worked examples."
---

## Requirements

- Node 24.2 or newer on your PATH. Node runs the TypeScript directly. There are no runtime dependencies.
- Claude Code 2.1.331 or newer.

## Install

1. Add the marketplace:

   ```text
   /plugin marketplace add chirag127/agent-plugins
   ```

2. Install the plugin:

   ```text
   /plugin install ak-memory-and-knowledge@agent-plugins
   ```

3. Optional: set the plugin options with `/plugin` or `/config`. All are empty by default, and the plugin works without them.

## Options

| Option | Effect when empty | Effect when set |
| --- | --- | --- |
| `gemini_memory_cli` | The Gemini store is off. Every tool says so. | Path to a Gemini memory-cli script that `node` runs. Facts and searches also go to Gemini. |
| `auto_memory_dir` | Uses `~/.claude/projects/<project>/memory`. | Uses that folder for Claude Code auto-memory. |
| `okf_dir` | Uses `okf/` in the project. | Uses that folder as the OKF bundle. Dream lessons live in its `dream/` folder. |

Paths may start with `~/`. Relative paths resolve against the project folder. A value that still holds an unfilled `${...}` placeholder counts as empty.

### Environment variables

None are required. Claude Code sets `CLAUDE_PLUGIN_DATA` and `CLAUDE_PROJECT_DIR` itself. Do not set them by hand.

| Variable | Effect |
| --- | --- |
| `AK_MK_DATA` | Overrides the data folder. Used in tests. |
| `AK_MK_NO_DETACH` | Set to `1` to run the SessionEnd lesson worker in the same process. Used in tests. |
| `AK_MK_GEMINI_CLI` | Overrides the Gemini memory CLI for the MCP server. |
| `AK_MK_AUTO_MEMORY_DIR` | Overrides the auto-memory folder for the MCP server. |
| `AK_MK_OKF_DIR` | Overrides the OKF bundle for the MCP server. |

The order is: command-line flags first, then these variables, then the plugin options, then the defaults.

## Everyday use

Most of the time you talk to the agent, and the skills run the commands.

- Say "remember this" or state a lasting rule. The `save-and-recall-memory` skill saves it.
- Ask what was decided or done before. The `recall-past-work` skill searches every store.
- After a compaction, say "resume" or "continue where we left off". The `save-and-resume-session` skill prints the last snapshot.
- Say "save the session" to write a handoff note.
- Ask the agent to "dream" to run the dream pass over finished sessions.
- Ask for an audit of the `okf/` bundle to run `audit-knowledge-notes`.

The hooks run by themselves. You do not need to start them.

## The command line

Everything runs through one script:

```text
node "${CLAUDE_PLUGIN_ROOT}/src/cli.ts" <command> [options]
```

Run it with no command to print the list.

### Store flags

Every command takes these flags. The Bash tool does not export plugin variables, so the skills pass them on each call. An empty value falls back to the default.

| Flag | Meaning |
| --- | --- |
| `--data <dir>` | The plugin data folder. |
| `--project <dir>` | The project folder. |
| `--okf <dir>` | The OKF bundle. |
| `--auto-memory <dir>` | The auto-memory folder. |
| `--gemini <cli>` | The Gemini memory CLI script. |

### Write commands

- `remember --type <preference|correction|decision|work|note|lesson> --text "<fact>"`: save one typed fact. Optional flags: `--title`, `--why` (reason for a decision), `--replaces "<old fact>"`, `--topic` and `--note` (for lessons), `--session <id>`.
- `queue --category <preference|decision|correction|work|note> --text "<fact>"`: add a fact to the fact queue only. Optional: `--replaces`, `--session`.
- `list [--category <c>]`: list the fact queue.
- `scrub --file <note.md>`: run the privacy filter on a note in place. Repeat `--file` for more notes.

### Where each fact type goes

| Type | Stores |
| --- | --- |
| `preference` | Auto-memory (`user`), the fact queue, Gemini |
| `correction` | Auto-memory (`feedback`), the fact queue, Gemini |
| `decision` | The OKF decision note (auto-memory `project` when there is no bundle), the fact queue, Gemini |
| `work` | The fact queue, Gemini |
| `note` | Auto-memory (`reference`), the fact queue, Gemini |
| `lesson` | A dated dream lesson note |

### Read commands

- `search --query "<words>" [--limit 10] [--sources okf,dream,memory,queue,session,spool,gemini]`
- `timeline --id <id>` or `timeline --query "<words>"`, with `[--before 3] [--after 3]`
- `get --ids <id,id>`
- `recall [--session <id>]`: asks Gemini itself.

### Session commands

- `session resume [--session <id>] [--cwd <dir>]`: print the newest snapshot and handoff note. With no state for this session, it uses the newest session that ran in the same folder.
- `session save --session <id> --cwd <dir> [--file <path>]`: save a handoff note from a file or from stdin.
- `session list`: list saved sessions, newest first.
- `session prune [--days 14]`: remove sessions and spool files not touched for that many days.

### Lesson commands

- `lesson list [--status pending]`: list lesson candidates.
- `lesson set --id <id> --status <pending|absorbed|dropped> [--note <text>]`: record triage.
- `lesson gate --id <id> --result <aggregate-result.json> --log <okf/decisions.md> [--case <name>] [--threshold 0.8] [--min-delta 0.1] [--target <what was drafted>]`: promote or drop a lesson on eval evidence.
- `lesson scan --transcript <file.jsonl> [--session <id>] [--cwd <dir>]`: find candidates in a transcript by hand.

### Dream commands

- `dream sessions [--all]`: sessions the dream pass has not read yet.
- `dream input --session <id> [--transcript <file>]`: compact events of one session, with the transcript as a fallback.
- `dream done --session <id>`: mark the session as read.

## MCP tools

The tool names start with `mcp__plugin_ak-memory-and-knowledge_memory__`.

| Tool | Inputs |
| --- | --- |
| `memory_search` | `query` (required), `limit` (1 to 50, default 10, per store), `sources` (list of stores). |
| `memory_timeline` | `id` from a search, or `query` to use its top hit. `before` and `after` (0 to 20, default 3). |
| `memory_get` | `ids` (1 to 20). |
| `memory_recall_remote` | Optional `session`. |

Use them in that order. Call `memory_recall_remote` only when the local search found nothing useful.

## Audit options

The `audit-knowledge-notes` skill runs:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/audit.ts" <repo-root>
```

| Option | Effect |
| --- | --- |
| `--json` | Print the result as JSON. |
| `--strict` | Exit 1 on warnings too. Use it in CI. |
| `--okf-dir <dir>` | Bundle folder. Default `okf`. |
| `--max-module-kb <n>` | Size limit for instruction modules. Default 7. |
| `--max-description <n>` | Skill description limit in characters. Default 300. |
| `--max-agents-lines <n>` | Line limit for `AGENTS.md` and `CLAUDE.md`. Default 300. |
| `--today <YYYY-MM-DD>` | Date used for `stale_after` checks. |
| `--ignore <path>` | Skip a folder. Repeatable. |

Exit codes: 0 clean, 1 errors (or warnings with `--strict`), 2 usage error.

## Gemini memory CLI contract

If you set `gemini_memory_cli`, the script must answer these commands with JSON on stdout.

| Command | Prints |
| --- | --- |
| `queue --category <c> --text "..." [--replaces "..."] [--session ID]` | `{"queued":true,"pending":N,"id":"..."}`, or `{"queued":false,"duplicate":true,...}` when Gemini already holds the fact |
| `search --query q [--limit n]` | `{"results":[{id,category,text,date,source,status}]}` |
| `get --ids a,b` | the same shape |
| `timeline --id x` | the same shape |
| `recall [--session ID]` | `{"hookSpecificOutput":{"additionalContext":"..."}}` or `{}` |

`search`, `get` and `timeline` read the CLI's local store. Only `recall` asks Gemini itself. An `{"error":"..."}` reply or a non-zero exit is reported, never swallowed.

## Examples

Save a preference:

```text
node "${CLAUDE_PLUGIN_ROOT}/src/cli.ts" remember --type preference --text "Prefers pnpm over npm in new projects." --data "${CLAUDE_PLUGIN_DATA}" --project "${CLAUDE_PROJECT_DIR}"
```

Save a decision with a reason:

```text
node "${CLAUDE_PLUGIN_ROOT}/src/cli.ts" remember --type decision --text "Chose MIT for all public plugins (2026-12-08)." --why "Simple and permissive." --data "${CLAUDE_PLUGIN_DATA}" --project "${CLAUDE_PROJECT_DIR}"
```

Save a handoff note:

```text
node "${CLAUDE_PLUGIN_ROOT}/src/cli.ts" session save --data "${CLAUDE_PLUGIN_DATA}" --session "${CLAUDE_SESSION_ID}" --cwd "${CLAUDE_PROJECT_DIR}" <<'EOF'
Goal: <one line>
Done: <what is finished and verified>
Open: <what is left, with file paths>
Next step: <the very next action>
EOF
```

Search only OKF notes and dream lessons:

```text
node "${CLAUDE_PLUGIN_ROOT}/src/cli.ts" search --query "release checklist" --sources okf,dream --data "${CLAUDE_PLUGIN_DATA}" --project "${CLAUDE_PROJECT_DIR}"
```

Gate a lesson after an eval run:

```text
claude plugin eval <plugin-dir> --case <case> --threshold 0.8 --json out.json
node "${CLAUDE_PLUGIN_ROOT}/src/cli.ts" lesson gate --data "${CLAUDE_PLUGIN_DATA}" --id <id> --case <case> --result out.json --target "<skill or note path>" --log <repo>/okf/decisions.md
```

## Keyboard shortcuts

The plugin has no keyboard shortcuts of its own.
