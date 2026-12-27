import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DailyBudget } from "./budget";

beforeEach(() => vi.useFakeTimers({ now: new Date("2026-01-01T23:59:00Z") }));
afterEach(() => vi.useRealTimers());

function create() {
	const store = new Map<string, unknown>();
	const storage = {
		get: async (k: string) => store.get(k),
		put: async (k: string, v: unknown) => void store.set(k, v),
	};
	return new DailyBudget(
		{ storage } as unknown as DurableObjectState,
		{} as Env,
	);
}

it("refuses to go over the limit, honours refunds and resets daily", async () => {
	const budget = create();
	expect(await budget.add(0.9, 1)).toBe(true);
	expect(await budget.add(0.2, 1)).toBe(false);
	await budget.add(-0.5);
	expect(await budget.add(0.2, 1)).toBe(true);
	expect(await budget.add(0.9, 1)).toBe(false);

	vi.setSystemTime(new Date("2026-01-02T00:00:01Z"));
	// A refund from yesterday must not create extra budget today.
	await budget.add(-5);
	expect(await budget.add(1.01, 1)).toBe(false);
	expect(await budget.add(1, 1)).toBe(true);
});
