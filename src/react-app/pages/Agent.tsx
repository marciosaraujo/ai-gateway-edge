import { useEffect, useRef, useState } from "react";
import { ModelSelector } from "../components/ModelSelector";
import { ApiError, api } from "../lib/api";
import { formatMs, formatUsd, humanize } from "../lib/format";
import { revealOutput } from "../lib/scroll";
import type { AgentEvent, ModelInfo, ScenarioInfo } from "../lib/types";

type EventOf<T extends AgentEvent["type"]> = Extract<AgentEvent, { type: T }>;

export function Agent() {
	const [scenarios, setScenarios] = useState<ScenarioInfo[]>([]);
	const [models, setModels] = useState<ModelInfo[]>([]);
	const [scenarioId, setScenarioId] = useState("");
	const [model, setModel] = useState("");
	const [events, setEvents] = useState<AgentEvent[]>([]);
	const [running, setRunning] = useState(false);
	const [error, setError] = useState<string | null>(null);
	// Bumped per run so the approval card starts clean every time.
	const [runId, setRunId] = useState(0);
	const abort = useRef<AbortController | null>(null);
	const trace = useRef<HTMLElement>(null);

	useEffect(() => {
		let active = true;
		Promise.all([api.scenarios(), api.models(), api.config()])
			.then(([s, m, c]) => {
				if (!active) return;
				setScenarios(s.data!.scenarios);
				setScenarioId(s.data!.scenarios[0]?.id ?? "");
				setModels(m.data!.models);
				setModel(c.data!.defaultModel);
			})
			.catch(() => active && setError("Could not load the incidents."));
		return () => {
			active = false;
			abort.current?.abort();
		};
	}, []);

	const scenario = scenarios.find((s) => s.id === scenarioId);
	const diagnosis = events.find((e) => e.type === "diagnosis");
	const done = events.find((e) => e.type === "done");

	function pick(id: string) {
		setScenarioId(id);
		setEvents([]);
		setError(null);
	}

	async function run() {
		const controller = new AbortController();
		abort.current = controller;
		setRunning(true);
		setError(null);
		setEvents([]);
		setRunId((n) => n + 1);
		revealOutput(trace.current);
		try {
			let finished = false;
			for await (const e of api.runAgent(
				scenarioId,
				model,
				controller.signal,
			)) {
				if (e.type === "error") throw new ApiError(e.code, e.message, "");
				finished ||= e.type === "done";
				setEvents((prev) => [...prev, e]);
			}
			if (!finished)
				throw new ApiError("network_error", "The connection was cut.", "");
		} catch (err) {
			if (controller.signal.aborted) return;
			setError(err instanceof ApiError ? err.message : "Something went wrong.");
		} finally {
			setRunning(false);
		}
	}

	return (
		<div className="page agent">
			<h1>SRE agent</h1>
			<p className="lede">
				Pick an incident and watch an LLM investigate it: which tools it calls,
				what it reads and what each step costs. The incidents are simulated; the
				model calls are real.
			</p>

			<div className="playground-grid">
				<div className="chat-form">
					<label className="field">
						<span className="field-label">Incident</span>
						<select
							value={scenarioId}
							onChange={(e) => pick(e.target.value)}
							disabled={running}
							aria-label="incident"
						>
							{scenarios.map((s) => (
								<option key={s.id} value={s.id}>
									{s.title}
								</option>
							))}
						</select>
					</label>
					<ModelSelector
						models={models}
						value={model}
						onChange={setModel}
						disabled={running}
					/>
					{running ? (
						<button
							type="button"
							className="stop"
							onClick={() => abort.current?.abort()}
						>
							Stop
						</button>
					) : (
						<button
							type="button"
							className="primary"
							onClick={run}
							disabled={!scenario || !model}
						>
							Investigate
						</button>
					)}
				</div>

				<div className="playground-output">
					<section className="response-panel" ref={trace} aria-busy={running}>
						<h2 className="panel-title">Investigation</h2>
						{scenario && (
							<p className="alert-line">
								<strong>Alert</strong> {scenario.alert}
							</p>
						)}
						<ol className="trace">
							{events.map((e, i) =>
								e.type === "step" ? (
									<StepLine key={i} e={e} />
								) : e.type === "tool" ? (
									<ToolLine key={i} e={e} />
								) : null,
							)}
						</ol>
						{running && !diagnosis && (
							<p className="state" role="status">
								Thinking…
							</p>
						)}
						{error && (
							<p className="state state-error" role="alert">
								{error}
							</p>
						)}
						{done && (
							<dl className="response-meta">
								<Stat label="Steps" value={done.steps} />
								<Stat label="Tool calls" value={done.toolCalls} />
								<Stat
									label="Tokens in / out"
									value={`${done.usage.inputTokens} / ${done.usage.outputTokens}`}
								/>
								<Stat label="Cost" value={formatUsd(done.usage.costUsd)} />
								<Stat label="Time" value={formatMs(done.durationMs)} />
							</dl>
						)}
					</section>

					{diagnosis && (
						<DiagnosisCard key={runId} e={diagnosis} scenarioId={scenarioId} />
					)}
				</div>
			</div>
		</div>
	);
}

function Stat({ label, value }: { label: string; value: string | number }) {
	return (
		<div>
			<dt>{label}</dt>
			<dd>{value}</dd>
		</div>
	);
}

function StepLine({ e }: { e: EventOf<"step"> }) {
	return (
		<li className="trace-step">
			<strong>Step {e.step}</strong>
			<span>
				{e.servedBy} · {formatMs(e.durationMs)} ·{" "}
				{e.usage.inputTokens + e.usage.outputTokens} tokens ·{" "}
				{formatUsd(e.usage.costUsd)}
				{e.fallbackFrom && ` · fallback from ${e.fallbackFrom}`}
			</span>
		</li>
	);
}

function ToolLine({ e }: { e: EventOf<"tool"> }) {
	const rejected = e.name === "submit_diagnosis";
	const args = Object.entries(e.args)
		.map(([k, v]) => `${k}: ${JSON.stringify(v)}`)
		.join(", ");
	return (
		<li className={e.ok ? "trace-tool" : "trace-tool err"}>
			<details open={!e.ok}>
				<summary>
					<code>
						{e.name}({rejected ? "…" : args})
					</code>
					{!e.ok && (rejected ? " rejected by a guardrail" : " failed")}
				</summary>
				<pre>{e.output}</pre>
			</details>
		</li>
	);
}

function DiagnosisCard({
	e,
	scenarioId,
}: {
	e: EventOf<"diagnosis">;
	scenarioId: string;
}) {
	const { category, service, rootCause, action } = e.diagnosis;
	const [outcome, setOutcome] = useState<
		"pending" | "sending" | "rejected" | "recovered" | "unchanged" | "failed"
	>("pending");

	async function approve() {
		setOutcome("sending");
		try {
			const res = await api.approveAction(scenarioId, action, service);
			setOutcome(res.data!.recovered ? "recovered" : "unchanged");
		} catch {
			setOutcome("failed");
		}
	}

	return (
		<section className="response-panel">
			<h2 className="panel-title">Diagnosis</h2>
			<p>
				<strong>{humanize(category)}</strong> in <code>{service}</code>
			</p>
			<p>{rootCause}</p>

			<h3>Evidence</h3>
			<ul className="evidence">
				{e.evidence.map((ev, i) => (
					<li key={i} className={ev.grounded ? "ok" : "err"}>
						<code>{ev.quote}</code>
						<small>
							{ev.grounded
								? "found in tool output"
								: "not found in tool output"}
						</small>
					</li>
				))}
			</ul>

			<p className={e.correct ? "verdict ok" : "verdict err"}>
				{e.correct
					? "Matches the known root cause."
					: `Wrong. Known root cause: ${humanize(e.expected.category)} in ${e.expected.service}.`}
			</p>

			<h3>Recommended action</h3>
			<p>
				<strong>{humanize(action)}</strong> on <code>{service}</code>. The agent
				cannot run it: a person has to approve.
			</p>
			{(outcome === "pending" || outcome === "sending") && (
				<div className="cta-row">
					<button
						type="button"
						className="primary"
						onClick={approve}
						disabled={outcome === "sending"}
					>
						Approve (simulated)
					</button>
					<button
						type="button"
						onClick={() => setOutcome("rejected")}
						disabled={outcome === "sending"}
					>
						Reject
					</button>
				</div>
			)}
			<p role="status">
				{outcome === "recovered" && "Simulated: the service recovered."}
				{outcome === "unchanged" &&
					"Simulated: no improvement. This was not the right fix."}
				{outcome === "rejected" && "Rejected. Nothing was changed."}
				{outcome === "failed" && "Could not send the approval."}
			</p>
		</section>
	);
}
