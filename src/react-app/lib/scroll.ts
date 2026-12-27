// Phones stack the output below the form, so bring it to the top of the screen.
// On wide layouts both are already visible.
export function revealOutput(el: HTMLElement | null) {
	if (window.matchMedia?.("(max-width: 820px)").matches)
		el?.scrollIntoView({ behavior: "smooth", block: "start" });
}
