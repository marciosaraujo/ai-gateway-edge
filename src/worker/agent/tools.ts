import {
	ACTIONS,
	CATEGORIES,
	RUNBOOKS,
	type Action,
	type Category,
	type Scenario,
} from "./scenarios";

export interface Diagnosis {
	category: Category;
	service: string;
	rootCause: string;
	evidence: string[];
	action: Action;
}

type Args = Record<string, unknown>;
export type ToolResult = { ok: boolean; output: string };

const serviceParam = {
	type: "object",
	properties: { service: { type: "string", description: "Service name." } },
	required: ["service"],
};

// Every tool the model can reach is read-only. Remediation is not a tool: it is
// a separate endpoint that only a person can trigger.
export const TOOL_DECLARATIONS = [
	{
		name: "query_metrics",
		description: "Time series for one service around the incident.",
		parametersJsonSchema: serviceParam,
	},
	{
		name: "search_logs",
		description:
			"Notable log lines for one service. Optional case-insensitive text filter.",
		parametersJsonSchema: {
			...serviceParam,
			properties: {
				...serviceParam.properties,
				contains: { type: "string", description: "Text to filter by." },
			},
		},
	},
	{
		name: "get_recent_deploys",
		description: "Recent deploys and changes across all services.",
		parametersJsonSchema: { type: "object", properties: {} },
	},
	{
		name: "read_runbook",
		description: "Read the team runbook on a topic.",
		parametersJsonSchema: {
			type: "object",
			properties: { topic: { type: "string", enum: Object.keys(RUNBOOKS) } },
			required: ["topic"],
		},
	},
	{
		name: "submit_diagnosis",
		description:
			"Finish the investigation. Only call once the evidence supports a single root cause.",
		parametersJsonSchema: {
			type: "object",
			properties: {
				category: { type: "string", enum: CATEGORIES },
				service: {
					type: "string",
					description:
						"Service where the root cause is, not where the symptom shows.",
				},
				root_cause: { type: "string", description: "One or two sentences." },
				evidence: {
					type: "array",
					items: { type: "string" },
					description:
						"2 to 4 excerpts copied word for word from tool results.",
				},
				action: { type: "string", enum: ACTIONS },
			},
			required: ["category", "service", "root_cause", "evidence", "action"],
		},
	},
];

// Runs a read-only tool. Arguments come from the model, so they are untrusted.
export function runTool(s: Scenario, name: string, args: Args): ToolResult {
	const bad = (output: string) => ({ ok: false, output });
	switch (name) {
		case "query_metrics":
		case "search_logs": {
			const key = String(args.service);
			if (!Object.hasOwn(s.services, key))
				return bad(
					`Unknown service. Available: ${Object.keys(s.services).join(", ")}`,
				);
			const { metrics, logs } = s.services[key];
			if (name === "query_metrics")
				return { ok: true, output: metrics.join("\n") };
			const filter =
				typeof args.contains === "string" ? args.contains.toLowerCase() : "";
			const hits = logs.filter((l) => l.toLowerCase().includes(filter));
			return {
				ok: true,
				output:
					hits.join("\n") ||
					`No lines match. ${logs.length} line(s) without the filter.`,
			};
		}
		case "get_recent_deploys":
			return { ok: true, output: s.deploys.join("\n") };
		case "read_runbook": {
			const topic = String(args.topic);
			return Object.hasOwn(RUNBOOKS, topic)
				? { ok: true, output: RUNBOOKS[topic] }
				: bad(`Unknown topic. Available: ${Object.keys(RUNBOOKS).join(", ")}`);
		}
		default:
			return bad("Unknown tool.");
	}
}

const normalize = (t: string) => t.replace(/\s+/g, " ").trim().toLowerCase();

// Grounding check: a quote counts only if it really appears in a tool result.
export function isGrounded(quote: string, outputs: string[]): boolean {
	const q = normalize(quote);
	return q.length >= 8 && outputs.some((o) => normalize(o).includes(q));
}

export function parseDiagnosis(s: Scenario, a: Args): Diagnosis | string {
	const category = CATEGORIES.find((c) => c === a.category);
	const action = ACTIONS.find((x) => x === a.action);
	if (!category) return `category must be one of: ${CATEGORIES.join(", ")}`;
	if (!action) return `action must be one of: ${ACTIONS.join(", ")}`;
	if (typeof a.service !== "string" || !Object.hasOwn(s.services, a.service))
		return `service must be one of: ${Object.keys(s.services).join(", ")}`;
	if (typeof a.root_cause !== "string" || !a.root_cause.trim())
		return "root_cause is required.";
	const evidence = Array.isArray(a.evidence)
		? a.evidence.filter((e): e is string => typeof e === "string").slice(0, 6)
		: [];
	if (evidence.length === 0) return "evidence needs at least one excerpt.";
	return {
		category,
		service: a.service,
		rootCause: a.root_cause,
		evidence,
		action,
	};
}
