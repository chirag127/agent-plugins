# ak-gen: one source, many agents

ak-gen reads one plugin in Claude Code layout. It builds one neutral model. It then writes a folder for each other agent under the plugin's `dist/`.

Never edit `dist/` by hand. Run the generator again instead. CI fails when `dist/` is out of date.

## Run it

```text
node tools/generator/src/cli.ts gen plugins/<repo>          # write dist/ for one plugin
node tools/generator/src/cli.ts gen plugins/<repo> --check  # exit 1 when dist/ is stale
node tools/generator/src/cli.ts all                         # every plugin under plugins/
node tools/generator/src/cli.ts matrix                      # rewrite capability-matrix.json
```

## Install into an OpenCode project

```text
node tools/generator/src/cli.ts install --project <dir> plugins/<repo> [plugins/<repo> ...]
node tools/generator/src/cli.ts install --project <dir> --all --exclude ak-ui-clear-paper
node tools/generator/src/cli.ts install --project <dir> --all --with-mcp
```

`install` generates the OpenCode target in memory and writes it into `<dir>/.opencode/`, not the global config folder, so the files travel with the project repo:

- `agents/<id>.md`, `commands/<skill-id>.md`, `plugins/<plugin>.js` and `skills/<id>/`.
- `ak/<plugin>/` holds hook scripts, MCP server sources and `.ak-installed.json`, the list of files the plugin owns.
- `ak-data/<plugin>/` is the hook and MCP data folder. A `.opencode/.gitignore` entry keeps it out of git.

Relative `.opencode/...` paths in Markdown and JSON become absolute paths under `<dir>`, so agents and skills work from any subfolder. The hook plugin finds its own folder at run time.

Safety rules:

- It refuses to run when a skill ID is already in `.claude/skills`, `.agents/skills`, `~/.claude/skills`, `~/.agents/skills` or `~/.config/opencode/skills`. OpenCode reads all of them, and a duplicate ID would shadow one copy.
- It refuses to overwrite a file it did not install, and two plugins may not ship the same agent, command, plugin or skill ID.
- A reinstall removes files the plugin no longer ships.
- MCP servers are merged into `<dir>/.opencode/opencode.json` only with `--with-mcp`. Without it, each server and each needed environment variable is printed as a `register` line.

Options: `--targets opencode,agy` limits the targets. `--strict-async` fails on any hook that is not `async: true`. Without it, such a hook is set to async and a warning is printed.

## Targets

| Target                | Tier   | Output                                                                                                       | Format status                                   |
| --------------------- | ------ | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| Claude Code           | source | the plugin itself                                                                                            | VERIFIED                                        |
| OpenCode 2.x          | full   | `.opencode/skills`, `.opencode/agents`, `.opencode/commands`, `.opencode/plugins/<name>.js`, `opencode.json` | LIKELY; loaded by `opencode debug agents` 2.5.1 |
| Antigravity CLI (agy) | full   | `plugin.json`, `skills/`, `agents/`, `rules/AGENTS.md`, `hooks.json`, `mcp_config.json`                      | VERIFIED with `agy plugin validate --strict`    |
| Codex                 | core   | `.codex-plugin/plugin.json`, `skills/`, `.mcp.json`, `AGENTS.fragment.md`                                    | LIKELY                                          |
| Kilo                  | core   | `.kilo/skills`, `.kilo/kilo.json`, `AGENTS.fragment.md`                                                      | LIKELY                                          |
| Copilot CLI           | core   | `plugin.json`, `skills/`, `.mcp.json`, `AGENTS.fragment.md`                                                  | LIKELY                                          |
| Skills only           | skills | `<skill>/SKILL.md` folders for `~/.agents/skills` (Cursor, Hermes, Kiro, Qoder)                              | VERIFIED                                        |

`capability-matrix.json` says what each target can express, with a VERIFIED, LIKELY or GUESS tag and a source link. Each plugin also gets `dist/capability-matrix.json`. It lists every part a target could not take, and why.

## Rules the generator keeps

- Every hook stays async. Targets with no async hook model drop the hook and log it.
- `${CLAUDE_PLUGIN_ROOT}` and `${CLAUDE_PLUGIN_DATA}` map to each target's own root and data paths.
- `${user_config.KEY}` becomes an environment variable reference, such as `AK_MOA_BASE_URL`. A setting value is never written.
- A sensitive `userConfig` option with a default is an error.
- Before anything is written, all output is scanned for keys, tokens and user home paths. A match stops the run.

## Workflow fragments

Claude Code workflows cannot use `import()`. Put shared code in `src/fragments/` and import it from `src/workflows/<name>.js`. The generator writes `workflows/<name>.js` with the fragment inlined between `// @inline-begin` and `// @inline-end` markers. A `// @inline <path>` line in a file under `workflows/` works too. Running it again gives the same file.

## Layout

```text
src/read/      parse plugin.json, skills, agents, hooks, .mcp.json, .lsp.json, workflows
src/model/     build the neutral model and enforce the async and secret rules
src/inline/    inline workflow fragments
src/emit/      one emitter per target
tests/         node:test suites and the sample-plugin fixture with its golden dist/
```
