import { useState } from "react";

export function CopyButton({ label, value }: { label: string; value: string }) {
	const [result, setResult] = useState<{ value: string; status: string }>();
	const setStatus = (status: string) => setResult({ value, status });
	async function copy() {
		try {
			await navigator.clipboard.writeText(value);
			setStatus("Copied");
		} catch {
			setStatus("Clipboard unavailable. Select the text to copy manually.");
		}
	}
	return (
		<div className="lab-copy">
			<button type="button" className="chip" onClick={copy} disabled={!value}>
				{label}
			</button>
			<small role="status">
				{result?.value === value ? result.status : ""}
			</small>
		</div>
	);
}
