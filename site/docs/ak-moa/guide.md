---
title: "User guide"
description: "How to install ak-moa, set every option and environment variable, and call each tool, with examples."
---

## Requirements

- Node 23.6 or newer. The server is TypeScript run natively by Node, with no build step.
- An OpenAI-compatible gateway with a `/v1/chat/completions` endpoint.
- At least one reference model and one aggregator model on that gateway.

## Install in Claude Code

1. Add the marketplace:

   ```text
   /plugin marketplace add chirag127/agent-plugins
   ```

2. Install the plugin:

   ```text
   /plugin install ak-moa@agent-plugins
   ```

3. Set the plugin options (see the table below). Claude Code stores them and passes them to the server as `MOA_*` environment variables.

4. The `moa` server sets no `alwaysLoad`, so its tools load as names only until the agent needs them.

## Plugin options

| Option | Environment variable | Effect |
| --- | --- | --- |
| `base_url` | `MOA_BASE_URL` | Required. OpenAI-compatible base URL ending in `/v1`. Trailing slashes are removed. Requests go to `{base_url}/chat/completions`. |
| `api_key` | `MOA_API_KEY` | Bearer token for the base URL. Leave empty if your gateway needs none. Marked sensitive. |
| `references` | `MOA_REFERENCES` | Required. Comma list of `model:role`. Roles: `planner`, `critic`, `devil`, `researcher`, `verifier`. |
| `aggregator` | `MOA_AGGREGATOR` | Required. The model that merges the advice. |
| `search_model` | `MOA_SEARCH_MODEL` | Model used by the `web_search` tool, for example a Sonar model. Empty turns web search off. |
| `mcp_config` | `MOA_MCP_CONFIG` | Path to a `.mcp.json`-style file whose stdio servers the reference models may call. Empty turns this off. |
| `aggregator_retries` | `MOA_AGGREGATOR_RETRIES` | Extra tries with the same aggregator when it fails. Integer 0 to 10. Empty means 3. |

Empty strings count as unset.

## Optional environment variables

These have no plugin option. Set them in the environment of the server.

| Variable | Default | Allowed range | Effect |
| --- | --- | --- | --- |
| `MOA_MAX_STEPS` | 8 | 1 to 50 | Tool-loop steps per reference. On the last step tools are off. |
| `MOA_TIMEOUT_MS` | 600000 | 1000 to 3600000 | Timeout for each HTTP request and each nested tool call. |
| `MOA_RETRIES` | 6 | 0 to 20 | HTTP retries per request on 429, 5xx and network errors. |
| `MOA_MAX_TOOL_CHARS` | 20000 | 1000 to 500000 | Tool output longer than this is cut, with a note of how many characters were cut. |
| `MOA_MAX_RETRY_WAIT_MS` | 30000 | 0 to 600000 | The longest wait between retries, even when `retry-after` asks for more. |

A value outside its range, or one that is not an integer, stops the call with an error such as `MOA_MAX_STEPS must be an integer from 1 to 50`.

## The references option

The format is `model:role,model,model:role`.

- A role after the last colon is used only if it is one of the five roles.
- If the text after the last colon is not a role, the whole entry is the model name.
- A reference with no role takes one in turn: planner, critic, devil, then planner again.
- Each `model:role` pair may appear only once.

Example:

```text
model-a:planner,model-b:critic,model-c:devil
```

## What each role does

| Role | Instruction to the model |
| --- | --- |
| `planner` | Propose the best plan: ordered steps, acceptance checks, risks, and what to research first. |
| `critic` | Adversarial critic. Find what is wrong, missing, unsafe or unverified. |
| `devil` | Devil's advocate. Argue for the strongest alternative and the case against the obvious one. |
| `researcher` | Find current facts, prior art and docs on the web, with sources. |
| `verifier` | List the exact checks that would prove the work is done, and what would fail them. |

Every adviser is also told to cite sources and tag claims `[VERIFIED]`, `[LIKELY]` or `[GUESS]`.

## The nested MCP config file

The file has the same shape as `.mcp.json`:

```json
{
  "mcpServers": {
    "my-server": {
      "command": "node",
      "args": ["path/to/server.js"],
      "env": { "SOME_VAR": "value" },
      "cwd": "path/to/folder"
    }
  }
}
```

- Only entries with a `command` and a `type` of `stdio` (or no `type`) are started.
- A server named `moa` is skipped.
- The servers start once, on the first tool call, and are reused. Each has 60 seconds to start.
- Their tools appear to the models as `mcp__<server>__<tool>`. Characters other than letters, digits, `_` and `-` become `_`. Names are cut to 64 characters.
- Nested servers inherit the full process environment, including `MOA_API_KEY`, plus their own `env` entries.

## Calling the tools

Every tool takes the same input:

| Field | Type | Required | Effect |
| --- | --- | --- | --- |
| `task` | string | Yes | The goal, question, plan or result to advise on. |
| `context` | string | No | Relevant facts: files, constraints, errors, the draft plan. Appended to the task under `Context:`. |
| `models` | array of strings | No | Override the reference models for this call. |

When you pass `models`:

- A name that matches a configured reference keeps that reference's role.
- Other names take roles in turn from the configured references.
- A blank name is an error.

## When to use which tool

The skill `get-advice-from-several-models` gives this guide:

- `moa_plan`: at the start of any non-trivial task. Pass the goal as `task` and the facts you know as `context`.
- `moa_critique`: before reporting work as done. Pass your plan or result as `task` and the evidence (diffs, test output) as `context`.
- `moa_debate`: for a choice with real alternatives.
- `moa_advise`: for one focused question.
- Skip all of them for trivial edits and conversational turns.

## Examples

A plan request:

```json
{
  "task": "Add rate limiting to the public API",
  "context": "Express 5 app. Routes in src/routes. No Redis available."
}
```

A debate with two chosen models:

```json
{
  "task": "Should we store sessions in cookies or in the database?",
  "models": ["model-a", "model-b"]
}
```

## Reading the result

- Act on the consensus and the top recommendations.
- For each disagreement, check the facts yourself before you pick a side.
- Treat `[GUESS]` claims and truncated answers as unverified.
- If the result starts with `ERROR`, read it. Fix bad arguments, such as an empty or duplicate model list, before you call again.

## Cancelling a call

If the host sends `notifications/cancelled` for a running call, that call stops. Other calls keep running.

## Keyboard shortcuts

The plugin has no keyboard shortcuts.

## Develop

```text
npm install
npm run typecheck
npm run lint
npm test
```
