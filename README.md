# AI Gateway Edge

An **SRE agent** that investigates production incidents, running on its own LLM
gateway in a single [Cloudflare Worker](https://developers.cloudflare.com/workers/).
It calls tools to read metrics, logs and deploys, finds the root cause, quotes its
evidence and recommends a fix that only a person can approve.

[![Home with entry points for the SRE Agent, AI Playground, and Model Evals](docs/home.jpg)](https://ai-gateway-edge.marcioaraujo.workers.dev/)

**[Watch it investigate](https://ai-gateway-edge.marcioaraujo.workers.dev/agent)**

![The agent investigating a checkout incident step by step](docs/agent.gif)

The incidents are simulated. The model calls, costs and guardrails are real.

## What it does

- **Agent loop with no framework.** Tool calling in plain TypeScript, with a live
  trace of every step: tool, arguments, result, tokens, cost and time.
- **Checked evidence.** Each quote in a diagnosis is looked up in what the tools
  returned. Invented quotes are rejected and the agent has to try again.
- **Human approval.** Every tool the model has is read-only. Remediation is a
  separate endpoint, and it only simulates the outcome.
- **Evals.** 12 incidents with a known root cause, graded in code. They include
  misleading deploys, victim services that alert first and a prompt injection
  hidden in a log.
- **Hard daily budget.** Each model call reserves its worst-case cost in a Durable
  Object before it runs, then settles to the real cost.
- **Model fallback.** If a model is rate limited, down or retired, another answers
  and the response says so.
- **Honest model reporting.** Google reroutes some retired model ids to newer
  models. The UI shows the version the provider reports, not the one requested.

## Try the Playground

Open the [guided catalog](https://ai-gateway-edge.marcioaraujo.workers.dev/playground)
and choose from 15 scenarios across incident response, observability, DevOps,
AI safety, and prompt engineering and FinOps.

1. Start with [Log analysis](https://ai-gateway-edge.marcioaraujo.workers.dev/playground?scenario=log-analysis)
   and review or edit the sample logs and system prompt.
2. Choose a model and thinking level, then select **Send to gateway**.
3. Check the answer against **What to look for** and review the model version,
   latency, tokens, and cost. The checklist is for self-review.
4. Open [Compare models](https://ai-gateway-edge.marcioaraujo.workers.dev/playground?mode=compare&scenario=log-analysis)
   to run the same prompt with two settings. Change one setting and compare the
   answers, observed costs, and token counts side by side.

### Guided log analysis

[![Log analysis scenario with editable prompts, an example response, request metrics, and a review checklist](docs/guided-playground.jpg)](https://ai-gateway-edge.marcioaraujo.workers.dev/playground?scenario=log-analysis)

### Model comparison

[![Two model responses side by side with latency, tokens, and estimated costs](docs/model-comparison.jpg)](https://ai-gateway-edge.marcioaraujo.workers.dev/playground?mode=compare&scenario=log-analysis)

The Playground screenshots use simulated responses and usage figures.

Try [Root cause analysis](https://ai-gateway-edge.marcioaraujo.workers.dev/playground?scenario=root-cause-analysis)
to weigh competing explanations, or [Thinking vs. cost](https://ai-gateway-edge.marcioaraujo.workers.dev/playground?scenario=thinking-vs-cost)
to explore how reasoning effort affects usage. Use the
[free playground](https://ai-gateway-edge.marcioaraujo.workers.dev/playground?mode=free)
for a custom prompt with synthetic data. Submitting a prompt makes a real model
call against the shared daily budget.

Expand **Under the hood** to follow the request lifecycle, from input validation
through streaming and budget settlement. Open **Request details** after a
successful run to see the request ID and model selected by the gateway.

## How the agent works

```
alert ─▶ model ─▶ tool calls ─▶ Worker checks arguments, runs read-only tools
           ▲                                   │
           └───────── results (untrusted) ─────┘      up to 8 steps

model ─▶ submit_diagnosis ─▶ quotes found in tool results?
                               ├─ no  ─▶ back to the model
                               └─ yes ─▶ person approves or rejects the action
```

## Eval results

One graded answer per incident, run on 2026-12-24:

| Model                 | Root cause | Right action | Grounded quotes | Cost / incident | Time / incident |
| --------------------- | ---------- | ------------ | --------------- | --------------- | --------------- |
| Gemini 3.5 Flash-Lite | 11/12      | 11/12        | 100%            | $0.0016         | 2.6 s           |
| Gemini Helium         | 12/12      | 12/12        | 100%            | $0.0092         | 7.4 s           |
| Gemini Carbon         | 12/12      | 12/12        | 100%            | $0.0208         | 14.6 s          |

With 12 incidents, a gap of one or two cases is noise. The clearer difference is cost and
time. Provider timeouts are retried and left out of these numbers. Quotes are
counted after the guardrail has sent bad ones back. Per-incident
results are on the [Evals page](https://ai-gateway-edge.marcioaraujo.workers.dev/evals).

## Decisions and trade-offs

| Decision                     | Why                                                          | Cost                                                |
| ---------------------------- | ------------------------------------------------------------ | --------------------------------------------------- |
| No agent framework           | The loop is short, and every limit is explicit and testable. | No ready-made integrations.                         |
| One agent, not several       | These incidents fit in one context.                          | Would need rethinking for much larger ones.         |
| No RAG                       | Four runbooks are a tool, not a search problem.              | Does not scale to hundreds of documents.            |
| Fallback before step 2 only  | Thought signatures belong to the model that wrote them.      | An outage midway ends the run.                      |
| Quotes checked by substring  | Cheap, deterministic, and no LLM judging another.            | Proves the quote is real, not that it is relevant.  |
| One Durable Object as budget | Serialized updates make the cap hard.                        | Every model call pays a round trip to one location. |
| Simulated incidents          | Repeatable and gradable.                                     | Real telemetry is noisier.                          |

## Quick start

```bash
nvm use            # Node from .nvmrc
npm install
cp .dev.vars.example .dev.vars   # then put your real Google AI Studio key in it
npm run dev        # http://localhost:5173
```

Get a key from [Google AI Studio](https://aistudio.google.com/apikey) and set
`GOOGLE_AI_API_KEY` in `.dev.vars`. That file is gitignored — never commit it.

## Models

The allowlist and prices live in `src/worker/lib/models.ts`:

| Model                   | Input / output per 1M tokens | Falls back to           |
| ----------------------- | ---------------------------- | ----------------------- |
| `gemini-3.5-flash-lite` | $0.30 / $2.50 (default)      | `gemini-helium`         |
| `gemini-helium`         | $1.50 / $7.50                | `gemini-3.5-flash-lite` |
| `gemini-4-carbon`       | $4.00 / $20.00               | `gemini-helium`         |

Prices were checked on 2026-12-24 against the
[official table](https://ai.google.dev/gemini-api/docs/pricing). Check them and the
[deprecations page](https://ai.google.dev/gemini-api/docs/deprecations) when you
change the list. There is no temperature control because these models ignore it;
`thinking` is the setting that matters.

## Running the evals

```bash
# In .dev.vars, next to the key: DAILY_BUDGET_USD="5"
npm run dev      # in one terminal
npm run evals    # in another
```

This calls every model on every incident, so it costs money. Results go to
`src/react-app/data/evals.json`, and the Evals page appears in the menu once that
file has a run. A case passes only if both the root cause and the service match.

## Project structure

| Path                   | What                                                        |
| ---------------------- | ----------------------------------------------------------- |
| `src/worker/agent/`    | Agent loop, tools, incidents and their labels.              |
| `src/worker/services/` | Gemini client, budget, validators, rate limit, logger.      |
| `src/worker/routes/`   | One file per endpoint group.                                |
| `src/worker/lib/`      | Models and prices, request guard, response envelope, types. |
| `src/react-app/pages/` | Home, Agent, Evals, Playground, Architecture.               |
| `src/react-app/lib/`   | API client, contract types and formatting.                  |
| `scripts/evals.mjs`    | Eval runner.                                                |
| `cloudflare.config.ts` | Worker config: assets, budget and its Durable Object.       |

## API

| Endpoint               | Method | Purpose                                       |
| ---------------------- | ------ | --------------------------------------------- |
| `/api/agent`           | POST   | Runs the agent, streams its trace (SSE).      |
| `/api/agent/scenarios` | GET    | Lists the incidents, without the answers.     |
| `/api/agent/action`    | POST   | Human approval. Simulates the outcome.        |
| `/api/chat`            | POST   | One prompt. JSON, or SSE with `stream: true`. |
| `/api/models`          | GET    | Allowed models and prices.                    |
| `/api/config/public`   | GET    | Public settings for the UI.                   |
| `/api/health`          | GET    | Liveness and whether the key is set.          |

`POST /api/chat`

```json
{
	"model": "gemini-3.5-flash-lite",
	"systemPrompt": "You are a DevOps assistant.",
	"message": "Explain a safe rollout.",
	"thinking": "low"
}
```

```json
{
	"success": true,
	"data": {
		"text": "...",
		"model": "gemini-3.5-flash-lite",
		"servedBy": "gemini-3.5-flash-lite",
		"truncated": false,
		"usage": { "inputTokens": 18, "outputTokens": 240, "costUsd": 0.000605 },
		"durationMs": 842
	},
	"error": null,
	"requestId": "req_..."
}
```

## Scripts

| Command              | Description                                       |
| -------------------- | ------------------------------------------------- |
| `npm run dev`        | Dev server with HMR.                              |
| `npm test`           | Run Vitest once (`test:watch` for watch mode).    |
| `npm run lint`       | ESLint.                                           |
| `npm run typecheck`  | Type-check with `tsc -b` (what CI runs).          |
| `npm run check`      | tsc + build + `cf deploy --prebuilt --dry-run`.   |
| `npm run deploy`     | Build and deploy to Cloudflare Workers.           |
| `npm run evals`      | Run the evals against a running gateway.          |
| `npm run cf-typegen` | Regenerate the `Env` type after editing bindings. |

## Deploying

Set the provider key as a Worker **secret** (not a committed value):

```bash
npx wrangler secret put GOOGLE_AI_API_KEY --name ai-gateway-edge
npm run deploy
```

The first deploy also creates the Durable Object behind the daily budget. The cap
is `DAILY_BUDGET_USD` in `cloudflare.config.ts` (default: 1 dollar per day, resets at
00:00 UTC). The Cloudflare Git integration should run `npm run build` and then
`npx cf deploy --prebuilt` on pushes to `main`. Use Node 22.19 or newer.
Run `npm run check` to validate the same build without publishing it.

## License

[MIT](./LICENSE)
