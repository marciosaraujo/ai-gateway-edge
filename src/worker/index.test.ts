import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "./index";
import { _resetRateLimit } from "./services/rate-limit";

const add = vi.fn<(amount: number, limit?: number) => Promise<boolean>>();
const env = {
	GOOGLE_AI_API_KEY: "AIzaTESTKEY0123456789",
	DAILY_BUDGET_USD: "1",
	BUDGET: { getByName: () => ({ add }) },
} as unknown as Env;

// Response.json() is typed `unknown` under the worker tsconfig, so parse through
// a small typed helper instead of asserting on `unknown`.
async function body<T>(res: Response) {
	return (await res.json()) as {
		success: boolean;
		data: T;
		error: { code: string; message: string } | null;
		requestId: string;
	};
}

beforeEach(() => {
	_resetRateLimit();
	add.mockClear();
	add.mockResolvedValue(true);
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe("GET /api/health", () => {
	it("reports ok and whether the key is configured", async () => {
		const res = await app.request("/api/health", {}, env);
		expect(res.status).toBe(200);
		const b = await body<{ status: string; keyConfigured: boolean }>(res);
		expect(b.success).toBe(true);
		expect(b.data.status).toBe("ok");
		expect(b.data.keyConfigured).toBe(true);
	});

	it("reports keyConfigured false when the binding is missing", async () => {
		const res = await app.request("/api/health", {}, {} as Env);
		const b = await body<{ keyConfigured: boolean }>(res);
		expect(b.data.keyConfigured).toBe(false);
	});
});

describe("GET /api/models", () => {
	it("returns the model allowlist", async () => {
		const res = await app.request("/api/models", {}, env);
		const b = await body<{ models: { id: string }[] }>(res);
		expect(b.success).toBe(true);
		expect(Array.isArray(b.data.models)).toBe(true);
		expect(b.data.models.some((m) => m.id === "gemini-3.5-flash-lite")).toBe(
			true,
		);
	});
});

describe("GET /api/config/public", () => {
	it("returns only safe public config", async () => {
		const res = await app.request("/api/config/public", {}, env);
		const b = await body<{ name: string }>(res);
		expect(b.data.name).toBe("AI Gateway Edge");
		expect(JSON.stringify(b)).not.toContain("AIza");
	});
});

function chatReq(payload: unknown) {
	return new Request("http://local/api/chat", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(payload),
	});
}

describe("POST /api/chat", () => {
	it("rejects an unknown model", async () => {
		const res = await app.request(
			chatReq({ model: "gpt-4", message: "hi" }),
			{},
			env,
		);
		expect(res.status).toBe(400);
		const b = await body<null>(res);
		expect(b.error?.code).toBe("invalid_model");
	});

	it("rejects an empty message", async () => {
		const res = await app.request(
			chatReq({ model: "gemini-3.5-flash-lite", message: "  " }),
			{},
			env,
		);
		expect(res.status).toBe(400);
		expect((await body<null>(res)).error?.code).toBe("invalid_message");
	});

	it("returns 503 when the key is not configured", async () => {
		const res = await app.request(
			chatReq({ model: "gemini-3.5-flash-lite", message: "hi" }),
			{},
			{} as Env,
		);
		expect(res.status).toBe(503);
		expect((await body<null>(res)).error?.code).toBe("not_configured");
	});

	it("returns normalized data on success and never leaks the key", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(
				JSON.stringify({
					candidates: [{ content: { parts: [{ text: "Hello!" }] } }],
				}),
				{
					status: 200,
				},
			),
		);
		const res = await app.request(
			chatReq({
				model: "gemini-3.5-flash-lite",
				message: "hi",
				systemPrompt: "be brief",
			}),
			{},
			env,
		);
		expect(res.status).toBe(200);
		const b = await body<{ text: string; model: string; durationMs: number }>(
			res,
		);
		expect(b.success).toBe(true);
		expect(b.data.text).toBe("Hello!");
		expect(b.data.model).toBe("gemini-3.5-flash-lite");
		expect(typeof b.data.durationMs).toBe("number");
		expect(JSON.stringify(b)).not.toContain("AIza");

		// The key must be sent to Google, not exposed to the client.
		const [, init] = vi.mocked(globalThis.fetch).mock.calls[0];
		expect((init?.headers as Record<string, string>)["x-goog-api-key"]).toBe(
			"AIzaTESTKEY0123456789",
		);
	});

	it("maps an upstream failure to a safe 502", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(
			async () => new Response("boom", { status: 500 }),
		);
		const res = await app.request(
			chatReq({ model: "gemini-3.5-flash-lite", message: "hi" }),
			{},
			env,
		);
		expect(res.status).toBe(502);
		expect((await body<null>(res)).error?.code).toBe("upstream_error");
	});

	it("rejects an unknown thinking level", async () => {
		const res = await app.request(
			chatReq({
				model: "gemini-3.5-flash-lite",
				message: "hi",
				thinking: "max",
			}),
			{},
			env,
		);
		expect(res.status).toBe(400);
		expect((await body<null>(res)).error?.code).toBe("invalid_thinking");
	});

	it("refuses to call the provider once the daily budget is spent", async () => {
		add.mockResolvedValue(false);
		const fetchSpy = vi.spyOn(globalThis, "fetch");
		const res = await app.request(
			chatReq({ model: "gemini-helium", message: "hi" }),
			{},
			env,
		);
		expect(res.status).toBe(429);
		expect((await body<null>(res)).error?.code).toBe("budget_exceeded");
		expect(fetchSpy).not.toHaveBeenCalled();
	});

	it("falls back to another model and bills only the one that answered", async () => {
		vi.spyOn(globalThis, "fetch").mockImplementation(async (url) =>
			String(url).includes("gemini-4-carbon")
				? new Response("busy", { status: 503 })
				: Response.json({
						candidates: [{ content: { parts: [{ text: "ok" }] } }],
						usageMetadata: {
							promptTokenCount: 1000,
							candidatesTokenCount: 100,
							thoughtsTokenCount: 100,
						},
						modelVersion: "gemini-helium",
					}),
		);
		const res = await app.request(
			chatReq({ model: "gemini-4-carbon", message: "hi" }),
			{},
			env,
		);
		const { data } = await body<{
			model: string;
			fallbackFrom: string;
			usage: { costUsd: number };
		}>(res);
		expect(data.model).toBe("gemini-helium");
		expect(data.fallbackFrom).toBe("gemini-4-carbon");
		// 1000 in at $1.50/M + 200 out (thinking included) at $7.50/M.
		expect(data.usage.costUsd).toBeCloseTo(0.003);
		// Reservations and settlements must net out to the real cost.
		const net = add.mock.calls.reduce((sum, [amount]) => sum + amount, 0);
		expect(net).toBeCloseTo(0.003);
	});

	it("streams text split across network chunks, then the totals", async () => {
		const sse =
			'data: {"candidates":[{"content":{"parts":[{"text":"Olá"}]}}]}\r\n\r\n' +
			'data: {"candidates":[{"content":{"parts":[{"text":" mundo"}]}}],"usageMetadata":{"promptTokenCount":5,"candidatesTokenCount":2}}\r\n\r\n';
		const bytes = new TextEncoder().encode(sse);
		vi.spyOn(globalThis, "fetch").mockResolvedValue(
			new Response(
				new ReadableStream({
					start(ctrl) {
						// One byte at a time: worst case for UTF-8 and line splits.
						for (const b of bytes) ctrl.enqueue(new Uint8Array([b]));
						ctrl.close();
					},
				}),
			),
		);
		const res = await app.request(
			chatReq({
				model: "gemini-3.5-flash-lite",
				message: "hi",
				stream: true,
			}),
			{},
			env,
		);
		const events = (await res.text())
			.split("\n")
			.filter((l) => l.startsWith("data:"))
			.map((l) => JSON.parse(l.slice(5)));
		expect(events.map((e) => e.type)).toEqual(["text", "text", "done"]);
		expect(events[2].data.text).toBe("Olá mundo");
		expect(events[2].data.usage.outputTokens).toBe(2);
	});
});
