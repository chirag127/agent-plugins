# agent-plugins

Discovery catalog for eight authored `ak-*` Claude plugins, their generated agent formats, and two public native OMP extensions. Browse the [project catalog](https://agent-plugins.pages.dev/projects/).

## Claude marketplace install

```text
/plugin marketplace add chirag127/agent-plugins
/plugin install <name>@agent-plugins
```

| Plugin | Repo | What it does |
| --- | --- | --- |
| `ak-moa` | [moa-agent-plugin](https://github.com/chirag127/moa-agent-plugin) | Mixture of Agents: plan, critique, advise and debate across several models |
| `ak-auto-format` | [auto-format-agent-plugin](https://github.com/chirag127/auto-format-agent-plugin) | Async changed-line formatting |
| `ak-build-and-test` | [build-and-test-agent-plugin](https://github.com/chirag127/build-and-test-agent-plugin) | Build, debug and verify |
| `ak-code-navigation` | [code-navigation-agent-plugin](https://github.com/chirag127/code-navigation-agent-plugin) | Symbol navigation and debugging |
| `ak-memory-and-knowledge` | [memory-and-knowledge-agent-plugin](https://github.com/chirag127/memory-and-knowledge-agent-plugin) | Knowledge and memory workflows |
| `ak-parallel-workflows` | [parallel-workflows-agent-plugin](https://github.com/chirag127/parallel-workflows-agent-plugin) | Saved parallel orchestration |
| `ak-ui-clear-paper` | [ui-clear-paper-agent-plugin](https://github.com/chirag127/ui-clear-paper-agent-plugin) | Accessible Clear Paper UI guidance |
| `ak-web-research` | [web-research-agent-plugin](https://github.com/chirag127/web-research-agent-plugin) | Cited research and library documentation |

## Native OMP extensions

These entries are discovery links, **not Claude marketplace plugins or ak-gen targets**. The site keeps them in a separate Native OMP extensions group. Their source remains in the sibling `omp-extensions` checkout; no submodules, loader contracts or package IDs move.

| Package ID | Public source | Preserved source location |
| --- | --- | --- |
| `omp-live-text` | [omp-live-text](https://github.com/chirag127/omp-live-text) | `omp-extensions/extensions/live-text` |
| `omp-voice-coding-assistant` | [omp-live](https://github.com/chirag127/omp-live) | `omp-extensions/extensions/voice-coding-assistant` |

Both packages declare `main: ./index.ts` and `omp.extensions: ["./index.ts"]`. With the documented dependencies already installed, run `omp --extension ./index.ts` from the extension directory, or launch from your project with the absolute path to that entrypoint. Load each extension only once: never combine explicit loading and package registration. No npm publication is assumed. Follow each source README for OMP 19.8.6 / Bun 1.4.4+ setup and limits.

Live Text opens `/live-text` without controlling the live call. Voice's `/voice ui` opens controls without provider or audio startup; starting voice explicitly can disclose audio/context and incur provider charges. Public `OMP_LIVE_*` configuration names remain unchanged.

The authored catalog excludes local-only dynamic-workflows, gemini-cadence, third-party SEO and the DSH fork. Existing third-party marketplace re-listings are not authored projects and are unchanged.

## Other agents

Each `ak-*` plugin is written once, in Claude Code layout. The generator in [tools/generator](tools/generator/README.md) builds the other formats into the plugin's `dist/` folder:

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
