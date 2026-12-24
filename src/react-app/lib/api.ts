import type {
	AgentEvent,
	ApiResponse,
	ChatEvent,
	ChatRequest,
	ModelInfo,
	PublicConfig,
	ScenarioInfo,
} from "./types";

// Thin client over the same-origin /api/* endpoints. The browser never talks to
// the model provider directly — only to our Worker.

class ApiError extends Error {
	code: string;
	requestId: string;
	constructor(code: string, message: string, requestId: string) {
		super(message);
		this.code = code;
		this.requestId = requestId;
	}
}

async function request<T>(
	path: string,
	init?: RequestInit,
): Promise<ApiResponse<T>> {
	const res = await fetch(`/api${path}`, {
		...init,
		headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
	});

	let body: ApiResponse<T>;
	try {
		body = (await res.json()) as ApiResponse<T>;
	} catch {
		throw new ApiError(
			"network_error",
			"Could not parse the server response.",
			"",
		);
	}

	if (!body.success || body.error) {
		throw new ApiError(
			body.error?.code ?? "unknown_error",
			body.error?.message ?? "Request failed.",
			body.requestId,
		);
	}
	return body;
}

// POSTs and yields server-sent events. EventSource is GET-only, hence fetch.
async function* stream<T>(
	path: string,
	payload: unknown,
	signal?: AbortSignal,
): AsyncGenerator<T> {
	const res = await fetch(`/api${path}`, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(payload),
		signal,
	});
	if (!res.headers.get("content-type")?.includes("text/event-stream")) {
		const body = (await res.json().catch(() => null)) as ApiResponse<T> | null;
		throw new ApiError(
			body?.error?.code ?? "network_error",
			body?.error?.message ?? "Request failed.",
			body?.requestId ?? "",
		);
	}

	// Reader instead of `for await`: Safari cannot iterate a ReadableStream.
	const reader = res.body!.getReader();
	const decoder = new TextDecoder();
	let buffer = "";
	for (;;) {
		const { done, value } = await reader.read();
		if (done) return;
		buffer += decoder.decode(value, { stream: true });
		const lines = buffer.split("\n");
		buffer = lines.pop() ?? "";
		for (const line of lines)
			if (line.startsWith("data:")) yield JSON.parse(line.slice(5)) as T;
	}
}

export const api = {
	models: () => request<{ models: ModelInfo[] }>("/models"),
	config: () => request<PublicConfig>("/config/public"),
	chat: (payload: ChatRequest, signal?: AbortSignal) =>
		stream<ChatEvent>("/chat", { ...payload, stream: true }, signal),
	scenarios: () => request<{ scenarios: ScenarioInfo[] }>("/agent/scenarios"),
	runAgent: (scenarioId: string, model: string, signal?: AbortSignal) =>
		stream<AgentEvent>("/agent", { scenarioId, model }, signal),
	approveAction: (scenarioId: string, action: string, service: string) =>
		request<{ simulated: true; recovered: boolean }>("/agent/action", {
			method: "POST",
			body: JSON.stringify({ scenarioId, action, service }),
		}),
};

export { ApiError };
