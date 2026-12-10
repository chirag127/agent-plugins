---
title: "Troubleshooting guide"
description: "Common ak-moa errors and their fixes, platform notes, and how to report a bug."
---

## Setup errors

### "MOA_BASE_URL is not set"

Set the plugin option `base_url` to an OpenAI-compatible URL ending in `/v1`.

### "MOA_REFERENCES is not set"

Set the plugin option `references`, for example `model-a:planner,model-b:critic`.

### "MOA_AGGREGATOR is not set"

Set the plugin option `aggregator` to the model that merges the advice.

### "A reference has a blank model name"

A reference has no model name. Give every entry in `references` a model name.

### "Duplicate reference ..."

The same `model:role` pair appears twice. Each pair may appear only once. Remove the copy or give it another role.

### "... must be an integer from ... to ..."

An optional environment variable or `aggregator_retries` has a value out of range or not a whole number. Fix the value or leave it empty to use the default.

## Tool call errors

### "ERROR: task is required"

The call had no `task`, or it was blank. Pass a non-empty `task`.

### "models has a blank entry"

The `models` list in the call has an empty string. List model names, or leave `models` out to use the configured references.

### "Every reference model failed to give a usable answer"

No adviser returned an `ok` or `truncated` answer, so the aggregator was not called. Read `Notes` and `Raw answers` for each reason. Check that the model names exist on your gateway and that `api_key` is right.

### "Aggregator failed: ..."

The aggregator failed on every attempt. `Notes` say "The aggregator failed after K attempts". The raw answers are still in the result. Check the aggregator model name. Raise `aggregator_retries` (up to 10) if the failures are short outages.

### An HTTP 4xx error that is not 429

Errors such as 400, 401 or 404 are not retried. They usually mean a wrong model name, a wrong URL or a bad key. Fix the setting and call again.

### HTTP 429 or 5xx errors

These are retried, up to `MOA_RETRIES` (default 6) times. The wait doubles from 1 second, with a little random jitter, and honours `retry-after`. No wait is longer than `MOA_MAX_RETRY_WAIT_MS` (default 30000). If they still fail, raise `MOA_RETRIES` or wait and try again.

### "no final answer within the step limit"

The adviser kept calling tools until `MOA_MAX_STEPS` (default 8) ran out. Raise `MOA_MAX_STEPS` (up to 50) or narrow the task.

### "empty answer" or "blocked by a content filter"

The model returned no text, or the gateway blocked the reply. That adviser is left out. Try another model or reword the task.

### Calls take too long or time out

Each request has a timeout of `MOA_TIMEOUT_MS` (default 600000, 10 minutes). A normal call takes 1 to 5 minutes. Use fewer references, or `moa_advise` instead of `moa_debate`, which costs about twice as much.

## Web search problems

- The `web_search` tool is offered only when `search_model` is set. If advisers never search, set it.
- Search queries go to the same `base_url`, using `search_model`.

## Nested MCP server problems

### "Nested MCP servers that failed to start: ..."

This note lists servers from `mcp_config` that did not start. Common causes:

- The file path is wrong or the JSON is not valid. The note starts with `MOA_MCP_CONFIG (...)`.
- An entry has no `command`. The note says "not a stdio server entry with a command; skipped".
- The server did not answer `initialize` within 60 seconds.

Fix the file or the server. The nested servers start once per `moa` server process and are reused, so the fix takes effect only after that process restarts.

### A server in the file is ignored

Only stdio servers are used. Entries with another `type` are skipped. A server named `moa` is always skipped.

### Long tool output is cut

Tool output longer than `MOA_MAX_TOOL_CHARS` (default 20000) is cut, with a note of how many characters were removed. Raise the value (up to 500000) if you need more.

## Platform notes

- Node 23.6 or newer is required, because the server is TypeScript run natively by Node.
- On Windows, the plugin ends each nested server's whole process tree with `taskkill` on shutdown, since a plain kill ends only the direct child.
- Nested servers inherit the full process environment, including `MOA_API_KEY`. Only list servers you trust in `mcp_config`.

## Report a bug

Open an issue at [github.com/chirag127/moa-agent-plugin/issues](https://github.com/chirag127/moa-agent-plugin/issues).

Include:

- The plugin version (from the plugin list or `CHANGELOG.md`).
- Your Node version and operating system.
- The tool you called and the full `ERROR` text or `Notes` section.
- Remove your API key, private URLs and model names you do not want to share.
