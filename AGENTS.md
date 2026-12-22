# agent-plugins: agent instructions

This repo is the `agent-plugins` marketplace. Each plugin is a git submodule under `plugins/`. The repo also holds the multi-target generator (`tools/generator/`) and the CI gates (`ci/`).

Read [repository knowledge](./okf/index.md) and [workspace rules](C:/ws/AGENTS.md).
Each plugin owns its leaf knowledge. This umbrella owns shared generation, catalog,
and marketplace policy. When publication is requested, commit and push child changes
before updating the umbrella gitlink.

## Rules

- The repo is public. Never commit keys, tokens, user home paths or private host names. Run the sanitizer before every push.
- Add or remove plugins with `git submodule add` and `git submodule deinit` plus `git rm`. Never edit `.gitmodules` by hand.
- Never edit a plugin's `dist/` by hand. Run the generator.
- Every hook stays `async: true`.
- Code is TypeScript run natively by Node 24.2 or later. No build step.

## Commands

| Job | Command |
| --- | --- |
| Install | `npm install` |
| Typecheck | `npm run typecheck` |
| Lint | `npm run lint` |
| Test | `npm test` |
| Generate one plugin | `npm run gen -- gen plugins/<repo>` |
| Generate all plugins | `npm run gen -- all` |
| Install OpenCode output into a project | `npm run gen -- install --project <dir> --all --exclude <name,...> [--with-mcp]` |
| Validate | `npm run ci:validate` |
| Evals | `npm run ci:eval -- --threshold 0.8` |
| Regen check | `npm run ci:regen` |
| Sanitizer | `npm run ci:sanitize -- --history --deny <file outside the repo>` |

## Healthy output

```text
$ npm run typecheck
> tsc --noEmit
(no output, exit 0)

$ npm run lint
> biome check tools ci
Checked 26 files in 20ms. No fixes applied.

$ npm test
ℹ tests 35
ℹ pass 35
ℹ fail 0

$ npm run ci:sanitize
VERDICT: PASS (...; scanned N files, 0 binary/empty, 0 finding(s))
```

## Layout

```text
.claude-plugin/marketplace.json   marketplace catalog
plugins/                          one submodule per plugin
tools/generator/                  ak-gen: src/, tests/, capability-matrix.json
ci/                               validate-all, eval-all, regen-check, sanitize-gate, tests/
```
