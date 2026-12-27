export const formatUsd = (v: number) =>
	v === 0 ? "$0" : v < 0.01 ? `$${v.toFixed(5)}` : `$${v.toFixed(3)}`;

export const formatMs = (ms: number) =>
	ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;

// "db_connection_exhaustion" -> "db connection exhaustion"
export const humanize = (id: string) => id.replace(/_/g, " ");
