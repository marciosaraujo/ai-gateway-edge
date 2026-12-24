import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../index";
import { _resetRateLimit } from "../services/rate-limit";
import { MAX_STEPS, type AgentEvent } from "./loop";
import { SCENARIOS } from "./scenarios";
import { isGrounded, runTool } from "./tools";

const env = {
	GOOGLE_AI_API_KEY: "test",
	DAILY_BUDGET_USD: "1",
	BUDGET: { getByName: () => ({ add: async () => true }) },
} as unknown as Env;

beforeEach(() => _resetRateLimit());
afterEach(() => vi.restoreAllMocks());

type Call = { name: string; args?: Record<string, unknown> };

// Plays back one scripted list of tool calls per model turn; repeats the last.
function scriptModel(turns: Call[][]) {
	let i = 0;
	return vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
		const calls = turns[Math.min(i++, turns.length - 1)];
		return Response.json({
			candidates: [
				{
					content: {
						parts: calls.map((c, n) => ({
							functionCall: { id: `c${i}-${n}`, ...c },
							thoughtSignature: `sig${i}`,
						})),
					},
				},
			],
			usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 10 },
		});
	});
}

async function run(scenarioId: string) {
	const res = await app.request(
		"/api/agent",
		{
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ scenarioId, model: "gemini-helium" }),
		},
		env,
	);
	return (await res.text())
		.split("\n")
		.filter((l) => l.startsWith("data:"))
		.map((l) => JSON.parse(l.slice(5)) as AgentEvent);
}

const requestBody = (spy: ReturnType<typeof scriptModel>, call: number) =>
	JSON.parse(String(spy.mock.calls[call][1]?.body));

const diagnosis = (evidence: string[]) => ({
	name: "submit_diagnosis",
	args: {
		category: "bad_deploy",
		service: "orders-api",
		root_cause: "v3.8.0 leaks connections.",
		evidence,
		action: "rollback_deploy",
	},
});

describe("agent loop", () => {
	it("rejects invented evidence, then accepts a real quote", async () => {
		const spy = scriptModel([
			[{ name: "search_logs", args: { service: "orders-api" } }],
			[diagnosis(["the database exploded"])],
			[diagnosis(["never released"])],
		]);
		const events = await run("checkout-latency");

		const rejected = events.find(
			(e) => e.type === "tool" && e.name === "submit_diagnosis",
		);
		expect(rejected).toMatchObject({ ok: false });
		expect(events.find((e) => e.type === "diagnosis")).toMatchObject({
			correct: true,
			actionCorrect: true,
			evidence: [{ grounded: true }],
		});
		expect(events.at(-1)).toMatchObject({
			type: "done",
			steps: 3,
			toolCalls: 1,
			usage: { inputTokens: 300, outputTokens: 30 },
		});

		// The model turn is replayed untouched, and ids match the responses.
		const { contents } = requestBody(spy, 1);
		expect(contents[1].parts[0].thoughtSignature).toBe("sig1");
		expect(contents[2].parts[0].functionResponse.id).toBe("c1-0");
	});

	it("stops at the step limit and forces a conclusion on the last step", async () => {
		const spy = scriptModel([[{ name: "get_recent_deploys" }]]);
		const events = await run("checkout-latency");
		expect(spy).toHaveBeenCalledTimes(MAX_STEPS);
		expect(
			requestBody(spy, MAX_STEPS - 1).toolConfig.functionCallingConfig
				.allowedFunctionNames,
		).toEqual(["submit_diagnosis"]);
		expect(events.at(-1)).toMatchObject({
			type: "error",
			code: "no_diagnosis",
		});
	});

	it("rejects an unknown incident before calling the model", async () => {
		const spy = scriptModel([[]]);
		await run("nope");
		expect(spy).not.toHaveBeenCalled();
	});
});

describe("tools", () => {
	it("does not resolve inherited object keys as services or topics", () => {
		const s = SCENARIOS[0];
		for (const key of ["constructor", "__proto__"]) {
			expect(runTool(s, "query_metrics", { service: key }).ok).toBe(false);
			expect(runTool(s, "read_runbook", { topic: key }).ok).toBe(false);
		}
	});

	it("only accepts quotes that appear in tool output", () => {
		expect(isGrounded("CPU  pct 97", ["x cpu pct 97 y"])).toBe(true);
		expect(isGrounded("cpu", ["cpu"])).toBe(false); // Too short to prove much.
		expect(isGrounded("cpu pct 98", ["cpu pct 97"])).toBe(false);
	});
});

describe("incidents", () => {
	it("have valid labels that are never sent to the browser", async () => {
		for (const s of SCENARIOS)
			expect(Object.keys(s.services)).toContain(s.expected.service);
		const res = await app.request("/api/agent/scenarios", {}, env);
		expect(await res.text()).not.toContain("expected");
	});
});

describe("POST /api/agent/action", () => {
	const act = async (action: string, service: string) =>
		(
			await app.request(
				"/api/agent/action",
				{
					method: "POST",
					body: JSON.stringify({
						scenarioId: "checkout-latency",
						action,
						service,
					}),
				},
				env,
			)
		).json();

	it("recovers only with the right fix on the right service", async () => {
		expect(await act("rollback_deploy", "orders-api")).toMatchObject({
			data: { recovered: true },
		});
		expect(await act("rollback_deploy", "checkout-api")).toMatchObject({
			data: { recovered: false },
		});
		expect(await act("rm -rf", "orders-api")).toMatchObject({ success: false });
	});
});
