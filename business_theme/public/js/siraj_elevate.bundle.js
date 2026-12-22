// SIRAJ Explorer elevation — desk-side enhancer (visual layer only).
//
// The SIRAJ Explorer page is shipped by the siraj_research app and is NOT
// modified by this theme. This module only:
//   1. Injects inline SVG icons (globe / relationship nodes / layers) into the
//      existing `.sx-tabs` buttons by matching each button's label text, never
//      by position, and only inside the siraj-explorer page container.
//   2. Is idempotent, route-gated and fully defensive: unknown labels and tabs
//      outside `.page-container[data-page-route="siraj-explorer"]` are left
//      untouched, and button labels are never altered or hidden.
// Everything else about the elevation lives in CSS (business_theme.bundle.css,
// "SIRAJ Explorer elevation"). If `siraj_research` changes its labels and markup
// so nothing matches, this module silently no-ops.
(() => {
	const SCOPE = '.page-container[data-page-route="siraj-explorer"]';
	const SVG_ATTRS =
		'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';
	const ICONS = [
		`<svg ${SVG_ATTRS}><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a15 15 0 0 1 0 18"/><path d="M12 3a15 15 0 0 0 0 18"/></svg>`,
		`<svg ${SVG_ATTRS}><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="6" r="2.6"/><circle cx="18" cy="18" r="2.6"/><path d="M8.3 10.7 15.7 7.3M8.3 13.3l7.4 3.4"/></svg>`,
		`<svg ${SVG_ATTRS}><path d="m12 3 8.5 4.5L12 12 3.5 7.5 12 3z"/><path d="m3.5 12 8.5 4.5 8.5-4.5"/><path d="m3.5 16.5 8.5 4.5 8.5-4.5"/></svg>`,
	];
	// Identity keys, not positions. Patterns are matched case-insensitively after
	// collapsing whitespace; Arabic stems cover definite/plural variants.
	const LABEL_ICONS = [
		{ patterns: ["geograph", "الجغراف"], svg: ICONS[0] },
		{ patterns: ["relationship", "علاق"], svg: ICONS[1] },
		{ patterns: ["structure", "هيكل", "هياكل"], svg: ICONS[2] },
	];
	const RETRY_MS = 150;

	let retryTimer = null;

	function on_siraj_page() {
		try {
			const route =
				typeof frappe !== "undefined" && typeof frappe.get_route === "function"
					? frappe.get_route()
					: null;
			return Array.isArray(route) && route[0] === "siraj-explorer";
		} catch (error) {
			return false;
		}
	}

	function icon_for_label(text) {
		const normalized = String(text || "")
			.replace(/\s+/g, " ")
			.trim()
			.toLowerCase();
		if (!normalized) return null;
		for (const entry of LABEL_ICONS) {
			if (entry.patterns.some((pattern) => normalized.includes(pattern))) {
				return entry.svg;
			}
		}
		return null;
	}

	function decorate(buttons) {
		buttons.forEach((button) => {
			if (
				!button ||
				button.getAttribute("data-bt-elevate-icon") ||
				button.dataset?.btElevateIcon
			) {
				return;
			}
			const svg = icon_for_label(button.textContent);
			if (!svg) return;
			button.insertAdjacentHTML("afterbegin", svg);
			button.setAttribute("data-bt-elevate-icon", "1");
		});
	}

	function try_decorate() {
		if (typeof document === "undefined" || !on_siraj_page()) return false;
		const groups = document.querySelectorAll(`${SCOPE} .sx-tabs`);
		let hasButtons = false;
		groups.forEach((group) => {
			const buttons = Array.from(group.querySelectorAll("button"));
			if (buttons.length) hasButtons = true;
			decorate(buttons);
		});
		return hasButtons;
	}

	function schedule() {
		try {
			if (retryTimer !== null) {
				if (typeof clearTimeout === "function") clearTimeout(retryTimer);
				retryTimer = null;
			}
			if (!on_siraj_page()) return;
			try_decorate();
			// One coalesced follow-up after SIRAJ's async render; bursts of route or
			// page-change events reset the same timer instead of stacking timers.
			if (typeof setTimeout === "function") {
				retryTimer = setTimeout(() => {
					retryTimer = null;
					try_decorate();
				}, RETRY_MS);
			}
		} catch (error) {
			// Visual enhancement only — never break the desk over icons.
		}
	}

	try {
		// Run immediately (safe on partial DOM — nothing found means nothing done)
		// and also once DOMContentLoaded settles when the document is loading.
		schedule();
		if (typeof document !== "undefined" && document.addEventListener) {
			document.addEventListener("DOMContentLoaded", schedule, { once: true });
		}
		if (typeof frappe !== "undefined") frappe.router?.on?.("change", schedule);
		if (typeof $ === "function") $(document).on("page-change", schedule);
	} catch (error) {
		// Visual enhancement only — never break the desk over icons.
	}
})();
