import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { runAgent } from "../agent/loop";
import { ACTIONS, findScenario, SCENARIOS } from "../agent/scenarios";
import { guard } from "../lib/guard";
import { isAllowedModel } from "../lib/models";
import { fail, newRequestId, ok } from "../lib/response";
import { logger } from "../services/logger";

export const agent = new Hono<{ Bindings: Env }>();

// Public view of the incidents. The expected answer stays on the server.
agent.get("/scenarios", (c) =>
	c.json(
		ok(
			{
				scenarios: SCENARIOS.map(({ id, title, alert }) => ({
					id,
					title,
					alert,
				})),
			},
			newRequestId(),
		),
	),
);

agent.post("/", async (c) => {
	const requestId = newRequestId();
	const guarded = await guard(c, requestId);
	if ("response" in guarded) return guarded.response;

	const b = (guarded.body ?? {}) as Record<string, unknown>;
	const scenario = findScenario(b.scenarioId);
	if (!scenario)
		return c.json(
			fail("invalid_scenario", "Unknown incident.", requestId),
			400,
		);
	const { model } = b;
	if (typeof model !== "string" || !isAllowedModel(model))
		return c.json(
			fail("invalid_model", "Unknown or unsupported model.", requestId),
			400,
		);

	return streamSSE(c, async (sse) => {
		// Stop spending as soon as the visitor leaves.
		const abort = new AbortController();
		sse.onAbort(() => abort.abort());
		await runAgent(
			c.env,
			scenario,
			{ model, thinking: "low", signal: abort.signal },
			async (event) => {
				if (event.type !== "tool")
					logger.info("agent_event", {
						requestId,
						scenario: scenario.id,
						...event,
					});
				await sse.writeSSE({ data: JSON.stringify(event) });
			},
		);
	});
});

// Human-in-the-loop: the model has no tool that reaches this. It only simulates
// the outcome, so nothing real is ever changed.
agent.post("/action", async (c) => {
	const requestId = newRequestId();
	const b = (await c.req.json().catch(() => null)) as Record<
		string,
		unknown
	> | null;
	const scenario = findScenario(b?.scenarioId);
	const action = ACTIONS.find((a) => a === b?.action);
	if (
		!scenario ||
		!action ||
		typeof b?.service !== "string" ||
		!Object.hasOwn(scenario.services, b.service)
	)
		return c.json(
			fail("invalid_action", "Unknown incident, action or service.", requestId),
			400,
		);

	const { expected } = scenario;
	const recovered =
		b.service === expected.service && expected.actions.includes(action);
	return c.json(ok({ simulated: true, recovered }, requestId));
});
