---
title: "Frequently asked questions"
description: "Common questions about ak-moa, answered from its source code."
---

## Which gateways does it work with?

Any OpenAI-compatible gateway. The plugin sends a POST to `{base_url}/chat/completions`. If you set `api_key`, it is sent as a Bearer token. No host is built in.

## Do the advisers know which model wrote which answer?

No. Advisers and the aggregator see only labels such as Adviser A, B and C. Before peers or the aggregator see an answer, any reference model name in it becomes `[model]`. A role the adviser claims, such as "As the critic", becomes "adviser". Only the `Raw answers` section returned to the coding agent maps labels to models.

## Why do I get the same labels for the same task?

The label order is a shuffle seeded by the task text, including any context. The same task always gives the same labels.

## What happens when one adviser fails?

Its answer is left out of the merge. The `Notes` section says which label failed and why, with model names removed. The other answers still go to the aggregator.

## What happens when every adviser fails?

The tool returns a result that starts with `ERROR`. The aggregator is not called. The result still has `Raw answers` and `Notes`, so you can see why each one failed.

## What does a truncated answer mean?

The model stopped because it hit the length limit (`finish_reason` was `length`). The answer still goes to the aggregator, flagged as possibly incomplete. Treat it as unverified.

## Why was an answer marked unknown?

The gateway sent no `finish_reason`, so the plugin cannot tell if the answer is complete. Unknown answers are not sent to the aggregator.

## How does the debate mode work?

In round 1 each adviser answers. In round 2, each adviser that succeeded reads all round 1 answers. It rebuts weak points, concedes strong ones and gives a revised answer. Round 2 is skipped, with a note, when fewer than 2 advisers succeeded. If an adviser's round 2 answer is not usable, its round 1 answer is used.

## Can I use a model name that contains a colon?

Yes. The text after the last colon is read as a role only if it is one of `planner`, `critic`, `devil`, `researcher` or `verifier`. Otherwise the whole entry is the model name, and the role is picked in turn.

## Can I use one model more than once?

Yes, with different roles, for example `model-a:planner,model-a:critic`. The same `model:role` pair twice is rejected.

## Does the plugin store my data?

No. It writes nothing to disk. Data lives in process memory only for the length of a tool call. It reads, but does not write, the file named by `mcp_config`. Claude Code stores the plugin options, not the plugin.

## Does it collect telemetry?

No. The code has no analytics or telemetry.

## How long does a call take?

About 1 to 5 minutes, with about 4 to 20 model requests. `moa_debate` costs about twice as much as the other tools.

## What if a model cannot handle tool calls?

If a request fails after a tool round trip, the plugin asks that model once more with no tools. It passes the tool output gathered so far as plain text. The adviser's tool list then shows `(fallback: answered without tools)`.
