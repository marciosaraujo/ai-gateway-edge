import { GatewayFlow } from "../components/GatewayFlow";
import { ModelComparison } from "../components/ModelComparison";
import { Link, useSearchParams } from "react-router-dom";
import { scenarios, type Scenario } from "../data/playground";
import { ScenarioCatalog } from "../components/ScenarioCatalog";
import { useEffect, useRef, useState } from "react";
import { ChatForm } from "../components/ChatForm";
import { RequestStats } from "../components/RequestStats";
import { ResponsePanel } from "../components/ResponsePanel";
import { ApiError, api } from "../lib/api";
import { revealOutput } from "../lib/scroll";
import type {
	ChatData,
	ChatRequest,
	ModelInfo,
	PublicConfig,
	RequestRecord,
	ThinkingLevel,
} from "../lib/types";

export function Playground() {
	const [params] = useSearchParams();
	const scenario = scenarios.find((s) => s.id === params.get("scenario"));
	const compare = params.get("mode") === "compare";
	const free = params.get("mode") === "free";
	const [records, setRecords] = useState<RequestRecord[]>([]);
	useEffect(() => {
		window.scrollTo(0, 0);
	}, [scenario, free, compare]);
	return (
		<div className="page playground">
			<header className="playground-head">
				<h1>Playground</h1>
				<p className="lede">
					Investigate simulated incidents with real models. See what each answer
					costs in tokens, time and dollars.
				</p>
				<div className="chips">
					<Link
						className="chip"
						aria-current={!free && !compare ? "page" : undefined}
						to="/playground"
					>
						Guided scenarios
					</Link>
					<Link
						className="chip"
						aria-current={free ? "page" : undefined}
						to="?mode=free"
					>
						Free playground
					</Link>
					<Link
						className="chip"
						aria-current={compare ? "page" : undefined}
						to={
							scenario
								? "?mode=compare&scenario=" + scenario.id
								: "?mode=compare"
						}
					>
						Compare models
					</Link>
				</div>
			</header>
			<GatewayFlow />
			{free || compare || scenario ? (
				<Experiment
					key={compare ? "compare" : free ? "free" : scenario?.id}
					compare={compare}
					scenario={free ? undefined : scenario}
					records={records}
					onRecord={(r) => setRecords((prev) => [r, ...prev])}
				/>
			) : (
				<>
					{params.has("scenario") && (
						<p role="alert">Unknown scenario. Choose one below.</p>
					)}
					<ScenarioCatalog />
				</>
			)}
		</div>
	);
}

function Experiment({
	compare,
	scenario,
	records,
	onRecord,
}: {
	compare: boolean;
	scenario?: Scenario;
	records: RequestRecord[];
	onRecord: (r: RequestRecord) => void;
}) {
	const [models, setModels] = useState<ModelInfo[]>([]);
	const [config, setConfig] = useState<PublicConfig | null>(null);
	const [bootError, setBootError] = useState<string | null>(null);

	const [model, setModel] = useState("");
	const [systemPrompt, setSystemPrompt] = useState(scenario?.system ?? "");
	const [message, setMessage] = useState(scenario?.message ?? "");
	const [thinking, setThinking] = useState<ThinkingLevel>("low");

	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [text, setText] = useState("");
	const [requestId, setRequestId] = useState("");
	const [data, setData] = useState<ChatData | null>(null);

	const [last, setLast] = useState<ChatRequest | null>(null);
	function restore() {
		if (!last) return;
		setModel(last.model);
		setThinking(last.thinking ?? "low");
		setSystemPrompt(last.systemPrompt ?? "");
		setMessage(last.message);
		document.querySelector<HTMLTextAreaElement>(".chat-form textarea")?.focus();
	}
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
		const request = {
			model,
			systemPrompt: systemPrompt || undefined,
			message,
			thinking,
		};
		setLast(request);
		setLoading(true);
		setError(null);
		setText("");
		setData(null);
		setRequestId("");
		revealOutput(panel.current);

		const record = (r: Partial<RequestRecord>) =>
			onRecord({
				requestId: crypto.randomUUID(),
				title: scenario?.title ?? "Free playground",
				thinking,
				model,
				ok: false,
				durationMs: Date.now() - started,
				costUsd: 0,
				at: new Date().toISOString(),
				...r,
			});

		try {
			let finished = false;
			const events = api.chat(request, controller.signal);
			for await (const e of events) {
				if (e.type === "text") {
					setText((t) => t + e.text);
				} else if (e.type === "error") {
					throw new ApiError(e.code, e.message, e.requestId);
				} else {
					finished = true;
					setText(e.data.text);
					setData(e.data);
					setRequestId(e.requestId);
					record({
						requestId: e.requestId,
						model: e.data.servedBy,
						tokens: e.data.usage.inputTokens + e.data.usage.outputTokens,
						ok: true,
						durationMs: e.data.durationMs,
						costUsd: e.data.usage.costUsd,
					});
				}
			}
			if (!finished)
				throw new ApiError("network_error", "The connection was cut.", "");
		} catch (err) {
			if (controller.signal.aborted) {
				setError(
					"Stopped. Any text shown is incomplete. Usage is unconfirmed.",
				);
				return;
			}
			const isApi = err instanceof ApiError;
			const code = isApi ? err.code : "network_error";
			const guidance: Record<string, string> = {
				budget_exceeded:
					"The shared daily budget cannot cover this request. Try a smaller prompt or less expensive model, or come back after the daily reset.",
				upstream_rate_limited:
					"The model is busy. Wait a moment or choose another model.",
				network_error:
					"Connection interrupted. Check your connection before sending again.",
			};
			setError(
				guidance[code] ??
					(isApi ? err.message : "Request failed. Review your inputs."),
			);
			record({ errorCode: isApi ? err.code : "network_error" });
		} finally {
			setLoading(false);
		}
	}

	if (compare)
		return bootError ? (
			<p role="alert">{bootError}</p>
		) : config ? (
			<ModelComparison
				models={models}
				config={config}
				initialScenario={scenario}
			/>
		) : (
			<p role="status">Loading models…</p>
		);

	return (
		<>
			{scenario && (
				<section className="lab-guide">
					<small>
						{scenario.category} · {scenario.difficulty}
					</small>
					<h2>{scenario.title}</h2>
					<p>
						{scenario.objective} {scenario.focus}
					</p>
					<ol>
						<li>Review or edit the sample data and instructions.</li>
						<li>Send to gateway to run the experiment.</li>
						<li>Change one setting and compare results.</li>
					</ol>
				</section>
			)}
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
						requestId={requestId}
						requestedModel={last?.model}
						scenario={scenario}
						thinking={last?.thinking}
						onRestore={restore}
					/>
					<RequestStats records={records} />
				</div>
			</div>
		</>
	);
}
