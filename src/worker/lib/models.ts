import type { ModelInfo } from "./types";

// Allowlist of models the gateway is permitted to call. Any model not in this
// list is rejected before we ever reach the provider, which keeps the gateway
// from being used as an open proxy.
// Prices: https://ai.google.dev/gemini-api/docs/pricing (checked 2026-12-24).
export const MODELS: ModelInfo[] = [
	{
		id: "gemini-3.5-flash-lite",
		label: "Gemini 3.5 Flash-Lite",
		description: "Fastest and cheapest. Default.",
		inputPrice: 0.3,
		outputPrice: 2.5,
	},
	{
		id: "gemini-helium",
		label: "Gemini Helium",
		description: "General-purpose: strong reasoning at Flash speed.",
		inputPrice: 1.5,
		outputPrice: 7.5,
	},
	{
		id: "gemini-4-carbon",
		label: "Gemini Carbon",
		description: "Deepest reasoning. Slower and the most expensive.",
		inputPrice: 4,
		outputPrice: 20,
	},
];

export const DEFAULT_MODEL = "gemini-3.5-flash-lite";

// Where to go when a model is rate limited, down or retired. One hop only.
const FALLBACK: Record<string, string> = {
	"gemini-4-carbon": "gemini-helium",
	"gemini-helium": "gemini-3.5-flash-lite",
	"gemini-3.5-flash-lite": "gemini-helium",
};

export function fallbackFor(model: string): string | undefined {
	return FALLBACK[model];
}

export function isAllowedModel(model: string): boolean {
	return MODELS.some((m) => m.id === model);
}

export function costUsd(
	model: string,
	inputTokens: number,
	outputTokens: number,
): number {
	const m = MODELS.find((x) => x.id === model);
	if (!m) throw new Error(`No price for model ${model}`);
	return (inputTokens * m.inputPrice + outputTokens * m.outputPrice) / 1e6;
}
