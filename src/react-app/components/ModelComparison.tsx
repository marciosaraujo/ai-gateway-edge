import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { scenarios, type Scenario } from "../data/playground";
import { ApiError, api } from "../lib/api";
import { formatMs, formatUsd } from "../lib/format";
import type {
	ChatData,
	ChatRequest,
	ModelInfo,
	PublicConfig,
	ThinkingLevel,
} from "../lib/types";
import { ModelSelector } from "./ModelSelector";

type Settings = { model: string; thinking: ThinkingLevel };
type Result = {
	requested: Settings;
	text: string;
	data?: ChatData;
	status: string;
};

async function run(
	request: ChatRequest & Settings,
	signal: AbortSignal,
	update: (patch: Partial<Result>) => void,
) {
	let text = "";
	try {
		for await (const event of api.chat(request, signal)) {
			if (signal.aborted) break;
			if (event.type === "text") {
				text += event.text;
				update({ text });
			} else if (event.type === "error") {
				throw new ApiError(event.code, event.message, event.requestId);
			} else {
				update({
					data: event.data,
					text: event.data.text,
					status: event.data.truncated ? "Output limit reached" : "Completed",
				});
				return;
			}
		}
		update({
			status: signal.aborted
				? "Stopped · usage unconfirmed"
				: "Connection interrupted",
		});
	} catch (err) {
		update({
			status: signal.aborted
				? "Stopped · usage unconfirmed"
				: err instanceof ApiError && err.code === "budget_exceeded"
					? "Daily budget cannot cover this run"
					: err instanceof ApiError
						? err.message
						: "Request failed. Check your connection.",
		});
	}
}

export function ModelComparison({
	models,
	config,
	initialScenario,
}: {
	models: ModelInfo[];
	config: PublicConfig;
	initialScenario?: Scenario;
}) {
	const first =
		models.find((m) => m.id === config.defaultModel)?.id ?? models[0]?.id ?? "";
	const initialThinking = config.thinkingLevels[0] ?? "low";
	const [a, setA] = useState<Settings>({
		model: first,
		thinking: initialThinking,
	});
	const [b, setB] = useState<Settings>({
		model: models.find((m) => m.id !== first)?.id ?? first,
		thinking:
			config.thinkingLevels[1] && models.length === 1
				? config.thinkingLevels[1]
				: initialThinking,
	});
	const [scenarioId, setScenarioId] = useState(initialScenario?.id ?? "");
	const [system, setSystem] = useState(initialScenario?.system ?? "");
	const [message, setMessage] = useState(initialScenario?.message ?? "");
	const [confirm, setConfirm] = useState(false);
	const [results, setResults] = useState<Result[]>([]);
	const [busy, setBusy] = useState(false);
	const active = useRef<AbortController | null>(null);
	useEffect(() => () => active.current?.abort(), []);
	const same = a.model === b.model && a.thinking === b.thinking;
	const valid = Boolean(
		a.model &&
		b.model &&
		!same &&
		message.trim() &&
		message.length <= config.maxMessageLength,
	);
	const label = (id: string) => models.find((m) => m.id === id)?.label ?? id;

	async function compare() {
		if (active.current || !valid || !confirm) return;
		const controller = new AbortController();
		active.current = controller;
		setBusy(true);
		setConfirm(false);
		const settings = [a, b];
		setResults(
			settings.map((requested) => ({ requested, text: "", status: "Waiting" })),
		);
		try {
			for (const [index, requested] of settings.entries()) {
				const update = (patch: Partial<Result>) =>
					setResults((previous) =>
						previous.map((result, i) =>
							i === index ? { ...result, ...patch } : result,
						),
					);
				if (controller.signal.aborted) {
					update({ status: "Skipped" });
					continue;
				}
				update({ status: "Running" });
				await run(
					{ ...requested, message, systemPrompt: system || undefined },
					controller.signal,
					update,
				);
			}
		} finally {
			active.current = null;
			setBusy(false);
		}
	}

	return (
		<section aria-label="Model comparison">
			<form
				className="chat-form"
				onSubmit={(event) => {
					event.preventDefault();
					void compare();
				}}
			>
				<h2 className="panel-title">Compare two runs</h2>
				<p>
					Use the same prompt for both runs. Change the model or thinking level
					to see how it affects the answer and usage.
				</p>
				<fieldset
					disabled={busy}
					className="comparison-fields"
					onChange={() => setConfirm(false)}
				>
					<label className="field">
						Scenario
						<select
							value={scenarioId}
							onChange={(event) => {
								const example = scenarios.find(
									(s) => s.id === event.target.value,
								);
								setScenarioId(event.target.value);
								setSystem(example?.system ?? "");
								setMessage(example?.message ?? "");
							}}
						>
							<option value="">Custom prompt</option>
							{scenarios.map((s) => (
								<option key={s.id} value={s.id}>
									{s.title}
								</option>
							))}
						</select>
					</label>
					<label className="field">
						System prompt (optional)
						<textarea
							rows={2}
							value={system}
							onChange={(e) => setSystem(e.target.value)}
						/>
					</label>
					<label className="field">
						Message
						<textarea
							required
							rows={4}
							maxLength={config.maxMessageLength}
							value={message}
							onChange={(e) => setMessage(e.target.value)}
						/>
					</label>
					<div className="comparison-columns">
						{[
							{ name: "Run A", value: a, change: setA },
							{ name: "Run B", value: b, change: setB },
						].map(({ name, value, change }) => (
							<fieldset className="lab-review" key={name}>
								<legend>{name}</legend>
								<ModelSelector
									models={models}
									value={value.model}
									onChange={(model) => change({ ...value, model })}
								/>
								<label className="field">
									Thinking level
									<select
										value={value.thinking}
										onChange={(e) =>
											change({
												...value,
												thinking: e.target.value as ThinkingLevel,
											})
										}
									>
										{config.thinkingLevels.map((level) => (
											<option key={level}>{level}</option>
										))}
									</select>
								</label>
							</fieldset>
						))}
					</div>
				</fieldset>
				{same && (
					<p className="field-hint">
						Choose a different model or thinking level for Run B.
					</p>
				)}
				<p className="field-hint">
					Use synthetic data. Both runs use the shared{" "}
					{formatUsd(config.dailyBudgetUsd)} daily budget. Cost depends on usage
					and fallback.
				</p>
				<label>
					<input
						type="checkbox"
						checked={confirm}
						disabled={busy || !valid}
						onChange={(e) => setConfirm(e.target.checked)}
					/>{" "}
					I want to send two model requests.
				</label>
				{busy ? (
					<button
						type="button"
						className="stop"
						onClick={() => active.current?.abort()}
					>
						Stop comparison
					</button>
				) : (
					<button
						type="submit"
						className="primary"
						disabled={!valid || !confirm}
					>
						Run comparison
					</button>
				)}
			</form>
			{results.length > 0 && (
				<>
					<div
						className="comparison-table"
						role="region"
						aria-label="Comparison metrics"
						tabIndex={0}
					>
						<table>
							<caption>Comparison metrics</caption>
							<thead>
								<tr>
									<th scope="col">Metric</th>
									{results.map((r, i) => (
										<th scope="col" key={i}>
											{i === 0 ? "Run A" : "Run B"} · {label(r.requested.model)}
										</th>
									))}
								</tr>
							</thead>
							<tbody>
								{(
									[
										["Status", (r: Result) => r.status],
										["Thinking requested", (r: Result) => r.requested.thinking],
										["Served by", (r: Result) => r.data?.servedBy],
										[
											"Latency",
											(r: Result) => r.data && formatMs(r.data.durationMs),
										],
										["Input tokens", (r: Result) => r.data?.usage.inputTokens],
										[
											"Output tokens",
											(r: Result) => r.data?.usage.outputTokens,
										],
										[
											"Cost",
											(r: Result) => r.data && formatUsd(r.data.usage.costUsd),
										],
										[
											"Estimated cost per 1,000 similar runs",
											(r: Result) =>
												r.data && formatUsd(r.data.usage.costUsd * 1000),
										],
									] as const
								).map(([metric, cell]) => (
									<tr key={metric}>
										<th scope="row">{metric}</th>
										{results.map((r, i) => (
											<td key={i}>{cell(r) ?? "—"}</td>
										))}
									</tr>
								))}
							</tbody>
						</table>
					</div>
					<div className="comparison-columns">
						{results.map((r, i) => (
							<article className="response-panel" key={i}>
								<h3 className="panel-title">
									{i === 0 ? "Run A" : "Run B"} response
								</h3>
								<p role="status">{r.status}</p>
								{r.data?.fallbackFrom && (
									<p className="notice">
										Fallback from {r.data.fallbackFrom} to {r.data.model}.
									</p>
								)}
								{r.text && (
									<div className="response-text">
										<Markdown remarkPlugins={[remarkGfm]}>{r.text}</Markdown>
									</div>
								)}
							</article>
						))}
					</div>
				</>
			)}
		</section>
	);
}
