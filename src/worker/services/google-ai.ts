import { costUsd, fallbackFor } from "../lib/models";
import type { ThinkingLevel, Usage } from "../lib/types";
import { addSpend, dailyLimitUsd } from "./budget";
import { logger } from "./logger";

const BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const REQUEST_TIMEOUT_MS = 60_000;

export interface Part {
	text?: string;
	thought?: boolean;
	thoughtSignature?: string;
	functionCall?: { id?: string; name: string; args?: Record<string, unknown> };
	functionResponse?: {
		id?: string;
		name: string;
		response: Record<string, unknown>;
	};
}

export interface Content {
	role: "user" | "model";
	parts: Part[];
}

export interface GenerateRequest {
	model: string;
	system?: string;
	contents: Content[];
	thinking: ThinkingLevel;
	maxOutputTokens: number;
	tools?: unknown[];
	toolConfig?: unknown;
	// Streams text deltas when set.
	onText?: (delta: string) => Promise<void> | void;
	signal?: AbortSignal;
	allowFallback?: boolean;
}

export type GenerateResult =
	| {
			ok: true;
			// Raw model parts. Must be replayed untouched in multi-turn tool use:
			// they carry the thought signatures the provider validates.
			parts: Part[];
			text: string;
			model: string;
			servedBy: string;
			fallbackFrom?: string;
			truncated: boolean;
			usage: Usage;
	  }
	| Failure;

interface Failure {
	ok: false;
	code: string;
	message: string;
	status?: number;
}

// Minimal shape of the Gemini response (or stream chunk) we rely on.
interface GeminiChunk {
	candidates?: Array<{
		content?: { parts?: Part[] };
		finishReason?: string;
	}>;
	promptFeedback?: { blockReason?: string };
	usageMetadata?: {
		promptTokenCount?: number;
		candidatesTokenCount?: number;
		thoughtsTokenCount?: number;
	};
	modelVersion?: string;
}

const failure = (code: string, message: string, status?: number): Failure => ({
	ok: false,
	code,
	message,
	status,
});

// The only path to the provider. Every call reserves its worst-case cost
// against the daily budget first, then settles to the real cost.
export async function generate(
	env: Env,
	req: GenerateRequest,
): Promise<GenerateResult> {
	const first = await attempt(env, req);
	const next = fallbackFor(req.model);
	if (first.ok || !next || req.allowFallback === false || !canFallback(first))
		return first;

	logger.warn("model_fallback", {
		from: req.model,
		to: next,
		code: first.code,
	});
	const second = await attempt(env, { ...req, model: next });
	return second.ok ? { ...second, fallbackFrom: req.model } : second;
}

// Only HTTP rejections (nothing was generated yet) that another model may avoid.
function canFallback({ status = 0 }: Failure): boolean {
	return status === 404 || status === 429 || status >= 500;
}

async function attempt(
	env: Env,
	req: GenerateRequest,
): Promise<GenerateResult> {
	const body = JSON.stringify({
		contents: req.contents,
		...(req.system && {
			system_instruction: { parts: [{ text: req.system }] },
		}),
		...(req.tools && { tools: req.tools, toolConfig: req.toolConfig }),
		generationConfig: {
			maxOutputTokens: req.maxOutputTokens,
			thinkingConfig: { thinkingLevel: req.thinking },
		},
	});

	// A token is at least one byte, so the body size bounds the input tokens.
	const bytes = new TextEncoder().encode(body).length;
	const reserved = costUsd(req.model, bytes, req.maxOutputTokens);
	try {
		if (!(await addSpend(env, reserved, dailyLimitUsd(env))))
			return failure(
				"budget_exceeded",
				"This demo reached its daily AI budget. It resets at 00:00 UTC.",
			);
	} catch {
		return failure("budget_unavailable", "Could not check the AI budget.");
	}
	const settle = (actual: number) =>
		addSpend(env, actual - reserved).catch(() =>
			logger.error("budget_settle_failed", { model: req.model }),
		);

	const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
	const signal = req.signal ? AbortSignal.any([timeout, req.signal]) : timeout;
	const method = req.onText
		? "streamGenerateContent?alt=sse"
		: "generateContent";

	// On network errors, timeouts and broken streams the reservation is kept: the
	// provider may still bill the call and we cannot know the real usage.
	const chunks: GeminiChunk[] = [];
	try {
		const res = await fetch(
			`${BASE_URL}/${encodeURIComponent(req.model)}:${method}`,
			{
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-goog-api-key": env.GOOGLE_AI_API_KEY,
				},
				body,
				signal,
			},
		);

		if (!res.ok) {
			await settle(0);
			// Never forward the provider's raw error body: it can leak detail.
			const code =
				res.status === 429
					? "upstream_rate_limited"
					: res.status >= 500
						? "upstream_error"
						: "upstream_rejected";
			return failure(
				code,
				"The model provider rejected the request.",
				res.status,
			);
		}

		if (req.onText && res.body) {
			for await (const chunk of readSse(res.body)) {
				chunks.push(chunk);
				const delta = textOf(partsOf(chunk));
				if (delta) await req.onText(delta);
			}
		} else {
			chunks.push((await res.json()) as GeminiChunk);
		}
	} catch (err) {
		if (timeout.aborted)
			return failure("upstream_timeout", "The model took too long to respond.");
		if (err instanceof SyntaxError)
			return failure(
				"upstream_bad_response",
				"Invalid response from the model provider.",
			);
		return failure(
			"upstream_unreachable",
			"Could not reach the model provider.",
		);
	}

	const meta = chunks.findLast((c) => c.usageMetadata)?.usageMetadata;
	const inputTokens = meta?.promptTokenCount ?? 0;
	const outputTokens =
		(meta?.candidatesTokenCount ?? 0) + (meta?.thoughtsTokenCount ?? 0);
	const usage: Usage = {
		inputTokens,
		outputTokens,
		costUsd: costUsd(req.model, inputTokens, outputTokens),
	};
	if (meta) await settle(usage.costUsd);

	if (chunks.some((c) => c.promptFeedback?.blockReason))
		return failure(
			"content_blocked",
			"The request was blocked by safety filters.",
		);

	const parts = chunks.flatMap(partsOf);
	const text = textOf(parts).trim();
	if (!text && !parts.some((p) => p.functionCall))
		return failure("empty_response", "The model returned an empty response.");

	return {
		ok: true,
		parts,
		text,
		model: req.model,
		servedBy: chunks.findLast((c) => c.modelVersion)?.modelVersion ?? req.model,
		truncated: chunks.some(
			(c) => c.candidates?.[0]?.finishReason === "MAX_TOKENS",
		),
		usage,
	};
}

const partsOf = (c: GeminiChunk): Part[] =>
	c.candidates?.[0]?.content?.parts ?? [];

const textOf = (parts: Part[]): string =>
	parts.map((p) => (p.thought ? "" : (p.text ?? ""))).join("");

async function* readSse(
	stream: ReadableStream<Uint8Array>,
): AsyncGenerator<GeminiChunk> {
	const decoder = new TextDecoder();
	let buffer = "";
	for await (const bytes of stream) {
		buffer += decoder.decode(bytes, { stream: true });
		const lines = buffer.split(/\r?\n/);
		buffer = lines.pop() ?? "";
		for (const line of lines)
			if (line.startsWith("data:")) yield JSON.parse(line.slice(5));
	}
	if (buffer.startsWith("data:")) yield JSON.parse(buffer.slice(5));
}
