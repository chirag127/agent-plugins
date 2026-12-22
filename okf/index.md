---
okf_version: "0.3"
title: agent-plugins knowledge
description: Knowledge for the agent plugin marketplace, shared generator, catalog, and CI gates.
license: MIT
---

# agent-plugins knowledge

This umbrella owns marketplace policy, shared generation, CI, and the combined
catalog. Each plugin owns its implementation, commands, decisions, and review
lessons in its child bundle. When publication is requested, commit and push child
changes before updating the umbrella gitlink.

## Shared knowledge

- [Generator decisions](decisions.md): source layout, target tiers, and OpenCode installation.
- [Marketplace policy](marketplace-policy.md): re-listing, vetting, hooks, and ak-gen boundaries.
- [Generator manual](../tools/generator/README.md): generation and installation commands.
- [Capability matrix](../tools/generator/capability-matrix.json): target support and evidence labels.
- [Repository instructions](../AGENTS.md): commands and always-loaded rules.

## Child bundles

- [Mixture of Agents](../plugins/moa-agent-plugin/okf/index.md)
- [Build and test](../plugins/build-and-test-agent-plugin/okf/index.md)
- [Auto-format](../plugins/auto-format-agent-plugin/okf/index.md)
- [Code navigation](../plugins/code-navigation-agent-plugin/okf/index.md)
- [Memory and knowledge](../plugins/memory-and-knowledge-agent-plugin/okf/index.md)
- [Parallel workflows](../plugins/parallel-workflows-agent-plugin/okf/index.md)
- [Clear Paper UI](../plugins/ui-clear-paper-agent-plugin/okf/index.md)
- [Web research](../plugins/web-research-agent-plugin/okf/index.md)
