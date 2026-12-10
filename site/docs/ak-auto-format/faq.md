---
title: "Frequently asked questions"
description: "Answers to common questions about ak-auto-format, taken from its code and docs."
---

## Does the hook slow down Claude?

No. The hook is `async: true`, so it runs in the background and never blocks a turn. It stops itself after about 15 seconds.

## Why was my tracked file not formatted?

Tracked files get only their edited lines formatted, and only with a tool that has a range mode. Those tools are ruff, black and prettier. A tracked file is left alone when:

- Its tool has no range mode (biome, dprint, gofmt, rustfmt, shfmt, markdownlint-cli2, taplo).
- Claude used `Write`, which replaces the whole file.
- The edit only removed lines.
- The hook could not find the edited text in the file exactly once.
- There were more than 12 edited ranges.
- The repo has no formatter config. The default style never touches tracked files.

## Why does it not format the whole tracked file?

Whole-file formatting of a tracked file would add unrelated lines to your diff. Formatters also widen a range to the enclosing statement. So the hook drops any range result that changes a line outside the edit.

## Will it reformat code in my forks or vendored folders?

No. Files below a folder named `fork` or `external` are skipped by default, before any config lookup or tool start. `node_modules` and `.git` paths are always skipped. You can change the folder names with `skip_dirs`.

## Does it use my repo's formatter settings?

Yes. It looks for the repo's own config from the file's folder up to the git root. Examples are `biome.json`, a prettier config, `dprint.json`, `ruff.toml`, `pyproject.toml`, `rustfmt.toml`, `.editorconfig`, a markdownlint config and `taplo.toml`. The repo's config wins over the built-in style.

## Are gitignored files formatted?

No. Untracked files that git ignores are never formatted, not even with the repo's own tool. They are often build output.

## Does it run lint autofixes?

No. It only formats. ShellCheck runs on shell files, but its output is a note only. markdownlint-cli2 runs with `--fix` on Markdown, because that is how it formats.

## Do I have to install the formatters?

Yes. The formatters are not bundled. A missing formatter is skipped with no error.

## Does it send my code anywhere?

No. The plugin code makes no HTTP or socket calls. File content goes only to local formatter processes and to the local git CLI. Any network behavior of those third-party tools is outside this plugin.

## What files does it write on my disk?

- The formatted file itself.
- `ak-auto-format-blocked.json` in the plugin data folder (`CLAUDE_PLUGIN_DATA`, else the OS temp folder). It lists formatter binaries the OS refused to run. Entries expire after 24 hours.
- Lock files named `ak-auto-format-<hash>.lock` in the OS temp folder. They are deleted at the end of each run and count as stale after 30 seconds.
- For Markdown, a temp copy in an `ak-auto-format-*` folder in the OS temp folder. It is deleted right after use.
- A temp file beside the edited file during the atomic write. It is renamed over the file or deleted.

## What if I edit the file while the hook runs?

The hook writes only if the file is still byte-identical to what it read. If the file changed, it logs "changed while formatting; not writing" and leaves your version alone.

## Does it keep symlinks and hard links?

Yes. For a symlink, it rewrites the target, so the link stays a link. For a file with hard links, it writes in place so all names keep sharing one file.

## Can I turn off the built-in default style?

Yes. Set `apply_defaults` to `false` in `/config`. Then only the repo's own formatter config is used. Note that Go, and shell, Rust, Markdown and TOML without a repo config, use the default path, so they are not formatted either.
