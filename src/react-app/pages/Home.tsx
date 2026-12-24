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
					<Link to="/architecture" className="ghost">
						How it works
					</Link>
				</div>
			</section>

			<section className="cards">
				<article className="card">
					<h2>Tool calling, no framework</h2>
					<p>
						The agent loop is plain TypeScript: read-only tools, checked
						arguments and at most 8 steps. Every step is on screen.
					</p>
				</article>
				<article className="card">
					<h2>Checked evidence</h2>
					<p>
						The agent must quote what it read. A quote that is not in the tool
						output is rejected and the agent has to try again.
					</p>
				</article>
				<article className="card">
					<h2>Cost under control</h2>
					<p>
						Every call reserves its worst-case cost against a daily cap before
						it leaves the gateway. If a model is down, another takes over.
					</p>
				</article>
			</section>

			<section className="stack">
				<h2>Look closer</h2>
				<p>
					{evals.runs.length > 0 && (
						<>
							<Link to="/evals">Evals</Link> compare models on incidents with a
							known cause.{" "}
						</>
					)}
					The <Link to="/playground">Playground</Link> sends any prompt and
					shows tokens and cost. The{" "}
					<a
						href="https://github.com/marciosaraujo/ai-gateway-edge"
						target="_blank"
						rel="noreferrer"
					>
						source code
					</a>{" "}
					is public.
				</p>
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
