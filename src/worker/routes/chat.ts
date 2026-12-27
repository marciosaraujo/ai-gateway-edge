import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { guard } from "../lib/guard";
import { fail, newRequestId, ok } from "../lib/response";
import type { ChatData } from "../lib/types";
import { generate, type GenerateResult } from "../services/google-ai";
import { logger } from "../services/logger";
import { validateChatRequest } from "../services/validators";

// Includes thinking tokens, so "high" needs headroom.
const MAX_OUTPUT_TOKENS = 8192;

export const chat = new Hono<{ Bindings: Env }>();

chat.post("/", async (c) => {
	const requestId = newRequestId();
	const guarded = await guard(c, requestId);
	if ("response" in guarded) return guarded.response;

	const validation = validateChatRequest(guarded.body);
	if (!validation.ok)
		return c.json(fail(validation.code, validation.message, requestId), 400);

	const { model, message, systemPrompt, thinking, stream } = validation.value;
	const run = async (
		onText?: (delta: string) => Promise<void>,
		signal?: AbortSignal,
	) => {
		const started = Date.now();
		const result = await generate(c.env, {
			model,
			system: systemPrompt,
			contents: [{ role: "user", parts: [{ text: message }] }],
			thinking,
			maxOutputTokens: MAX_OUTPUT_TOKENS,
			onText,
			signal,
		});
		const durationMs = Date.now() - started;
		if (result.ok)
			logger.info("chat_ok", {
				requestId,
				model: result.model,
				servedBy: result.servedBy,
				fallbackFrom: result.fallbackFrom,
				...result.usage,
				durationMs,
			});
		else
			logger.warn("chat_failed", {
				requestId,
				code: result.code,
				status: result.status,
				model,
				durationMs,
			});
		return { result, durationMs };
	};

	if (stream)
		return streamSSE(c, async (sse) => {
			const abort = new AbortController();
			sse.onAbort(() => abort.abort());
			const send = (event: unknown) =>
				sse.writeSSE({ data: JSON.stringify(event) });
			const { result, durationMs } = await run(
				(text) => send({ type: "text", text }),
				abort.signal,
			);
			await send(
				result.ok
					? {
							type: "done",
							requestId,
							data: toChatData(result, durationMs),
						}
					: {
							type: "error",
							requestId,
							code: result.code,
							message: result.message,
						},
			);
		});

	const { result, durationMs } = await run();
	if (!result.ok) {
		const status = ["upstream_rate_limited", "budget_exceeded"].includes(
			result.code,
		)
			? 429
			: 502;
		return c.json(fail(result.code, result.message, requestId), status);
	}
	return c.json(ok(toChatData(result, durationMs), requestId));
});

function toChatData(
	r: Extract<GenerateResult, { ok: true }>,
	durationMs: number,
): ChatData {
	return {
		text: r.text,
		model: r.model,
		servedBy: r.servedBy,
		fallbackFrom: r.fallbackFrom,
		truncated: r.truncated,
		usage: r.usage,
		durationMs,
	};
}
