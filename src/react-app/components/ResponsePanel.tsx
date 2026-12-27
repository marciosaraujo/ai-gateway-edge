import { CopyButton } from "./CopyButton";
import type { Scenario } from "../data/playground";
import type { Ref } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { formatMs, formatUsd } from "../lib/format";
import type { ChatData } from "../lib/types";

interface Props {
	requestId?: string;
	requestedModel?: string;
	scenario?: Scenario;
	thinking?: string;
	onRestore: () => void;
	loading: boolean;
	error: string | null;
	text: string;
	data: ChatData | null;
	ref?: Ref<HTMLElement>;
}

export function ResponsePanel({
	loading,
	error,
	text,
	data,
	ref,
	scenario,
	thinking,
	onRestore,
	requestId,
	requestedModel,
}: Props) {
	return (
		<section className="response-panel" ref={ref} aria-busy={loading}>
			<h2 className="panel-title">Response</h2>

			{loading && !text && (
				<p className="state" role="status">
					Waiting for the model…
				</p>
			)}

			{!loading && !error && !text && (
				<p className="state">
					Review your prompt and select Send to gateway. Your answer will appear
					here as it streams.
				</p>
			)}

			{text && (
				<div className="response-text">
					<Markdown remarkPlugins={[remarkGfm]}>{text}</Markdown>
				</div>
			)}

			{error && (
				<p className="state state-error" role="alert">
					{error}
				</p>
			)}

			{data && (
				<>
					{data.fallbackFrom && (
						<p className="notice">
							{data.fallbackFrom} was unavailable, so the gateway fell back to{" "}
							{data.model}.
						</p>
					)}
					{data.truncated && (
						<p className="notice">The answer hit the output token limit.</p>
					)}
					<dl className="response-meta">
						<div>
							<dt>Thinking requested</dt>
							<dd>{thinking}</dd>
						</div>
						<div>
							<dt>Served by</dt>
							<dd>{data.servedBy}</dd>
						</div>
						<div>
							<dt>Latency</dt>
							<dd>{formatMs(data.durationMs)}</dd>
						</div>
						<div>
							<dt>Tokens in / out</dt>
							<dd>
								{data.usage.inputTokens} / {data.usage.outputTokens}
							</dd>
						</div>
						<div>
							<dt>Cost</dt>
							<dd>{formatUsd(data.usage.costUsd)}</dd>
						</div>
					</dl>
					<details className="lab-help lab-request">
						<summary>Request details</summary>
						<dl className="response-meta">
							<div>
								<dt>Requested model</dt>
								<dd>{requestedModel}</dd>
							</div>
							<div>
								<dt>Gateway model</dt>
								<dd>{data.model}</dd>
							</div>
							<div>
								<dt>Request ID</dt>
								<dd>
									<code>{requestId}</code>
								</dd>
							</div>
						</dl>
					</details>
					<div className="lab-actions">
						<CopyButton label="Copy response" value={text} />
						<button type="button" className="chip" onClick={onRestore}>
							Restore last inputs
						</button>
					</div>
					{scenario && (
						<fieldset className="lab-review">
							<legend>What to look for</legend>
							<small>Self-review for the original scenario</small>
							{scenario.checks.map((check) => (
								<label key={check}>
									<input type="checkbox" /> {check}
								</label>
							))}
						</fieldset>
					)}
					<p className="lab-next">
						<strong>Try next</strong>{" "}
						{scenario?.experiment ??
							"Change only the model or thinking level. Compare the cost and latency in session activity."}
					</p>
				</>
			)}
		</section>
	);
}
