// Adapt only Frappe v16's standard List view; native settings and permissions
// remain the source of truth for which fields may be displayed.
//
// Frappe v16 ships its own column resize (mouse drag on
// `.list-col-resize-handle`, 50–400px clamp, persisted by the framework into
// `List View Settings.fields[].width` or the active List Filter layout).
// Business Theme no longer forces a horizontal min-width, adds a parallel
// scroll container or rewrites column/field lists. It only makes the handles
// Frappe's own `render_header()` rendered (according to native `can_resize`
// permissions) keyboard-accessible and resettable.
(() => {
	const MIN_WIDTH = 50; // mirrors the v16 native clamp (list_view.js)
	const MAX_WIDTH = 400;
	const DEFAULT_WIDTH = 150;
	const STEP = 10;
	const BIG_STEP = 40;

	function escape_attr(value) {
		return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
	}

	function is_list_view(view) {
		return !!view && (!view.view_name || view.view_name === "List");
	}

	function column_for(view, fieldname) {
		const columns = Array.isArray(view?.columns) ? view.columns : [];
		for (const column of columns) {
			if (!column) continue;
			if (fieldname === "status_field" && column.type === "Status") return column;
			if (column.df?.fieldname === fieldname) return column;
		}
		return null;
	}

	function label_for(view, fieldname) {
		if (fieldname === "status_field") return __("Status");
		return __(column_for(view, fieldname)?.df?.label || fieldname);
	}

	function column_cells(view, fieldname) {
		const root = view?.$result?.[0];
		if (!root || !fieldname) return [];
		const escaped = escape_attr(fieldname);
		return Array.from(
			root.querySelectorAll(
				`.list-row-head .list-row-col[data-fieldname="${escaped}"], ` +
					`.level-left .list-row-col[data-fieldname="${escaped}"]`
			)
		);
	}

	function clamp_width(width) {
		return Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, Math.round(width)));
	}

	function column_width(view, fieldname) {
		const tracked = view.column_max_widths?.[fieldname];
		if (Number.isFinite(tracked)) return tracked;
		for (const cell of column_cells(view, fieldname)) {
			if (typeof cell.getBoundingClientRect !== "function") continue;
			const width = Math.round(cell.getBoundingClientRect().width || 0);
			if (width > 0) return clamp_width(width);
		}
		const dfWidth = column_for(view, fieldname)?.df?.width;
		if (Number.isFinite(dfWidth) && dfWidth > 0) return clamp_width(dfWidth);
		return DEFAULT_WIDTH;
	}

	function resize_blocked(view) {
		try {
			if (
				typeof frappe !== "undefined" &&
				typeof frappe.is_mobile === "function" &&
				frappe.is_mobile()
			) {
				return true;
			}
		} catch (error) {
			// Fall back to the list setting when is_mobile is unavailable.
		}
		return Boolean(view.list_view_settings?.disable_scrolling);
	}

	function refresh_aria(view, fieldname) {
		const root = view?.$result?.[0];
		if (!root || !fieldname) return;
		root.querySelectorAll(`.list-col-resize-handle[data-bt-enhanced="1"]`).forEach(
			(handle) => {
				const cell = handle.closest(".list-row-col");
				if (cell?.getAttribute("data-fieldname") === fieldname) {
					handle.setAttribute(
						"aria-valuenow",
						String(clamp_width(column_width(view, fieldname)))
					);
				}
			}
		);
	}

	function set_column_width(view, fieldname, width) {
		const clamped = clamp_width(width);
		view.column_max_widths = view.column_max_widths || {};
		view.column_max_widths[fieldname] = clamped;
		for (const cell of column_cells(view, fieldname)) {
			cell.style.width = `${clamped}px`;
			cell.style.flex = `0 0 ${clamped}px`;
		}
		try {
			view.save_column_width?.(fieldname, clamped);
		} catch (error) {
			// Width still applies in this session; persistence is best-effort.
		}
		refresh_aria(view, fieldname);
	}

	function reset_column_width(view, fieldname) {
		if (view.column_max_widths) delete view.column_max_widths[fieldname];
		for (const cell of column_cells(view, fieldname)) {
			cell.style.width = "";
			cell.style.flex = "";
		}
		const column = column_for(view, fieldname);
		if (column?.df && "width" in column.df) delete column.df.width;
		// Hand the reset to Frappe's own persistence path so native layout/list
		// settings rules and server-side permissions apply unchanged.
		try {
			view.save_column_width?.(fieldname, undefined);
		} catch (error) {
			// Visual reset is already applied for this session.
		}
		refresh_aria(view, fieldname);
	}

	// Enhance ONLY handles Frappe itself rendered; never create one. Native
	// `can_resize` logic (System Manager on the default layout, or a user who can
	// edit the active List Filter layout) decides whether they exist at all.
	function enhance_native_handles(view) {
		const root = view?.$result?.[0];
		if (!root || !is_list_view(view)) return;
		root.querySelectorAll(".list-col-resize-handle").forEach((handle) => {
			// Never touch tag handles/columns (tags are governed by tags_shown).
			let node = handle;
			while (node && node !== root) {
				if (node.classList?.contains("tag-col")) return;
				node = node.parentElement;
			}
			const cell = handle.closest(".list-row-col");
			const fieldname = cell?.getAttribute("data-fieldname");
			if (!fieldname || fieldname === "undefined") return;
			if (column_for(view, fieldname)?.type === "Tag") return;

			const alreadyEnhanced = handle.getAttribute("data-bt-enhanced") === "1";
			handle.setAttribute("tabindex", "0");
			handle.setAttribute("role", "separator");
			handle.setAttribute("aria-orientation", "vertical");
			handle.setAttribute("aria-valuemin", String(MIN_WIDTH));
			handle.setAttribute("aria-valuemax", String(MAX_WIDTH));
			handle.setAttribute(
				"aria-valuenow",
				String(clamp_width(column_width(view, fieldname)))
			);
			handle.setAttribute("aria-col-fieldname", fieldname);
			handle.setAttribute(
				"aria-label",
				__("Resize {0} column", [label_for(view, fieldname)])
			);
			handle.title = __(
				"Drag or use arrow keys to resize; double-click or press Home to reset"
			);
			if (alreadyEnhanced) return;

			handle.setAttribute("data-bt-enhanced", "1");
			handle.addEventListener("click", (event) => event.stopPropagation());
			handle.addEventListener("dblclick", (event) => {
				if (resize_blocked(view)) return;
				event.preventDefault();
				event.stopPropagation();
				reset_column_width(view, fieldname);
			});
			handle.addEventListener("keydown", (event) => {
				if (!["ArrowLeft", "ArrowRight", "Home"].includes(event.key)) return;
				event.preventDefault();
				event.stopPropagation();
				if (resize_blocked(view)) return;
				if (event.key === "Home") {
					reset_column_width(view, fieldname);
					return;
				}
				const rtl =
					typeof getComputedStyle === "function" &&
					getComputedStyle(root).direction === "rtl";
				const direction = rtl ? -1 : 1;
				const delta =
					(event.key === "ArrowRight" ? 1 : -1) *
					direction *
					(event.shiftKey ? BIG_STEP : STEP);
				set_column_width(view, fieldname, column_width(view, fieldname) + delta);
			});
		});
	}

	function install() {
		if (typeof frappe === "undefined") return;
		const proto = frappe.views?.ListView?.prototype;
		if (!proto || Object.prototype.hasOwnProperty.call(proto, "__business_theme_list")) return;
		proto.__business_theme_list = true;

		// Only wrap render_header: Frappe's setup_columns, refresh_columns, fields,
		// columns and tags_shown stay completely native.
		const render_header = proto.render_header;
		if (typeof render_header === "function" && !render_header.__bt_wrapped) {
			proto.render_header = function (...args) {
				const result = render_header.apply(this, args);
				if (!this.view_name || this.view_name === "List") {
					enhance_native_handles(this);
				}
				return result;
			};
			proto.render_header.__bt_wrapped = true;
		}
	}

	frappe.business_theme_list = {
		version: "4",
		install,
		diagnostics() {
			const view = typeof window !== "undefined" ? window.cur_list : null;
			const root = view?.$result?.[0] || null;
			const patched = !!frappe.views?.ListView?.prototype?.__business_theme_list;
			return {
				version: "4",
				patched,
				doctype: view?.doctype || null,
				view: view?.view_name || null,
				active: !!(view && patched && (!view.view_name || view.view_name === "List")),
				handles: root?.querySelectorAll(".list-col-resize-handle").length || 0,
				enhanced:
					root?.querySelectorAll('.list-col-resize-handle[data-bt-enhanced="1"]')
						.length || 0,
				clientWidth: root?.clientWidth || 0,
				scrollWidth: root?.scrollWidth || 0,
			};
		},
	};
	install();
	// Frappe normally loads list.bundle first, but retry if another app loads
	// or replaces the ListView class later during startup or navigation.
	if (typeof document !== "undefined" && document.addEventListener) {
		document.addEventListener("DOMContentLoaded", install, { once: true });
	}
	if (typeof $ === "function") $(document).on("app_ready", install);
	if (typeof frappe !== "undefined") frappe.router?.on?.("change", install);
})();
