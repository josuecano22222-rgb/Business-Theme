// The list adapter is bundled here as well, so existing Desk hooks load it.
import "./business_theme_list.bundle.js";
import "./siraj_elevate.bundle.js";

// Desk boot already contains the validated presentation. No startup RPC or localStorage.
(() => {
	const boot = frappe.boot.business_theme;
	if (!boot) return;
	const api = "business_theme.business_theme.doctype.workspace_theme.workspace_theme";
	let active = boot.active;
	let previewBar = null;
	let previewRequest = 0;
	let activeInFlight = null;

	function base_lang() {
		return (frappe.boot.lang || "en").replace(/_/g, "-").split("-")[0].toLowerCase();
	}

	function sync_locale() {
		const lang = (frappe.boot.lang || "en").replace(/_/g, "-");
		const rtl = frappe.utils.is_rtl(base_lang());
		document.documentElement.lang = lang;
		document.documentElement.dir = document.body.dir = rtl ? "rtl" : "ltr";
		document.body.classList.toggle("bt-rtl", rtl);
		document.body.classList.toggle("bt-ltr", !rtl);
	}

	function apply(theme) {
		document.body.classList.add("bt-desk");
		document.body.dataset.btSidebar = theme.sidebar_style;
		for (const [key, value] of Object.entries(theme.variables)) {
			document.body.style.setProperty(key, value);
		}
		let sheet = document.getElementById("bt-component-styles");
		if (theme.custom_css) {
			if (!sheet) {
				sheet = document.createElement("style");
				sheet.id = "bt-component-styles";
				document.head.append(sheet);
			}
			sheet.textContent = theme.custom_css;
		} else {
			sheet?.remove();
		}
	}

	function end_preview() {
		++previewRequest;
		previewBar?.remove();
		previewBar = null;
		apply(active);
	}

	async function preview(theme) {
		const request = ++previewRequest;
		const draft = await frappe.xcall(`${api}.compile_theme_preview`, { theme });
		if (request !== previewRequest) return;
		apply(draft);
		if (previewBar) return;

		// Keep the preview reversible even when navigating to an actual Workspace.
		previewBar = document.createElement("aside");
		previewBar.className = "bt-preview-bar";
		const status = document.createElement("span");
		status.setAttribute("role", "status");
		status.textContent = __("Theme preview is active in this tab.");
		const end = document.createElement("button");
		end.type = "button";
		end.className = "btn btn-xs btn-default";
		end.textContent = __("End Preview");
		end.addEventListener("click", end_preview);
		previewBar.append(status, end);
		document.body.append(previewBar);
	}

	function refresh_active() {
		if (activeInFlight) return activeInFlight;
		activeInFlight = Promise.resolve()
			.then(() => frappe.xcall(`${api}.get_active_theme`))
			.then(
				(theme) => {
					if (!theme) return;
					active = theme;
					if (!previewBar) apply(active);
				},
				() => {
					// Keep the last known active theme on transient RPC failures.
				}
			)
			.finally(() => {
				activeInFlight = null;
			});
		return activeInFlight;
	}

	// Frappe v16 renders the user menu as a `frappe.ui.Dropdown` fed by
	// `frappe.ui.Sidebar#user_menu_options()` (sidebar bottom button and the
	// desktop dock avatar share it). There is no public hook to extend it, so the
	// bundle wraps the prototype method before the sidebar is constructed. If the
	// class is not available yet we retry on lifecycle events; the wrap is
	// idempotent and leaves Desk untouched if upstream internals change.
	function language_menu_entry() {
		const toEnglish = base_lang() === "ar";
		return {
			name: "bt-language-switch",
			label: toEnglish ? __("Switch to English") : __("Switch to Arabic"),
			icon: "languages",
			onclick: switch_language,
		};
	}

	function switch_language() {
		const toEnglish = base_lang() === "ar";
		if (frappe.get_route()?.[0] === "Form" && window.cur_frm?.is_dirty()) {
			frappe.msgprint(__("Save or discard your changes before switching languages."));
			return;
		}
		return frappe
			.xcall("business_theme.user_settings.set_user_language", {
				language: toEnglish ? "en" : "ar",
			})
			.then(() => {
				// Frappe loads dictionaries, formats and its own RTL bundle at boot.
				window.location.reload();
			})
			.catch(() => {
				frappe.msgprint(__("The interface language could not be updated."));
			});
	}

	function install_user_menu() {
		const proto = frappe.ui?.Sidebar?.prototype;
		if (!proto || proto.__business_theme_user_menu) return;
		const original = proto.user_menu_options;
		if (typeof original !== "function") return;
		proto.__business_theme_user_menu = true;
		proto.user_menu_options = function (...args) {
			const sections = original.apply(this, args) || [];
			const sectioned = sections.map((section) => ({
				...section,
				options: Array.isArray(section?.options) ? [...section.options] : [],
			}));
			const entry = language_menu_entry();
			if (
				sectioned.some((section) =>
					section.options.some((item) => item?.name === entry.name)
				)
			)
				return sectioned;
			// Show "Switch to …" directly above "Logout", like v15 did.
			for (const section of sectioned) {
				const index = section.options.findIndex((item) => item?.name === "logout");
				if (index !== -1) {
					section.options.splice(index, 0, entry);
					return sectioned;
				}
			}
			sectioned.push({ group: "", options: [entry] });
			return sectioned;
		};
	}

	function on_theme_changed() {
		return refresh_active();
	}

	function bind_realtime() {
		if (frappe.__business_theme_realtime) return;
		if (frappe.realtime && typeof frappe.realtime.on === "function") {
			frappe.realtime.on("business_theme_changed", on_theme_changed);
			frappe.__business_theme_realtime = true;
		}
	}

	frappe.business_theme = { sync_locale, preview, end_preview, refresh_active };
	sync_locale();
	apply(active);
	install_user_menu();
	bind_realtime();
	frappe.router?.on?.("change", () => {
		sync_locale();
		install_user_menu();
	});
	document.addEventListener("DOMContentLoaded", install_user_menu, { once: true });
	if (typeof $ === "function") {
		$(document).on("app_ready", () => {
			sync_locale();
			install_user_menu();
			bind_realtime();
		});
	}
})();
