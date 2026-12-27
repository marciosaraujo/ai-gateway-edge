# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Architecture

Full-stack app on Cloudflare Workers. Two halves share one build:

- `src/react-app/` — React 19 frontend (Vite). Entry: `main.tsx`.
- `src/worker/index.ts` — Hono backend. API routes live in `routes/`, mounted here under `/api/`.
- `src/worker/agent/` — SRE agent: loop, read-only tools, labelled incidents. `expected` labels must never reach the model or `/api/agent/scenarios`.
- `src/worker/services/google-ai.ts` — the only path to the provider. Every call goes through `generate()`, which enforces the daily budget (Durable Object in `budget.ts`).

In production the Worker serves the built SPA (`.cloudflare/output/v1/workers/default/assets`) for non-API paths via `notFoundHandling: "single-page-application"` (see `cloudflare.config.ts`). Frontend calls the backend with same-origin `/api/...` fetches.

## Commands

- `npm run dev` — Vite dev server at http://localhost:5173 (proxies API to the Worker).
- `npm run check` — full validation: `tsc -b && vite build && cf deploy --prebuilt --dry-run`. Run this before deploying, not just `tsc`.
- `npm run deploy` — build + `cf deploy --prebuilt` to Cloudflare.
- `npm run evals` — runs all incidents on all models against a running gateway (costs money); writes `src/react-app/data/evals.json`. Never hand-edit that file.
- `npm run lint` / `npm run typecheck` / `npm run format` — ESLint, `tsc -b`, Prettier.
- `npx wrangler tail ai-gateway-edge` — stream live logs from the deployed Worker.

A husky pre-commit hook runs lint-staged (ESLint + Prettier on staged files). CI (`.github/workflows/ci.yml`) runs lint + typecheck + test + build on every PR; the Cloudflare Git integration deploys `main`.

## Worker bindings & types

`Env` (the Worker bindings type) is generated, not hand-written. After editing bindings in `cloudflare.config.ts`, run `npm run cf-typegen` to regenerate `worker-configuration.d.ts`. Do not edit that file by hand.

## Conventions

- Indentation is **tabs** across source and config files.
- Separate tsconfigs per environment: `tsconfig.app.json` (React), `tsconfig.worker.json` (Worker), `tsconfig.node.json` (build tooling).

## Testing

Vitest. `npm test` runs once; `npm run test:watch` for watch mode. Config splits tests into two projects by location (`vitest.config.ts`):

- `src/react-app/**/*.test.tsx` — run in **jsdom** with Testing Library; `vitest.setup.ts` loads jest-dom matchers.
- `src/worker/**/*.test.ts` — run in **node**; test Hono routes with `app.request("/path")` (no server needed).

Place a test next to the file it covers (`Foo.tsx` → `Foo.test.tsx`).
