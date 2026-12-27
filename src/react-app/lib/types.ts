// Mirror of the backend API contract (src/worker/lib/types.ts and the events in
// src/worker/agent/loop.ts). The frontend only ever knows about this internal
// contract — never the provider's shape.

export type ThinkingLevel = "low" | "medium" | "high";

export interface ChatRequest {
	model: string;
	systemPrompt?: string;
	message: string;
	thinking?: ThinkingLevel;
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

export type ChatEvent =
	| { type: "text"; text: string }
	| { type: "done"; requestId: string; data: ChatData }
	| { type: "error"; requestId: string; code: string; message: string };

export interface ScenarioInfo {
	id: string;
	title: string;
	alert: string;
}

export interface Diagnosis {
	category: string;
	service: string;
	rootCause: string;
	action: string;
}

export type AgentEvent =
	| { type: "start"; model: string; maxSteps: number }
	| {
			type: "step";
			step: number;
			model: string;
			servedBy: string;
			fallbackFrom?: string;
			usage: Usage;
			durationMs: number;
	  }
	| {
			type: "tool";
			step: number;
			name: string;
			args: Record<string, unknown>;
			ok: boolean;
			output: string;
	  }
	| {
			type: "diagnosis";
			diagnosis: Diagnosis;
			evidence: { quote: string; grounded: boolean }[];
			expected: { category: string; service: string };
			correct: boolean;
			actionCorrect: boolean;
	  }
	| {
			type: "done";
			steps: number;
			toolCalls: number;
			usage: Usage;
			durationMs: number;
	  }
	| { type: "error"; code: string; message: string };

// UI-side record of a single chat call, used by RequestStats.
export interface RequestRecord {
	title: string;
	thinking: ThinkingLevel;
	tokens?: number;
	requestId: string;
	model: string;
	ok: boolean;
	durationMs: number;
	costUsd: number;
	at: string;
	errorCode?: string;
}
