import { Hono } from "hono";
import { DEFAULT_MODEL } from "../lib/models";
import { newRequestId, ok } from "../lib/response";
import type { PublicConfig } from "../lib/types";
import { dailyLimitUsd } from "../services/budget";
import { MAX_MESSAGE_LENGTH, THINKING_LEVELS } from "../services/validators";

export const config = new Hono<{ Bindings: Env }>();

// Returns ONLY safe, public configuration for the UI. Never includes secrets
// or the raw environment.
config.get("/public", (c) => {
	const payload: PublicConfig = {
		name: "AI Gateway Edge",
		defaultModel: DEFAULT_MODEL,
		maxMessageLength: MAX_MESSAGE_LENGTH,
		thinkingLevels: THINKING_LEVELS,
		dailyBudgetUsd: dailyLimitUsd(c.env),
	};
	return c.json(ok(payload, newRequestId()));
});
