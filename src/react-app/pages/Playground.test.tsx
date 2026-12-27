import { afterEach, expect, it, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Playground } from "./Playground";
import { scenarios, categories } from "../data/playground";
import { api } from "../lib/api";

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});
function openLab(path = "/playground") {
	vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
	vi.spyOn(api, "models").mockResolvedValue({
		success: true,
		data: { models: [] },
		error: null,
		requestId: "models",
	});
	vi.spyOn(api, "config").mockResolvedValue({
		success: true,
		data: {
			name: "test",
			defaultModel: "test",
			thinkingLevels: ["low", "high"],
			dailyBudgetUsd: 1,
			maxMessageLength: 8000,
		},
		error: null,
		requestId: "config",
	});
	vi.spyOn(api, "chat");
	render(
		<MemoryRouter initialEntries={[path]}>
			<Playground />
		</MemoryRouter>,
	);
}
it("has 15 distinct, usable examples", () => {
	expect(new Set(scenarios.map((s) => s.id)).size).toBe(15);
	for (const category of categories)
		expect(scenarios.filter((s) => s.category === category)).toHaveLength(3);
	for (const s of scenarios) {
		expect(s.message.length).toBeLessThanOrEqual(8000);
		expect(s.system.trim()).toBeTruthy();
		expect(s.message.trim()).toBeTruthy();
	}
});
it("filters and loads editable prompts without spending budget", async () => {
	openLab();
	fireEvent.change(screen.getByLabelText(/Category/), {
		target: { value: "Observability" },
	});
	fireEvent.change(screen.getByLabelText(/Difficulty/), {
		target: { value: "Beginner" },
	});
	expect(screen.getByRole("status")).toHaveTextContent("1 scenario");
	fireEvent.click(screen.getByRole("link", { name: /Log analysis/ }));
	expect(screen.getByLabelText("message")).toHaveValue(
		scenarios.find((s) => s.id === "log-analysis")!.message,
	);
	await screen.findByText(/shared \$1/);
	expect(api.chat).not.toHaveBeenCalled();
});
it("opens a shared link and keeps free mode separate", async () => {
	openLab("/playground?scenario=prompt-injection");
	await screen.findByText(/shared \$1/);
	expect(
		(screen.getByLabelText("system prompt") as HTMLTextAreaElement).value,
	).toContain("untrusted");
	fireEvent.click(screen.getByText("Free playground"));
	await screen.findByText(/shared \$1/);
	expect(screen.getByLabelText("message")).toHaveValue("");
	fireEvent.change(screen.getByLabelText("message"), {
		target: { value: "My prompt" },
	});
	expect(screen.getByLabelText("message")).toHaveValue("My prompt");
	expect(api.chat).not.toHaveBeenCalled();
});
it("streams, records served model and restores the submitted settings without running again", async () => {
	openLab("/playground?scenario=log-analysis");
	await screen.findByText(/shared \$1/);
	const writeText = vi.fn().mockResolvedValue(undefined);
	Object.defineProperty(navigator, "clipboard", {
		configurable: true,
		value: { writeText },
	});
	vi.mocked(api.chat).mockImplementation(async function* () {
		yield { type: "text", text: "Trace A" };
		yield {
			type: "done",
			requestId: "id",
			data: {
				model: "backup",
				servedBy: "backup-v2",
				fallbackFrom: "test",
				text: "Trace A",
				usage: { inputTokens: 100, outputTokens: 20, costUsd: 0.003 },
				durationMs: 750,
				truncated: false,
			},
		};
	});
	fireEvent.click(screen.getByText("Send to gateway"));
	await screen.findByText("What to look for");
	expect(screen.getAllByText("backup-v2").length).toBeGreaterThan(0);
	expect(screen.getByText(/fell back/)).toBeInTheDocument();
	fireEvent.click(screen.getByText("Request details"));
	expect(screen.getByText("id")).toBeVisible();
	expect(screen.getByText("Requested model")).toBeVisible();
	fireEvent.click(screen.getByText("Copy response"));
	await screen.findByText("Copied");
	expect(writeText).toHaveBeenCalledWith("Trace A");
	fireEvent.click(screen.getAllByRole("checkbox")[0]);
	fireEvent.change(screen.getByLabelText("thinking level"), {
		target: { value: "high" },
	});
	fireEvent.click(screen.getByText("Restore last inputs"));
	expect(screen.getByLabelText("thinking level")).toHaveValue("low");
	expect(api.chat).toHaveBeenCalledTimes(1);
	fireEvent.click(screen.getByText("Send to gateway"));
	await screen.findByText("What to look for");
	expect(screen.getAllByRole("checkbox")[0]).not.toBeChecked();
	Reflect.deleteProperty(navigator, "clipboard");
});
it("explains budget limits and never retries automatically", async () => {
	openLab("/playground?scenario=log-analysis");
	await screen.findByText(/shared \$1/);
	vi.mocked(api.chat).mockImplementation(async function* () {
		yield {
			type: "error",
			code: "budget_exceeded",
			message: "limit",
			requestId: "limited",
		};
	});
	fireEvent.click(screen.getByText("Send to gateway"));
	expect(await screen.findByRole("alert")).toHaveTextContent(/daily budget/);
	expect(api.chat).toHaveBeenCalledTimes(1);
});
it("keeps partial text on stop without claiming a completed run", async () => {
	openLab("/playground?scenario=log-analysis");
	await screen.findByText(/shared \$1/);
	vi.mocked(api.chat).mockImplementation(async function* (_, signal) {
		yield { type: "text", text: "Partial output" };
		await new Promise<void>((_, reject) =>
			signal?.addEventListener("abort", () => reject(new Error("aborted")), {
				once: true,
			}),
		);
	});
	fireEvent.click(screen.getByText("Send to gateway"));
	await screen.findByText("Partial output");
	fireEvent.click(screen.getByText("Stop"));
	expect(await screen.findByRole("alert")).toHaveTextContent("Stopped");
	expect(screen.getByText("Partial output")).toBeInTheDocument();
	expect(screen.queryByText("Session activity")).not.toBeInTheDocument();
	expect(screen.queryByText("What to look for")).not.toBeInTheDocument();
});
