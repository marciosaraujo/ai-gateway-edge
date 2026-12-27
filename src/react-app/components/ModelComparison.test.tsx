import { afterEach, expect, it, vi } from "vitest";
import {
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { ModelComparison } from "./ModelComparison";
import { api } from "../lib/api";
import { scenarios } from "../data/playground";

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});
function setup() {
	render(
		<ModelComparison
			initialScenario={scenarios[0]}
			models={["alpha", "beta"].map((id) => ({
				id,
				label: id,
				description: "",
				inputPrice: 1,
				outputPrice: 1,
			}))}
			config={{
				name: "test",
				defaultModel: "alpha",
				maxMessageLength: 8000,
				dailyBudgetUsd: 1,
				thinkingLevels: ["low", "high"],
			}}
		/>,
	);
	return {
		button: screen.getByRole("button", { name: "Run comparison" }),
		confirm: screen.getByRole("checkbox"),
	};
}

it("requires fresh consent and isolates a partial failure from a successful fallback", async () => {
	const chat = vi
		.spyOn(api, "chat")
		.mockImplementation(async function* (request) {
			if (request.model === "alpha") {
				yield {
					type: "error",
					requestId: "a",
					code: "budget_exceeded",
					message: "limit",
				};
				return;
			}
			yield { type: "text", text: "answer" };
			yield {
				type: "done",
				requestId: "b",
				data: {
					model: "alpha",
					servedBy: "alpha-v2",
					fallbackFrom: "beta",
					text: "answer",
					truncated: false,
					durationMs: 150,
					usage: { inputTokens: 10, outputTokens: 20, costUsd: 0.002 },
				},
			};
		});
	const { button, confirm } = setup();
	expect(button).toBeDisabled();
	expect(chat).not.toHaveBeenCalled();
	fireEvent.click(confirm);
	expect(button).toBeEnabled();
	fireEvent.change(screen.getByLabelText("Message"), {
		target: { value: "Revised test prompt" },
	});
	expect(button).toBeDisabled();
	fireEvent.click(confirm);
	fireEvent.click(button);
	expect(await screen.findByText("answer")).toBeInTheDocument();
	expect(
		chat.mock.calls.map(([request]) => [request.model, request.message]),
	).toEqual([
		["alpha", "Revised test prompt"],
		["beta", "Revised test prompt"],
	]);
	const table = within(screen.getByRole("table"));
	expect(
		table.getByText("Daily budget cannot cover this run"),
	).toBeInTheDocument();
	expect(table.getByText("alpha-v2")).toBeInTheDocument();
	expect(table.getByText("$2.000")).toBeInTheDocument();
	expect(screen.getByText("Fallback from beta to alpha.")).toBeInTheDocument();
	expect(button).toBeDisabled();
});

it("rejects identical settings and skips the next model when stopped", async () => {
	const chat = vi
		.spyOn(api, "chat")
		.mockImplementation(async function* (_, signal) {
			yield { type: "text", text: "Partial answer" };
			await new Promise<void>((_, reject) =>
				signal?.addEventListener("abort", () => reject(new Error("stopped")), {
					once: true,
				}),
			);
		});
	const { button, confirm } = setup();
	const runB = within(screen.getByRole("group", { name: "Run B" }));
	fireEvent.change(runB.getByLabelText("model"), {
		target: { value: "alpha" },
	});
	expect(confirm).toBeDisabled();
	fireEvent.change(runB.getByLabelText("Thinking level"), {
		target: { value: "high" },
	});
	fireEvent.click(confirm);
	fireEvent.click(button);
	await screen.findByText("Partial answer");
	fireEvent.click(screen.getByRole("button", { name: "Stop comparison" }));
	expect(
		await within(screen.getByRole("table")).findByText("Skipped"),
	).toBeInTheDocument();
	expect(chat).toHaveBeenCalledTimes(1);
});
