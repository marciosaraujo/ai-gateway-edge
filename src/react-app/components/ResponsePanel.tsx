import type { Ref } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { formatMs, formatUsd } from "../lib/format";
import type { ChatData } from "../lib/types";

interface Props {
	loading: boolean;
	error: string | null;
	text: string;
	data: ChatData | null;
	ref?: Ref<HTMLElement>;
}

export function ResponsePanel({ loading, error, text, data, ref }: Props) {
	return (
		<section className="response-panel" ref={ref} aria-busy={loading}>
			<h2 className="panel-title">Response</h2>

			{loading && !text && (
				<p className="state" role="status">
					Waiting for the model…
				</p>
			)}

			{!loading && !error && !text && (
				<p className="state">Pick an example or write a prompt.</p>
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
				</>
			)}
		</section>
	);
}
