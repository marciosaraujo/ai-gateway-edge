export function Architecture() {
	return (
		<div className="page architecture">
			<h1>Architecture</h1>
			<p className="lede">
				One Cloudflare Worker serves the site, the API and the agent. The
				browser never sees the provider key.
			</p>

			<section>
				<h2>Agent loop</h2>
				<ol className="flow">
					<li>
						The model gets the alert and must answer with a tool call. All its
						tools are read-only.
					</li>
					<li>
						The Worker checks the arguments, runs the tools and sends the
						results back. Results are treated as untrusted data.
					</li>
					<li>
						This repeats for up to 8 steps. On the last one, the only tool left
						is submitting a diagnosis.
					</li>
					<li>
						Each quoted excerpt is looked up in the tool results. If one is
						missing, the diagnosis goes back to the model.
					</li>
					<li>
						The recommended action goes to a person. The model has no tool that
						runs it.
					</li>
				</ol>
			</section>

			<section>
				<h2>Decisions and trade-offs</h2>
				<ul className="bullets">
					<li>
						<strong>No agent framework.</strong> The loop is short enough to
						read in one sitting, and every limit is explicit.
					</li>
					<li>
						<strong>One agent, not several.</strong> These incidents fit in one
						context. More agents would add cost and handoffs, not accuracy.
					</li>
					<li>
						<strong>No RAG.</strong> The runbooks are few enough to be a tool. A
						vector store would solve a problem this does not have.
					</li>
					<li>
						<strong>Fallback only before the first tool call.</strong> Thought
						signatures belong to the model that wrote them, so switching midway
						is unsafe.
					</li>
					<li>
						<strong>Simulated incidents.</strong> They make runs repeatable and
						gradable, but real telemetry is noisier.
					</li>
				</ul>
			</section>

			<section>
				<h2>Spending and abuse limits</h2>
				<ul className="bullets">
					<li>
						A Durable Object holds one global daily budget. Each model call
						reserves its worst case, then settles to the real cost.
					</li>
					<li>Model allowlist, body size limit and a 60s upstream timeout.</li>
					<li>
						Per-IP rate limiting in memory: best effort, since the budget is the
						hard limit.
					</li>
					<li>Closing the page or pressing Stop cancels the model call.</li>
					<li>Logs carry tokens, cost and latency, never prompts or keys.</li>
				</ul>
			</section>

			<section>
				<h2>Secret handling</h2>
				<ul className="bullets">
					<li>
						Local dev: key in <code>.dev.vars</code> (gitignored), never
						committed.
					</li>
					<li>
						Production:{" "}
						<code>
							wrangler secret put GOOGLE_AI_API_KEY --name ai-gateway-edge
						</code>{" "}
						on the Worker.
					</li>
					<li>
						Never in <code>VITE_*</code>, the bundle, logs, or any response
						body.
					</li>
				</ul>
			</section>

			<section>
				<h2>Endpoints</h2>
				<div className="table-scroll">
					<table className="endpoints">
						<thead>
							<tr>
								<th>Endpoint</th>
								<th>Method</th>
								<th>Purpose</th>
							</tr>
						</thead>
						<tbody>
							<tr>
								<td>
									<code>/api/health</code>
								</td>
								<td>GET</td>
								<td>Liveness + whether the key binding is present.</td>
							</tr>
							<tr>
								<td>
									<code>/api/models</code>
								</td>
								<td>GET</td>
								<td>Allowlist of enabled models.</td>
							</tr>
							<tr>
								<td>
									<code>/api/config/public</code>
								</td>
								<td>GET</td>
								<td>Safe, public config for the UI.</td>
							</tr>
							<tr>
								<td>
									<code>/api/chat</code>
								</td>
								<td>POST</td>
								<td>One prompt. JSON, or a stream with "stream": true.</td>
							</tr>
							<tr>
								<td>
									<code>/api/agent</code>
								</td>
								<td>POST</td>
								<td>Runs the agent and streams its trace.</td>
							</tr>
							<tr>
								<td>
									<code>/api/agent/scenarios</code>
								</td>
								<td>GET</td>
								<td>Lists the incidents, without the answers.</td>
							</tr>
							<tr>
								<td>
									<code>/api/agent/action</code>
								</td>
								<td>POST</td>
								<td>Human approval. Simulates the outcome.</td>
							</tr>
						</tbody>
					</table>
				</div>
			</section>

			<section>
				<h2>Stack</h2>
				<p className="state">
					React 19, Vite, Hono, TypeScript, Cloudflare Workers, Durable Objects
					and the Gemini API. One repository and one deploy.
				</p>
			</section>
		</div>
	);
}
