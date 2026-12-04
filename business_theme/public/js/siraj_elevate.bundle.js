// SIRAJ Explorer elevation — desk-side enhancer (visual layer only).
//
// The SIRAJ Explorer page (/app/siraj-explorer) is shipped by the siraj_research
// app and is NOT modified by this theme. This module only:
//   1. Injects the inline SVG icons used by the elevated pill tabs
//      (globe / relationship nodes / layers) into the existing .sx-tabs buttons
//      when the siraj-explorer page is on screen.
//   2. Is idempotent, route-gated and fully defensive: outside the
//      siraj-explorer page container it does nothing.
// Everything else about the elevation lives in CSS (business_theme.bundle.css,
// "SIRAJ Explorer elevation"). If the .sx-tabs markup changes in a future
// siraj_research release, this module silently no-ops.
(() => {
	const SCOPE = '.page-container[data-page-route="siraj-explorer"]';
	const SVG_ATTRS =
		'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';
	const ICONS = [
		`<svg ${SVG_ATTRS}><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a15 15 0 0 1 0 18"/><path d="M12 3a15 15 0 0 0 0 18"/></svg>`,
		`<svg ${SVG_ATTRS}><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="6" r="2.6"/><circle cx="18" cy="18" r="2.6"/><path d="M8.3 10.7 15.7 7.3M8.3 13.3l7.4 3.4"/></svg>`,
		`<svg ${SVG_ATTRS}><path d="m12 3 8.5 4.5L12 12 3.5 7.5 12 3z"/><path d="m3.5 12 8.5 4.5 8.5-4.5"/><path d="m3.5 16.5 8.5 4.5 8.5-4.5"/></svg>`,
	];

	function on_siraj_page() {
		try {
			const route =
				typeof frappe !== "undefined" && frappe.get_route ? frappe.get_route() : [];
			return Array.isArray(route) && route[0] === "siraj-explorer";
		} catch (error) {
			return false;
		}
	}

	function decorate(tabs) {
		const buttons = tabs.querySelectorAll("button");
		// Tab order is fixed by the page (geography, relationships, structures).
		buttons.forEach((button, index) => {
			if (button.dataset.btElevateIcon || index >= ICONS.length) return;
			button.insertAdjacentHTML("afterbegin", ICONS[index]);
			button.dataset.btElevateIcon = "1";
		});
	}

	function try_decorate() {
		if (!on_siraj_page()) return false;
		const tabs = document.querySelector(`${SCOPE} .sx-tabs`);
		if (!tabs || !tabs.querySelector("button")) return false;
		decorate(tabs);
		return true;
	}

	// The page layout renders asynchronously after route entry; poll briefly.
	function schedule() {
		if (!on_siraj_page()) return;
		let remaining = 50; // 50 × 100ms = 5s max
		const timer = setInterval(() => {
			remaining -= 1;
			if (try_decorate() || remaining <= 0) clearInterval(timer);
		}, 100);
	}

	try {
		frappe.router?.on?.("change", schedule);
		if (typeof $ === "function") $(document).on("page-change", schedule);
		if (typeof document !== "undefined" && document.readyState === "loading") {
			document.addEventListener("DOMContentLoaded", schedule, { once: true });
		} else {
			schedule();
		}
	} catch (error) {
		// Visual enhancement only — never break the desk over icons.
	}
})();
