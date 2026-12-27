import { formatUsd, formatMs } from "../lib/format";
import type { RequestRecord } from "../lib/types";

interface Props {
	records: RequestRecord[];
}

// Session-only history of calls made from this browser tab. Nothing is
// persisted server-side.
export function RequestStats({ records }: Props) {
	if (records.length === 0) return null;

	const ok = records.filter((r) => r.ok).length;
	const avg = Math.round(
		records.reduce((s, r) => s + r.durationMs, 0) / records.length,
	);

	return (
		<section className="request-stats">
			<h2 className="panel-title">Session activity</h2>
			<div className="stat-row">
				<div className="stat">
					<span className="stat-value">{records.length}</span>
					<span className="stat-label">calls</span>
				</div>
				<div className="stat">
					<span className="stat-value">{ok}</span>
					<span className="stat-label">ok</span>
				</div>
				<div className="stat">
					<span className="stat-value">{records.length - ok}</span>
					<span className="stat-label">errors</span>
				</div>
				<div className="stat">
					<span className="stat-value">{avg}</span>
					<span className="stat-label">avg ms</span>
				</div>
				<div className="stat">
					<span className="stat-value">
						{formatUsd(records.reduce((s, r) => s + r.costUsd, 0))}
					</span>
					<span className="stat-label">reported cost</span>
				</div>
			</div>
			<small className="field-hint">
				Latest {Math.min(records.length, 8)} of {records.length} completed or
				failed calls. Totals exclude stopped requests. Leaving Playground clears
				this history.
			</small>
			<ul className="stat-history">
				{records.slice(0, 8).map((r) => (
					<li key={r.requestId} className={r.ok ? "ok" : "err"}>
						<strong>{r.title}</strong>
						<time dateTime={r.at}>{new Date(r.at).toLocaleTimeString()}</time>
						<span>
							{r.model} · {r.thinking} thinking
						</span>
						<span>
							{r.ok ? (
								<>
									{formatMs(r.durationMs)} · {r.tokens} tokens ·{" "}
									{formatUsd(r.costUsd)}
								</>
							) : (
								(r.errorCode ?? "error")
							)}
						</span>
					</li>
				))}
			</ul>
		</section>
	);
}
