import { bindings, defineConfig, exports } from "cf/config";

export default defineConfig({
	worker: {
		name: "ai-gateway-edge",
		compatibilityDate: "2025-10-08",
		compatibilityFlags: ["nodejs_compat"],
		entrypoint: "./src/worker/index.ts",
		observability: {
			enabled: true,
		},
		assets: {
			notFoundHandling: "single-page-application",
		},
		env: {
			GOOGLE_AI_API_KEY: bindings.secret(),
			DAILY_BUDGET_USD: bindings.text("1"),
			BUDGET: bindings.durableObject({
				worker: "ai-gateway-edge",
				exportName: "DailyBudget",
			}),
			ASSETS: bindings.assets(),
		},
		exports: {
			DailyBudget: exports.durableObject({
				storage: "sqlite",
			}),
		},
	},
});
