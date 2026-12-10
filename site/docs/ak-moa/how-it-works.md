---
title: "How it works"
description: "What the ak-moa Mixture of Agents plugin does, who it is for, its main features, how it works and its limits."
---

## What it does

ak-moa is a Mixture of Agents plugin for Claude Code and other coding agents.

Several reference models advise in parallel. Each one is a small agent. It can search the web and call tools from other MCP servers. An aggregator model then merges the advice into consensus, disagreements, risks and ranked recommendations.

The coding agent still decides and acts. The advice is input, not orders.

The method comes from the paper [Mixture-of-Agents Enhances Large Language Model Capabilities](https://arxiv.org/abs/2406.04692) by Wang et al.

## Who it is for

- People who use Claude Code or another coding agent and want a second opinion from several models before or after a task.
- People who have an OpenAI-compatible gateway that serves more than one model.

## Components

| Kind | Name | Use it |
| --- | --- | --- |
| MCP server | `moa` | Runs the advisers and the aggregator |
| Skill | `get-advice-from-several-models` | Tells the agent when to call each tool and how to read the result |

## Tools

| Tool | Use it |
| --- | --- |
| `moa_plan` | At the start of a non-trivial task |
| `moa_critique` | Before calling work done |
| `moa_advise` | For one focused question |
| `moa_debate` | For a hard choice: two rounds, models rebut each other |

Each tool takes `task` (required), `context` and an optional `models` list.

## Key features

- Four MCP tools: `moa_plan`, `moa_critique`, `moa_advise` and `moa_debate`.
- Reference models run in parallel, each as a small agent with a tool loop.
- An optional `web_search` tool, backed by a search-grounded model.
- Nested MCP: reference models can call tools from other stdio MCP servers.
- A two-round debate mode where advisers rebut and revise.
- Five roles: planner, critic, devil's advocate, researcher and verifier.
- Anonymous adviser labels, so peers and the aggregator never see model names.
- A typed status for each answer: `ok`, `truncated`, `unknown` or `error`. Only usable answers are merged.
- Retries on HTTP 429, 5xx and network errors, honouring `retry-after`.
- Extra aggregator attempts with the same model (0 to 10, default 3).
- Works with any OpenAI-compatible gateway through the `base_url` and `api_key` options.

## How it works

1. The coding agent calls one of the `moa_*` tools with a task and optional context.
2. The plugin picks the reference models. It uses the configured `references`, or the `models` list if the call passes one.
3. It shuffles the references with a seed made from the task text. It labels them Adviser A, B, C in that order. The same task always gives the same labels.
4. Each reference gets a system prompt for its role and the mode. It runs a tool loop of up to 8 steps by default. In each step it may call `web_search` or a nested MCP tool. On the last step, tools are turned off so the model must answer.
5. In debate mode, the advisers that succeeded in round 1 read all round 1 answers. They rebut weak points, concede strong ones and give a revised answer.
6. Answers are scrubbed before peers or the aggregator see them. Any reference model name becomes `[model]`. A role the adviser claims, such as "As the critic", becomes "adviser".
7. The aggregator merges the usable answers under these headings: Consensus, Disagreements, Risks, Recommendations (ranked, each with a check) and Open questions.
8. The tool returns the aggregated advice, the raw answers and any notes.

## The result

The result has up to three parts:

1. `Aggregated advice`: the merged view from the aggregator.
2. `Raw answers`: one entry per adviser, with its label, status, model, role and the tools it used. This is the only place that maps labels to models.
3. `Notes`: failed, truncated or unknown answers, skipped debate rounds, aggregator retries and nested servers that failed to start.

## Answer status

| Status | Meaning | Sent to the aggregator |
| --- | --- | --- |
| `ok` | A complete answer | Yes |
| `truncated` | `finish_reason` was `length` (or `max_tokens`) | Yes, flagged as possibly incomplete |
| `unknown` | The gateway sent no `finish_reason` | No |
| `error` | A failed request, an empty answer, a content filter block or the step limit | No |

## Limits

- Each call makes about 4 to 20 model requests and can take 1 to 5 minutes.
- `moa_debate` costs about twice as much as the other tools.
- Only stdio nested MCP servers are used. Other server types are skipped.
- A nested server named `moa` is skipped, so the plugin never calls itself.
- If no answer is usable, the tool returns an error and the aggregator is not called.
- The plugin writes nothing to disk. Data lives in process memory only for the length of a tool call.
- Every destination is set by the user. No host is hard-coded.

## License

MIT. Source: [github.com/chirag127/moa-agent-plugin](https://github.com/chirag127/moa-agent-plugin).
