---
type: Policy
title: Marketplace and generator policy
description: Rules for third-party plugin selection, re-listing, vetting, installation, and generated targets.
tags: [plugins, marketplace, security, generator]
generated: { by: "omp/gemini-4-carbon", at: "2026-12-22T20:00:00Z" }
sources:
  - id: policy
    resource: "Workspace plugin-management policy dated 2026-12-09, recorded in C:/ws/okf/rules/plugin-management.md"
    title: Plugin management decisions
  - id: generator
    resource: "Repository tools/generator/README.md and AGENTS.md"
    title: ak-gen source and safety rules
---

# Marketplace and generator policy

The umbrella owns the marketplace catalog, generator, CI gates, and family-wide
integration rules. Each `plugins/<name>/okf/index.md` owns its plugin's
implementation, decisions, commands, and review lessons.

## Third-party plugins

- Prefer upstream as-is, then re-list, then fork; an own plugin is last.
- For hook-only changes, re-list upstream in `.claude-plugin/marketplace.json`
  with `strict: true` and hook overrides. The recorded 2026-12-09 check on
  Claude Code 2.1.340 included auto-discovered `hooks/hooks.json` overrides.
- Fork only for code changes. Keep only the default branch in the workspace
  fork checkout, merge own fixes there, and open the upstream PR at the same
  time. Point the marketplace entry at the fork and keep syncing it afterward.
- Names must not start with `claude-`, `anthropic-`, or `cc-plugin-`.
- Before installation, inspect source and run `osv-scanner` and `betterleaks`
  from `%LOCALAPPDATA%/sec-tools`, read-only. Do not run copy installers such as
  `install.sh` or `install.ps1`; use `claude plugin install` at user scope.
- Auto-update plugins. Keep one plugin per job and no duplicate skill or agent
  names. Disable whole plugins with `enabledPlugins: false`; use narrow,
  commented deny rules for individual skills or MCP tools.
- Telemetry, model pins, bundled MCP servers, and marketplace dependencies were
  explicitly allowed. The recorded skill-listing budget fraction is 0.05.
- The policy calls for weekly effective-hook checks and monthly usage review;
  those schedules are recorded policy, not evidence they ran today.[^policy]

## Hooks and ak-gen

Third-party blocking guards on paid or remote MCP tools must stay synchronous;
async hooks cannot block. Remove guards on hot local tools and make other hooks
async. That installation policy does not override this generator's stricter
contract: all generated own-plugin hooks are async. Targets without an async
model drop the hook and report it.[^policy][^generator]

Use one Claude Code-layout source per own plugin. Never edit `dist/` by hand.
`ak-gen` parses a neutral model and emits target folders; its capability matrix
records VERIFIED, LIKELY, and GUESS distinctions. Use `npm run gen -- gen
plugins/<repo>` or `npm run gen -- all` to regenerate.[^generator]

`ak-gen install --project <dir>` writes project-local `.opencode/` output. It
rejects duplicate IDs and unowned-file overwrites, removes obsolete owned files
on reinstall, and merges MCP entries only with `--with-mcp`. User settings become
environment variable references; sensitive defaults are errors. Output is
scanned for secrets and personal paths before writing.[^generator]

When publication is requested, commit and push a plugin's changes before the
umbrella gitlink update. Keep catalog and generator changes in this umbrella.

[^policy]: Read-only workspace plugin-management policy; historical checks are not new verification.
[^generator]: Repository generator README and agent instructions.
