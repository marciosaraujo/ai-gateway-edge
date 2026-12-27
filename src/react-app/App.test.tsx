import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import App from "./App";

beforeEach(() => {
	// Recent browsers return a promise here, which must not leak into useEffect.
	vi.spyOn(window, "scrollTo").mockImplementation(
		() => Promise.resolve() as unknown as void,
	);
	// Default: API calls resolve to empty-but-valid envelopes so the Playground
	// can mount without network errors.
	vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
		const url = String(input);
		if (url.includes("/api/models")) {
			return new Response(
				JSON.stringify({
					success: true,
					data: { models: [] },
					error: null,
					requestId: "t",
				}),
			);
		}
		return new Response(
			JSON.stringify({
				success: true,
				data: {
					name: "AI Gateway Edge",
					defaultModel: "gemini-3.5-flash-lite",
					maxMessageLength: 8000,
					thinkingLevels: ["low"],
					dailyBudgetUsd: 1,
					scenarios: [],
				},
				error: null,
				requestId: "t",
			}),
		);
	});
});

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

describe("App", () => {
	it("renders the home hero by default", () => {
		render(<App />);
		expect(
			screen.getByRole("heading", { level: 1, name: /AI agent/i }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("link", { name: /Watch it investigate/i }),
		).toBeInTheDocument();
	});

	it("highlights the agent, guided Playground, and evals on Home", () => {
		window.history.replaceState({}, "", "/");
		render(<App />);
		const experiences = within(
			screen.getByRole("region", { name: "Explore AI Gateway Edge" }),
		);
		expect(
			experiences.getByRole("link", { name: /SRE Agent/ }),
		).toHaveAttribute("href", "/agent");
		expect(
			experiences.getByRole("link", { name: /guided log analysis/ }),
		).toHaveAttribute("href", "/playground?scenario=log-analysis");
		expect(
			experiences.getByRole("link", { name: /model benchmarks/ }),
		).toHaveAttribute("href", "/evals");
	});

	it("shows the global navigation", () => {
		render(<App />);
		const nav = within(screen.getByRole("navigation"));
		for (const name of ["Agent", "Playground", "Architecture"])
			expect(nav.getByRole("link", { name })).toBeInTheDocument();
	});

	it("renders the playground when navigated to /playground", async () => {
		window.history.pushState({}, "", "/playground");
		render(<App />);
		expect(
			screen.getByRole("heading", { level: 1, name: "Playground" }),
		).toBeInTheDocument();
		fireEvent.click(screen.getByText("Free playground"));
		await waitFor(() =>
			expect(globalThis.fetch).toHaveBeenCalledWith(
				"/api/models",
				expect.anything(),
			),
		);
		window.history.pushState({}, "", "/");
	});

	it("survives navigating between pages", () => {
		render(<App />);
		const nav = within(screen.getByRole("navigation"));
		fireEvent.click(nav.getByRole("link", { name: "Architecture" }));
		fireEvent.click(nav.getByRole("link", { name: "Agent" }));
		expect(
			screen.getByRole("heading", { level: 1, name: "SRE agent" }),
		).toBeInTheDocument();
		window.history.pushState({}, "", "/");
	});
});
