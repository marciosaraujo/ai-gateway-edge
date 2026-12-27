import { CopyButton } from "./CopyButton";
import { type FormEvent } from "react";
import type { ModelInfo, PublicConfig, ThinkingLevel } from "../lib/types";
import { ModelSelector } from "./ModelSelector";

interface Props {
	models: ModelInfo[];
	config: PublicConfig | null;
	model: string;
	systemPrompt: string;
	message: string;
	thinking: ThinkingLevel;
	loading: boolean;
	onModel: (v: string) => void;
	onSystemPrompt: (v: string) => void;
	onMessage: (v: string) => void;
	onThinking: (v: ThinkingLevel) => void;
	onSubmit: () => void;
	onStop: () => void;
}

export function ChatForm(props: Props) {
	const { config, message, loading } = props;
	const maxLen = config?.maxMessageLength ?? 8000;
	const canSubmit = message.trim().length > 0 && props.model !== "" && !loading;

	function handleSubmit(e: FormEvent) {
		e.preventDefault();
		if (canSubmit) props.onSubmit();
	}

	return (
		<form className="chat-form" onSubmit={handleSubmit}>
			<details className="lab-help">
				<summary>How to use these controls</summary>
				<p>
					Choose a model to balance speed and cost. The system prompt sets the
					rules. The message contains your question and sample data.
				</p>
				<p>
					Start with low thinking. Change one setting at a time and compare the
					response, latency and token usage.
				</p>
			</details>
			<ModelSelector
				models={props.models}
				value={props.model}
				onChange={props.onModel}
				disabled={loading}
			/>

			<label className="field">
				<span className="field-label">System prompt (optional)</span>
				<textarea
					rows={3}
					placeholder="You are a helpful DevOps assistant."
					value={props.systemPrompt}
					onChange={(e) => props.onSystemPrompt(e.target.value)}
					disabled={loading}
					aria-label="system prompt"
				/>
			</label>

			<label className="field">
				<span className="field-label">
					Message{" "}
					<small className="field-hint">
						{message.length}/{maxLen}
					</small>
				</span>
				<textarea
					rows={5}
					placeholder="Explain a rollout strategy for a risky deploy."
					value={message}
					maxLength={maxLen}
					onChange={(e) => props.onMessage(e.target.value)}
					disabled={loading}
					aria-label="message"
					required
				/>
			</label>

			<CopyButton
				label="Copy prompt"
				value={[props.systemPrompt, message].filter(Boolean).join("\n\n")}
			/>
			<label className="field">
				<span className="field-label">Thinking level</span>
				<select
					value={props.thinking}
					onChange={(e) => props.onThinking(e.target.value as ThinkingLevel)}
					disabled={loading}
					aria-label="thinking level"
				>
					{(config?.thinkingLevels ?? ["low"]).map((l) => (
						<option key={l} value={l}>
							{l}
						</option>
					))}
				</select>
				<small className="field-hint">
					More thinking costs more: it is billed as output tokens.
				</small>
			</label>

			<p className="field-hint">
				Use synthetic data only. Sending makes a real model call against the
				shared {config ? "$" + config.dailyBudgetUsd + " " : ""}daily budget.
			</p>
			{loading ? (
				<button type="button" className="stop" onClick={props.onStop}>
					Stop
				</button>
			) : (
				<button type="submit" className="primary" disabled={!canSubmit}>
					Send to gateway
				</button>
			)}
		</form>
	);
}
