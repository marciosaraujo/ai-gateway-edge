import { useEffect, useRef, useState } from "react";
import { ChatForm } from "../components/ChatForm";
import { RequestStats } from "../components/RequestStats";
import { ResponsePanel } from "../components/ResponsePanel";
import { ApiError, api } from "../lib/api";
import { revealOutput } from "../lib/scroll";
import type {
	ChatData,
	ModelInfo,
	PublicConfig,
	RequestRecord,
	ThinkingLevel,
} from "../lib/types";

export function Playground() {
	const [models, setModels] = useState<ModelInfo[]>([]);
	const [config, setConfig] = useState<PublicConfig | null>(null);
	const [bootError, setBootError] = useState<string | null>(null);

	const [model, setModel] = useState("");
	const [systemPrompt, setSystemPrompt] = useState("");
	const [message, setMessage] = useState("");
	const [thinking, setThinking] = useState<ThinkingLevel>("low");

	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [text, setText] = useState("");
	const [data, setData] = useState<ChatData | null>(null);
	const [records, setRecords] = useState<RequestRecord[]>([]);

	const abort = useRef<AbortController | null>(null);
	const panel = useRef<HTMLElement>(null);

	// Load models + public config once on mount.
	useEffect(() => {
		let active = true;
		Promise.all([api.models(), api.config()])
			.then(([m, c]) => {
				if (!active) return;
				setModels(m.data!.models);
				setConfig(c.data!);
				setModel(c.data!.defaultModel);
			})
			.catch(
				() => active && setBootError("Could not load gateway configuration."),
			);
		return () => {
			active = false;
			abort.current?.abort();
		};
	}, []);

	async function submit() {
		const controller = new AbortController();
		abort.current = controller;
		const started = Date.now();
		setLoading(true);
		setError(null);
		setText("");
		setData(null);
		revealOutput(panel.current);

		const record = (r: Partial<RequestRecord>) =>
			setRecords((prev) => [
				{
					requestId: crypto.randomUUID(),
					model,
					ok: false,
					durationMs: Date.now() - started,
					costUsd: 0,
					at: new Date().toISOString(),
					...r,
				},
				...prev,
			]);

		try {
			let finished = false;
			const events = api.chat(
				{ model, systemPrompt: systemPrompt || undefined, message, thinking },
				controller.signal,
			);
			for await (const e of events) {
				if (e.type === "text") {
					setText((t) => t + e.text);
				} else if (e.type === "error") {
					throw new ApiError(e.code, e.message, e.requestId);
				} else {
					finished = true;
					setData(e.data);
					record({
						requestId: e.requestId,
						model: e.data.model,
						ok: true,
						durationMs: e.data.durationMs,
						costUsd: e.data.usage.costUsd,
					});
				}
			}
			if (!finished)
				throw new ApiError("network_error", "The connection was cut.", "");
		} catch (err) {
			if (controller.signal.aborted) return;
			const isApi = err instanceof ApiError;
			setError(isApi ? err.message : "Something went wrong.");
			record({ errorCode: isApi ? err.code : "network_error" });
		} finally {
			setLoading(false);
		}
	}

	return (
		<div className="page playground">
			<div className="playground-head">
				<h1>Playground</h1>
				<p className="lede">
					Send a prompt through the gateway and see what it really cost: tokens,
					dollars, latency and the model that answered.
				</p>
			</div>

			{bootError && (
				<p className="state state-error" role="alert">
					{bootError}
				</p>
			)}

			<div className="playground-grid">
				<ChatForm
					models={models}
					config={config}
					model={model}
					systemPrompt={systemPrompt}
					message={message}
					thinking={thinking}
					loading={loading}
					onModel={setModel}
					onSystemPrompt={setSystemPrompt}
					onMessage={setMessage}
					onThinking={setThinking}
					onSubmit={submit}
					onStop={() => abort.current?.abort()}
				/>
				<div className="playground-output">
					<ResponsePanel
						ref={panel}
						loading={loading}
						error={error}
						text={text}
						data={data}
					/>
					<RequestStats records={records} />
				</div>
			</div>
		</div>
	);
}
