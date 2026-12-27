import { DurableObject } from "cloudflare:workers";

// Global daily spend cap. A single Durable Object serializes every update, so
// unlike the per-isolate rate limiter this is a hard limit across the edge.
export class DailyBudget extends DurableObject {
	// Adds `amount` (negative to refund) to today's spend. When `limit` is given,
	// refuses instead of going over it.
	async add(amount: number, limit?: number): Promise<boolean> {
		const day = new Date().toISOString().slice(0, 10);
		const saved = await this.ctx.storage.get<{ day: string; spent: number }>(
			"budget",
		);
		const spent = saved?.day === day ? saved.spent : 0;
		if (limit !== undefined && spent + amount > limit) return false;
		await this.ctx.storage.put("budget", {
			day,
			spent: Math.max(0, spent + amount),
		});
		return true;
	}
}

export function dailyLimitUsd(env: Env): number {
	const limit = Number(env.DAILY_BUDGET_USD);
	return Number.isFinite(limit) ? limit : 0; // Misconfigured = closed.
}

export function addSpend(
	env: Env,
	amount: number,
	limit?: number,
): Promise<boolean> {
	// A binding by Worker name omits the RPC class from the generated namespace.
	const budgets = env.BUDGET as DurableObjectNamespace<DailyBudget>;
	return budgets.getByName("global").add(amount, limit);
}
