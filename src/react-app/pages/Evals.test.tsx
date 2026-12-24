import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Evals } from "./Evals";

vi.mock("../data/evals.json", () => {
	const run = (model: string, correct: boolean) => ({
		model,
		label: model,
		correct: Number(correct),
		actionCorrect: 1,
		total: 1,
		groundedPct: 100,
		avgCostUsd: 0.002,
		avgMs: 4200,
		cases: [{ id: "a", title: "Incident A", correct, answer: "dns_failure" }],
	});
	return {
		default: {
			ranAt: "2026-01-02T00:00:00Z",
			runs: [run("m1", true), run("m2", false)],
		},
	};
});

it("shows totals per model and which incident each one missed", () => {
	render(<Evals />);
	expect(screen.getByRole("row", { name: /m1 1\/1/ })).toBeInTheDocument();
	expect(
		screen.getByRole("row", { name: "Incident A Correct Missed: dns failure" }),
	).toBeInTheDocument();
	expect(screen.getByText(/Run on 2026-01-02/)).toBeInTheDocument();
});
