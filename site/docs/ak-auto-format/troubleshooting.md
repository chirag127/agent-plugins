---
title: "Troubleshooting guide"
description: "Common problems with ak-auto-format, their causes and fixes, platform notes, and how to report a bug."
---

The hook always exits 0. It writes its notes to stderr, each starting with `ak-auto-format:`. The messages below are quoted from the code.

## Nothing gets formatted

Check these in order:

1. Node 23.6 or newer is on `PATH`. The hook is a `.ts` file run directly by `node`.
2. Claude Code is 2.1.331 or newer.
3. The file extension is supported: `.ts .tsx .js .jsx .mjs .cjs .json .jsonc .css .py .pyi .go .rs .sh .bash .md .toml`.
4. The formatter is installed. A missing tool gives the reason "`<tool>` not installed" and the file is skipped.
5. The path has no skip dir (`fork`, `external` by default), `node_modules` or `.git`.
6. The file is under 1,000,000 bytes and is valid UTF-8. Otherwise the note is "is not valid UTF-8; skipping".

## A tracked file is not formatted

This is often by design. Look for these notes:

- "tracked file and `<tool>` has no range mode; whole-file formatting skipped". Only ruff, black and prettier can format a range.
- "tracked file in a repo without its own formatter config; default style skipped". Add a formatter config to the repo.
- "tracked file and Write replaces the whole file; not formatting". Edits made with `Write` are not formatted.
- "tracked file and the edit only removed lines; not formatting".
- "tracked file and the edited text is not in the file exactly once; not formatting".
- "tracked file with `<n>` edited ranges (max 12); not formatting".
- "changed lines outside edited lines `<a>`-`<b>` of `<file>`; range skipped". The tool widened the range, so the result was dropped.

## A new file is not formatted

- "gitignored file; repo formatter skipped" or "gitignored file; default style skipped". Gitignored untracked files are never formatted.
- "no repo formatter config and apply_defaults is off". Turn `apply_defaults` back on in `/config`, or add a formatter config.
- "is excluded by the repo's biome config; not formatting". Your `biome.json` does not include this file.
- "excluded by `<taplo config>`". Your taplo `include` or `exclude` patterns leave this file out.
- "produced no output for `<file>` (ignored by its config?); not writing". The tool's own ignore settings likely skip the file.

## git is slow or fails

The hook calls `git ls-files` and `git check-ignore` with a 10 second limit. If git fails or times out, the hook notes "cannot tell whether `<file>` is tracked" or "is gitignored". It then treats the file as tracked or ignored, so whole-file formatting is skipped. Make sure git is on `PATH` and the repo is healthy.

## The run stops part way

- "skipped: time budget exhausted". The run has a 15 second budget and each tool call has at most 10 seconds. A slow formatter can use it up. Ranges already done are kept.
- "failed: timed out after `<n>` ms". The tool was stopped. On Windows the hook stops it with `taskkill`.
- "is locked by another format run; skipping". Another run held the lock for more than 5 seconds. A lock older than 30 seconds counts as stale and is removed.

## The file changed and was not written

"changed while formatting; not writing" means the file changed between the read and the write. The hook never overwrites newer content. The next edit will trigger a new run.

## A formatter is skipped for a day

"skipping `<binary>`: the OS refused to run it within the last day". When the OS refuses to start a binary (EACCES or EPERM, for example an app-control policy), the hook caches it for 24 hours. The cache is `ak-auto-format-blocked.json` in `CLAUDE_PLUGIN_DATA`, else the OS temp folder. An entry no longer counts once the binary's modified time changes, for example after an update. To retry sooner, fix the policy and delete that cache file.

## Windows notes

- On Windows, the hook prefers a native `.exe` over a `.cmd` shim. For npm shims it runs the real binary or `node <script>`, so `cmd.exe` is not used.
- If it must run a `.cmd` or `.bat` file, it refuses arguments that contain `"`, `%`, `!` or a newline. The note is "argument contains characters unsafe for cmd.exe". A file path with these characters can cause this.
- The hook also looks for tools in the WinGet `Links` folder and the WinGet ShellCheck package folder, and in `.venv\Scripts` for Python tools.
- Path checks ignore case on Windows.
- In the plugin repo, `.gitattributes` sets LF line endings, because Git for Windows defaults to `core.autocrlf=true` and CRLF files fail the Biome lint.
- One repo test uses a file symlink. It skips on Windows when the OS does not allow symlinks (no Developer Mode or admin rights).

## Go, Rust and other tools not found

Go tools often land in `$GOPATH/bin` or `~/go/bin`, and Rust tools in `~/.cargo/bin`. The hook checks those folders and `~/.local/bin` even when they are not on `PATH`. For Node tools it checks the repo's `node_modules/.bin`. For Python tools it checks the repo's `.venv`.

## Evals miss on a slow machine

The hook is async, so an eval can grade a file before the hook writes it. Rerun the eval before you treat one miss as a bug. The `formats-new-file` eval needs `biome` on `PATH`.

## Report a bug

Open an issue at <https://github.com/chirag127/auto-format-agent-plugin/issues>. Include:

- Your OS, Claude Code version and Node version.
- The file type and the formatter and version you use.
- Whether the file is tracked, untracked or gitignored.
- The `ak-auto-format:` notes from stderr, if you have them.
