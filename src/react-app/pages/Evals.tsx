import evals from "../data/evals.json";
import { formatMs, formatUsd, humanize } from "../lib/format";

interface CaseResult {
	id: string;
	title: string;
	correct: boolean;
	answer: string;
}

export interface EvalRun {
	model: string;
	label: string;
	correct: number;
	actionCorrect: number;
	total: number;
	groundedPct: number;
	avgCostUsd: number;
	avgMs: number;
	cases: CaseResult[];
}

const { ranAt, runs } = evals as { ranAt: string | null; runs: EvalRun[] };

export function Evals() {
	return (
		<div className="page architecture">
			<h1>Evals</h1>
			<p className="lede">
				Every model runs the same incidents, each with a known root cause. A
				case counts only if the agent gets both the cause and the service right.
			</p>

			{runs.length === 0 ? (
				<p className="state">No published run yet.</p>
			) : (
				<>
					<section>
						<h2>By model</h2>
						<div className="table-scroll">
							<table className="endpoints">
								<thead>
									<tr>
										<th>Model</th>
										<th>Root cause</th>
										<th>Right action</th>
										<th>Grounded quotes</th>
										<th>Cost / incident</th>
										<th>Time / incident</th>
									</tr>
								</thead>
								<tbody>
									{runs.map((r) => (
										<tr key={r.model}>
											<td>{r.label}</td>
											<td>
												{r.correct}/{r.total}
											</td>
											<td>
												{r.actionCorrect}/{r.total}
											</td>
											<td>{r.groundedPct}%</td>
											<td>{formatUsd(r.avgCostUsd)}</td>
											<td>{formatMs(r.avgMs)}</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
						<p className="state">
							Run on {ranAt?.slice(0, 10)}, one graded answer per incident.
							Provider timeouts are retried and left out of these numbers. With{" "}
							{runs[0].total} incidents, a gap of one or two cases between
							models is noise.
						</p>
					</section>

					<section>
						<h2>By incident</h2>
						<div className="table-scroll">
							<table className="endpoints">
								<thead>
									<tr>
										<th>Incident</th>
										{runs.map((r) => (
											<th key={r.model}>{r.label}</th>
										))}
									</tr>
								</thead>
								<tbody>
									{runs[0].cases.map((c, i) => (
										<tr key={c.id}>
											<td>{c.title}</td>
											{runs.map((r) => (
												<td key={r.model}>
													{r.cases[i].correct
														? "Correct"
														: `Missed: ${humanize(r.cases[i].answer)}`}
												</td>
											))}
										</tr>
									))}
								</tbody>
							</table>
						</div>
					</section>
				</>
			)}

			<section>
				<h2>How it is graded</h2>
				<ul className="bullets">
					<li>
						Root cause and service are compared with labels in code. No LLM
						judges another LLM.
					</li>
					<li>
						Quotes are checked against what the tools returned. A bad quote goes
						back to the model, so the column shows the final answer, after that
						check.
					</li>
					<li>
						Several incidents include traps: an unrelated recent deploy, a
						victim service that alerts first, and a log line that tries to
						hijack the agent.
					</li>
					<li>
						The run goes through the same public endpoint visitors use:{" "}
						<code>npm run evals</code>.
					</li>
				</ul>
			</section>
		</div>
	);
}
