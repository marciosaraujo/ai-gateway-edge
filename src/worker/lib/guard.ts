import type { Context } from "hono";
import { logger } from "../services/logger";
import { checkRateLimit } from "../services/rate-limit";
import { MAX_BODY_BYTES } from "../services/validators";
import { fail } from "./response";

// Checks shared by every endpoint that spends money: rate limit, body size,
// valid JSON and a configured key. Returns the parsed (still untrusted) body or
// the error response to send.
export async function guard(
	c: Context<{ Bindings: Env }>,
	requestId: string,
): Promise<{ body: unknown } | { response: Response }> {
	const rl = checkRateLimit(c.req.header("cf-connecting-ip") ?? "unknown");
	if (!rl.allowed) {
		logger.warn("rate_limited", { requestId });
		c.header(
			"retry-after",
			String(Math.ceil((rl.resetAt - Date.now()) / 1000)),
		);
		return {
			response: c.json(
				fail("rate_limited", "Too many requests. Slow down.", requestId),
				429,
			),
		};
	}

	if (Number(c.req.header("content-length") ?? "0") > MAX_BODY_BYTES)
		return {
			response: c.json(
				fail("payload_too_large", "Request body is too large.", requestId),
				413,
			),
		};

	let body: unknown;
	try {
		body = await c.req.json();
	} catch {
		return {
			response: c.json(
				fail("invalid_json", "Request body must be valid JSON.", requestId),
				400,
			),
		};
	}

	if (!c.env.GOOGLE_AI_API_KEY) {
		logger.error("missing_api_key", { requestId });
		return {
			response: c.json(
				fail(
					"not_configured",
					"The gateway is not configured to reach the model provider.",
					requestId,
				),
				503,
			),
		};
	}
	return { body };
}
