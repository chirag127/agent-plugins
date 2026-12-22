---
type: Policy
title: agent-plugins knowledge
description: Notes for the ak-* marketplace, its multi-target generator and its CI gates.
tags: [marketplace, generator, ci, plugins]
license: MIT
generated: { by: "omp/gemini-4-carbon", at: "2026-12-22T20:00:00Z" }
---

# agent-plugins knowledge

- Generator design and targets: [tools/generator/README.md](../tools/generator/README.md).
- What each target can express, with VERIFIED, LIKELY and GUESS tags: [capability-matrix.json](../tools/generator/capability-matrix.json).
- Commands and healthy output: [AGENTS.md](../AGENTS.md).

## Decisions (2026-12-09)

- One source per plugin, in Claude Code layout. Other formats are generated into `dist/` and committed.
- Tiers: full (OpenCode, agy), core (Codex, Kilo, Copilot CLI), skills only (`~/.agents/skills`).
- The agy output was checked with `agy plugin validate --strict`. Other formats were checked against official docs and source; unverified parts are tagged GUESS.
- Hooks stay async. Setting values never ship; they become environment variable references.

## Decisions (2026-12-10)

- The OpenCode target follows the V2 layout (OpenCode 2.5.1): agent `permissions` rules with the actions `edit`, `shell` and `subagent`; V2 tool names (`shell`, `edit`, `write`, `patch`) and input fields (`path`, `oldString`) are mapped back to Claude names in the hook plugin. Sources: opencode.ai docs `agents`, `permissions`, `tools`, `commands`, `build/plugins/server` (checked 2026-12-10).
- Each skill also gets a `.opencode/commands/<id>.md` command, because OpenCode 2.5.1 does not list skills as slash commands.
- `ak-gen install --project <dir>` writes into the project `.opencode/` folder, not the global config folder, so a workspace clone carries the plugins. It refuses duplicate skill IDs across the folders OpenCode reads.
- Verified: `opencode debug agents` (Rune build and npm 2.5.1) lists every generated agent with its permissions, and `opencode plugin list` lists the generated hook plugins.
