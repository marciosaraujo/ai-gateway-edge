// Shared API contract types for the AI Gateway.
// The frontend mirrors this contract in src/react-app/lib/types.ts.

export type ThinkingLevel = "low" | "medium" | "high";

export interface ChatRequest {
	model: string;
	systemPrompt?: string;
	message: string;
	thinking: ThinkingLevel;
	stream: boolean;
}

// Output tokens include thinking tokens, which are billed as output.
export interface Usage {
	inputTokens: number;
	outputTokens: number;
	costUsd: number;
}

export interface ChatData {
	text: string;
	// Model the gateway called. Differs from the requested one after a fallback.
	model: string;
	// Model version the provider reports. Providers can silently reroute retired
	// model ids, so this is surfaced instead of trusted.
	servedBy: string;
	fallbackFrom?: string;
	truncated: boolean;
	usage: Usage;
	durationMs: number;
}

export interface ModelInfo {
	id: string;
	label: string;
	description: string;
	// USD per 1M tokens, paid tier.
	inputPrice: number;
	outputPrice: number;
}

export interface PublicConfig {
	name: string;
	defaultModel: string;
	maxMessageLength: number;
	thinkingLevels: readonly ThinkingLevel[];
	dailyBudgetUsd: number;
}

export interface ApiError {
	code: string;
	message: string;
}

// Standard response envelope returned by every JSON endpoint.
export interface ApiResponse<T> {
	success: boolean;
	data: T | null;
	error: ApiError | null;
	requestId: string;
}
