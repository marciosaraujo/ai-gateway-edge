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
