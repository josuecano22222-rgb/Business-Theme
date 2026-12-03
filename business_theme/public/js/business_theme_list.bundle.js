// Adapt only Frappe v16's standard List view; native settings and permissions
// remain the source of truth for which fields may be displayed.
//
// Frappe v16 ships its own column resize (mouse drag on
// `.list-col-resize-handle`, 50–400px clamp, persisted into the shared
// `List View Settings.fields[].width`). This adapter no longer adds a parallel
// resize system. Instead it:
//   1. keeps the horizontally scrollable many-column container, and
//   2. makes the *native* handles keyboard-accessible and resettable.
(() => {
	const MIN_WIDTH = 50; // mirrors the v16 native clamp
	const MAX_WIDTH = 400;
	const SUBJECT_WIDTH = 240;
	const FIELD_WIDTH = 150;
	const ACTIVITY_WIDTH = 180;
	const COLUMN_GAP = 15; // Frappe's .list-row-col margin

	function default_width(column) {
		return column.type === "Subject" ? SUBJECT_WIDTH : FIELD_WIDTH;
	}

	// Frappe fieldnames are developer-controlled [a-z0-9_] identifiers,
	// safe to interpolate into attribute selectors.
	function fieldname_of(column) {
		return column?.df?.fieldname || null;
	}

	function apply_min_width(view) {
		const root = view.$result?.[0];
		if (!root || !view.columns) return;
		let leftWidth = 0;
		for (const column of view.columns) {
			if (column.type === "Tag" && !view.tags_shown) continue;
			const persisted = view.column_max_widths?.[fieldname_of(column)];
			leftWidth +=
				(Number.isFinite(persisted) ? persisted : default_width(column)) + COLUMN_GAP;
		}
		root.style.setProperty(
			"--bt-list-min-width",
			`${Math.ceil(leftWidth + ACTIVITY_WIDTH)}px`
		);
	}

	function column_width(view, fieldname) {
		const tracked = view.column_max_widths?.[fieldname];
		if (Number.isFinite(tracked)) return tracked;
		const cell = view.$result?.[0]?.querySelector(
			`.list-row-col[data-fieldname="${fieldname}"]`
		);
		return cell ? Math.round(cell.getBoundingClientRect().width) : SUBJECT_WIDTH;
	}

	function set_column_width(view, fieldname, width) {
		const clamped = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, Math.round(width)));
		view.column_max_widths = view.column_max_widths || {};
		view.column_max_widths[fieldname] = clamped;
		const cells = view.$result[0].querySelectorAll(
			`.list-row-col[data-fieldname="${fieldname}"]`
		);
		cells.forEach((cell) => {
			cell.style.width = `${clamped}px`;
			cell.style.flex = `0 0 ${clamped}px`;
		});
		view.apply_column_widths?.();
		view.toggle_right_border?.();
		try {
			view.save_column_width?.(fieldname, clamped);
		} catch (e) {
			// Width still applies for this session; persistence is best-effort.
		}
		const handle = view.$result[0].querySelector(
			`.list-col-resize-handle[aria-col-fieldname="${fieldname}"]`
		);
		handle?.setAttribute("aria-valuenow", String(clamped));
		apply_min_width(view);
	}

	function reset_column_width(view, fieldname) {
		if (view.column_max_widths) delete view.column_max_widths[fieldname];
		view.$result[0]
			.querySelectorAll(`.list-row-col[data-fieldname="${fieldname}"]`)
			.forEach((cell) => {
				cell.style.width = "";
				cell.style.flex = "";
			});
		try {
			view.save_column_width?.(fieldname, undefined);
		} catch (e) {
			// See set_column_width: visual reset already applied.
		}
		const handle = view.$result[0].querySelector(
			`.list-col-resize-handle[aria-col-fieldname="${fieldname}"]`
		);
		handle?.setAttribute("aria-valuenow", String(column_width(view, fieldname)));
		apply_min_width(view);
	}

	// Frappe v16 renders bare `.list-col-resize-handle` divs. Tag them with the
	// data the keyboard handler and assistive tech need. Everything here is
	// additive: if upstream markup changes, the guards leave the native
	// mouse-resize path untouched.
	function enhance_native_handles(view) {
		const root = view.$result?.[0];
		if (!root || view.view_name !== "List") return;
		const header = root.querySelector(".list-row-head");
		if (!header) return;
		const columns_by_fieldname = Object.create(null);
		for (const column of view.columns || []) {
			const fieldname = fieldname_of(column);
			if (fieldname) columns_by_fieldname[fieldname] = column;
		}
		header.querySelectorAll(".list-col-resize-handle").forEach((handle) => {
			const cell = handle.closest(".list-row-col");
			const fieldname = cell?.getAttribute("data-fieldname");
			if (!fieldname || fieldname === "undefined") return;
			const column = columns_by_fieldname[fieldname];
			const label = __(column?.df?.label || fieldname);
			if (handle.dataset.btEnhanced === "1") {
				handle.setAttribute("aria-valuenow", String(column_width(view, fieldname)));
				return;
			}
			handle.dataset.btEnhanced = "1";
			handle.setAttribute("tabindex", "0");
			handle.setAttribute("role", "separator");
			handle.setAttribute("aria-orientation", "vertical");
			handle.setAttribute("aria-label", __("Resize {0} column", [label]));
			handle.setAttribute("aria-valuemin", String(MIN_WIDTH));
			handle.setAttribute("aria-valuemax", String(MAX_WIDTH));
			handle.setAttribute("aria-valuenow", String(column_width(view, fieldname)));
			handle.setAttribute("aria-col-fieldname", fieldname);
			handle.title = __(
				"Drag or use arrow keys to resize; double-click or press Home to reset"
			);
			handle.addEventListener("click", (event) => event.stopPropagation());
			handle.addEventListener("dblclick", (event) => {
				event.preventDefault();
				event.stopPropagation();
				reset_column_width(view, fieldname);
			});
			handle.addEventListener("keydown", (event) => {
				if (!["ArrowLeft", "ArrowRight", "Home"].includes(event.key)) return;
				event.preventDefault();
				event.stopPropagation();
				if (event.key === "Home") {
					reset_column_width(view, fieldname);
					return;
				}
				const direction = getComputedStyle(root).direction === "rtl" ? -1 : 1;
				const delta =
					(event.key === "ArrowRight" ? 1 : -1) * direction * (event.shiftKey ? 40 : 10);
				set_column_width(view, fieldname, column_width(view, fieldname) + delta);
			});
		});
	}

	function install() {
		const proto = frappe.views?.ListView?.prototype;
		if (!proto || Object.prototype.hasOwnProperty.call(proto, "__business_theme_list")) return;
		proto.__business_theme_list = true;

		const setup_columns = proto.setup_columns;
		if (typeof setup_columns === "function" && !setup_columns.__bt_wrapped) {
			proto.setup_columns = function (...args) {
				const result = setup_columns.apply(this, args);
				if (!this.$result) return result;
				if (this.view_name !== "List") {
					this.$result.toggleClass("bt-scrollable-list", false);
					return result;
				}
				this.$result.toggleClass("bt-scrollable-list", true);
				this.$result.attr({
					tabindex: "0",
					role: "region",
					"aria-label": __("Scrollable list results"),
				});
				apply_min_width(this);
				return result;
			};
			proto.setup_columns.__bt_wrapped = true;
		}

		const render_header = proto.render_header;
		if (typeof render_header === "function" && !render_header.__bt_wrapped) {
			proto.render_header = function (...args) {
				const result = render_header.apply(this, args);
				if (this.view_name === "List") {
					enhance_native_handles(this);
					apply_min_width(this);
				}
				return result;
			};
			proto.render_header.__bt_wrapped = true;
		}

		const refresh_columns = proto.refresh_columns;
		if (typeof refresh_columns === "function" && !refresh_columns.__bt_wrapped) {
			proto.refresh_columns = async function (meta, settings) {
				if (this.view_name !== "List") return refresh_columns.call(this, meta, settings);
				// Rebuild query fields immediately after selecting new columns.
				this.meta = meta;
				this.list_view_settings = settings;
				this.fields = [];
				this.set_stats();
				await this.setup_fields();
				const result = await refresh_columns.call(this, meta, settings);
				apply_min_width(this);
				return result;
			};
			proto.refresh_columns.__bt_wrapped = true;
		}
	}

	frappe.business_theme_list = {
		version: "3",
		install,
		diagnostics() {
			const view = window.cur_list;
			const root = view?.$result?.[0];
			return {
				version: this.version,
				patched: !!frappe.views?.ListView?.prototype?.__business_theme_list,
				doctype: view?.doctype || null,
				view: view?.view_name || null,
				active: !!root?.classList.contains("bt-scrollable-list"),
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
	document.addEventListener("DOMContentLoaded", install, { once: true });
	if (typeof $ === "function") $(document).on("app_ready", install);
	frappe.router?.on?.("change", install);
})();
