// Runs every incident on every model through the public agent endpoint and
// writes the results the Evals page shows. Spends real money: raise
// DAILY_BUDGET_USD in .dev.vars first (about 5 covers a full run).
//
//   npm run dev                              (in another terminal)
//   npm run evals [-- http://localhost:5173]
import { writeFile } from "node:fs/promises";

const base = process.argv[2] ?? "http://localhost:5173";
const OUT = new URL("../src/react-app/data/evals.json", import.meta.url);
const CONCURRENCY = 4; // Per model.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const get = async (path) => {
	const res = await fetch(`${base}/api${path}`);
	if (!res.ok) throw new Error(`GET ${path}: HTTP ${res.status}`);
	return (await res.json()).data;
};

async function investigate(scenarioId, model) {
	for (;;) {
		const res = await fetch(`${base}/api/agent`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ scenarioId, model }),
		});
		if (res.status === 429) {
			await sleep(1000 * Number(res.headers.get("retry-after") ?? 10));
			continue;
		}
		const text = await res.text();
		if (!res.ok) throw new Error(`${scenarioId}: ${text}`);
		return text
			.split("\n")
			.filter((l) => l.startsWith("data:"))
			.map((l) => JSON.parse(l.slice(5)));
	}
}

// Not reaching a diagnosis is the model's miss and counts as one. Anything else
// (outage, budget, fallback to another model) would corrupt the comparison, so
// it is retried and, if it persists, aborts the run.
async function runCase(model, s) {
	let problem;
	for (let attempt = 1; attempt <= 3; attempt++) {
		const events = await investigate(s.id, model);
		const find = (type) => events.find((e) => e.type === type);
		const steps = events.filter((e) => e.type === "step");
		const error = find("error");
		if (error && error.code !== "no_diagnosis") problem = error.code;
		else if (steps.some((e) => e.model !== model)) problem = "fallback model";
		else if (!error && !find("done")) problem = "incomplete stream";
		else {
			const d = find("diagnosis");
			const result = {
				id: s.id,
				title: s.title,
				correct: d?.correct ?? false,
				answer: d
					? `${d.diagnosis.category} in ${d.diagnosis.service}`
					: "no diagnosis",
				actionCorrect: d?.actionCorrect ?? false,
				quotes: d?.evidence.length ?? 0,
				grounded: d?.evidence.filter((e) => e.grounded).length ?? 0,
				costUsd: steps.reduce((sum, e) => sum + e.usage.costUsd, 0),
				ms: steps.reduce((sum, e) => sum + e.durationMs, 0),
				servedBy: steps[0].servedBy,
			};
			console.log(
				`${result.correct ? "ok  " : "MISS"} ${model} ${s.id}: ${result.answer}`,
			);
			return result;
		}
		console.log(`retry ${model} ${s.id}: ${problem}`);
		await sleep(3000 * attempt);
	}
	throw new Error(`${model} / ${s.id}: ${problem}`);
}

async function runModel({ id, label }, scenarios) {
	const cases = [];
	for (let i = 0; i < scenarios.length; i += CONCURRENCY)
		cases.push(
			...(await Promise.all(
				scenarios.slice(i, i + CONCURRENCY).map((s) => runCase(id, s)),
			)),
		);
	const sum = (key) => cases.reduce((total, c) => total + Number(c[key]), 0);
	return {
		model: id,
		label,
		servedBy: [...new Set(cases.map((c) => c.servedBy))].join(", "),
		correct: sum("correct"),
		actionCorrect: sum("actionCorrect"),
		total: cases.length,
		groundedPct: Math.round((100 * sum("grounded")) / (sum("quotes") || 1)),
		avgCostUsd: sum("costUsd") / cases.length,
		avgMs: Math.round(sum("ms") / cases.length),
		cases: cases.map(({ id, title, correct, answer }) => ({
			id,
			title,
			correct,
			answer,
		})),
	};
}

const [{ models }, { scenarios }] = await Promise.all([
	get("/models"),
	get("/agent/scenarios"),
]);
const runs = await Promise.all(models.map((m) => runModel(m, scenarios)));
await writeFile(
	OUT,
	JSON.stringify({ ranAt: new Date().toISOString(), runs }, null, "\t") + "\n",
);
console.table(
	runs.map(({ label, servedBy, correct, total, avgCostUsd, avgMs }) => ({
		label,
		servedBy,
		correct: `${correct}/${total}`,
		avgCostUsd,
		avgMs,
	})),
);
