import { Link } from "react-router-dom";

export function GatewayFlow() {
	return (
		<details className="lab-guide lab-help gateway-flow">
			<summary>Under the hood</summary>
			<p>Request lifecycle for a typical successful call</p>
			<ol>
				<li>The Worker validates the prompt, model and thinking level.</li>
				<li>
					A Durable Object reserves an upper bound on the call’s cost against
					the shared daily budget.
				</li>
				<li>
					The gateway streams the answer. If the selected model is unavailable
					before any text is sent, the gateway can try a fallback.
				</li>
				<li>
					The gateway calculates cost from reported usage and settles the
					reservation. The result includes latency, tokens and the version
					reported by the provider.
				</li>
			</ol>
			<Link to="/architecture">Explore the architecture</Link>
		</details>
	);
}
