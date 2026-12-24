// Node stand-in for the "cloudflare:workers" module (see vitest.config.ts).
export class DurableObject {
	protected ctx: unknown;
	constructor(ctx: unknown) {
		this.ctx = ctx;
	}
}
