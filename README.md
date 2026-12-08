# agent-plugins

Marketplace of `ak-*` plugins for Claude Code and other coding agents.

## Install

```text
/plugin marketplace add chirag127/agent-plugins
/plugin install <name>@agent-plugins
```

| Plugin | Repo | What it does |
| --- | --- | --- |
| `ak-moa` | [moa-agent-plugin](https://github.com/chirag127/moa-agent-plugin) | Mixture of Agents: plan, critique, advise and debate across several models |

## Other agents

Each plugin is written once, in Claude Code layout. The generator in [tools/generator](tools/generator/README.md) builds the other formats into the plugin's `dist/` folder:

- Full: OpenCode and Antigravity CLI (`agy`) get skills, agents, MCP servers and async hooks.
- Core: Codex, Kilo and Copilot CLI get skills, MCP servers and an `AGENTS.md` fragment.
- Skills only: Cursor, Hermes, Kiro, Qoder and others copy `dist/skills` into `~/.agents/skills`.

What a target cannot express is logged in `capability-matrix.json`.

## CI gates

| Script | What it checks |
| --- | --- |
| `ci/validate-all.ts` | `claude plugin validate --strict` on the marketplace and every plugin, plus skill, agent and async-hook rules, plus `agy plugin validate --strict` on `dist/agy` |
| `ci/eval-all.ts` | `claude plugin eval --threshold` on every plugin with an eval suite |
| `ci/regen-check.ts` | fails when committed `dist/` or the capability matrix differ from a fresh run |
| `ci/sanitize-gate.ts` | secrets, personal data, private paths and dangerous files before a public push |

See [AGENTS.md](AGENTS.md) for the build, test and lint commands.

MIT licensed.
