---
okf_version: "0.3"
type: Reference
title: agent-plugins knowledge
description: Notes for the ak-* marketplace, its multi-target generator and its CI gates.
tags: [marketplace, generator, ci, plugins]
license: MIT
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
