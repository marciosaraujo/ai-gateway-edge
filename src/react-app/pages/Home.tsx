import { Link } from "react-router-dom";
import evals from "../data/evals.json";

export function Home() {
	return (
		<div className="page home">
			<section className="hero">
				<h1>An AI agent that investigates incidents, with the brakes on</h1>
				<p className="lede">
					It reads metrics, logs and deploys, finds the root cause and shows its
					evidence. It cannot change anything without your approval.
				</p>
				<div className="cta-row">
					<Link to="/agent" className="primary">
						Watch it investigate
					</Link>
					<Link to="/playground" className="ghost">
						Try the playground
					</Link>
				</div>
			</section>

			<section className="cards" aria-label="Explore AI Gateway Edge">
				<article className="card">
					<h2>SRE Agent</h2>
					<p>
						Follow a simulated outage as the agent reads telemetry, checks its
						evidence and asks for approval before simulating a fix.
					</p>
					<Link to="/agent">Open the SRE Agent →</Link>
				</article>
				<article className="card">
					<h2>AI Playground</h2>
					<p>
						Try 15 guided SRE scenarios or bring a prompt. Compare answers,
						latency and cost across two model settings.
					</p>
					<Link to="/playground?scenario=log-analysis">
						Try guided log analysis →
					</Link>
				</article>
				{evals.runs.length > 0 && (
					<article className="card">
						<h2>Model Evals</h2>
						<p>
							See how models performed on incidents with known root causes,
							including evidence quality and cost per incident.
						</p>
						<Link to="/evals">Explore model benchmarks →</Link>
					</article>
				)}
			</section>

			<section className="stack">
				<h2>How it works</h2>
				<p>
					The gateway validates every request, reserves room in the daily budget
					and streams the model response. The agent adds read-only tools and
					evidence checks.
				</p>
				<Link to="/architecture">Explore the architecture →</Link>
			</section>

			<section className="stack">
				<h2>Who built it</h2>
				<p>
					Márcio Araújo, Senior SRE with 20+ years in infrastructure and
					operations, now doing a postgraduate degree in AIOps and AI for Cloud
					Engineering.{" "}
					<a
						href="https://linkedin.com/in/marciosaraujo"
						target="_blank"
						rel="noreferrer"
					>
						Talk to me on LinkedIn
					</a>
					.
				</p>
			</section>
		</div>
	);
}
