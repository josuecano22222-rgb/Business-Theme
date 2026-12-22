# Workspace Theme · implementation handoff

**Target: Frappe v16 (`>=16.62.2,<17.0.0`; CI tests `v16.67.1` on both MariaDB `11.8` and PostgreSQL `18.0`).** Supported SQL databases: **MariaDB** (`fieldtype: "JSON"` → `longtext`) and **PostgreSQL** (`fieldtype: "JSON"` → native `json`; Frappe upstream marks `postgres` experimental in its `new-site` banner and tests it in CI — our app contains no raw SQL and passes its full integration suite on both). Place the three files below together in `apps/business_theme/business_theme/business_theme/doctype/workspace_theme/`. They are standard app files, not scripts to paste into Customize Form.

**Architecture (post-`2.0.1` unreleased tree — lifecycle/JS hardening 2026-12-21; PostgreSQL/MariaDB database portability updates 2026-12-22).** The controller passes stored and unsaved settings through the same [validator and CSS compiler](../business_theme/theme.py) (whose allowlist compiler also rejects unbalanced braces/comments and unclosed strings before tinycss2 runs and converts `RecursionError` into `ValidationError` with line numbers). The controller's `load_from_db` normalizes `settings_json` (`dict`/`list` returned by psycopg2 for PostgreSQL's native `json` column, vs `str` from MariaDB `longtext`) to the same canonical indented JSON string (`json.dumps(..., indent=2)`) on every document load so `has_value_changed("settings_json")` on unchanged saves, `track_changes` `Version` diffs and Desk's Ace `ControlJSON` editor see identical `str` types on both backends (`validate` also normalizes to that `str`; `_active_theme()`'s direct `frappe.db.get_value` bypasses `load_from_db` and passes its `str` or `dict` straight to `compile_theme`, which accepts both). Schema-wise, `is_default` deliberately omits `search_index` (0/1 Check on a tiny table; also avoids PostgreSQL's schema-wide index-name collision with core `Letter Head`'s index named `is_default`); primary key `name` and unique `theme_name` / `default_slot` keys are preserved on both databases. Note `theme_name` uniqueness collation follows each database: case-insensitive under MariaDB `utf8mb4_unicode_ci` vs case-sensitive under PostgreSQL `C.UTF-8`. Language switching uses the narrow POST RPC [`business_theme.user_settings.set_user_language`](../business_theme/user_settings.py) (not `frappe.client.set_value`) whose `language` parameter is annotated **`Any`** (`typing.Any`) so Frappe v16's `validate_argument_types` passes non-string input through to the body's `isinstance(language, str)` check raising `frappe.ValidationError` rather than pydantic raising `FrappeTypeError` (`Any` still satisfies Semgrep `missing-argument-type-hint`). The [Desk boot hook](../business_theme/hooks.py) delivers the active presentation (or built-in defaults if compilation raises) to system users (`is_system_user()`) via `extend_bootinfo` and to `refresh_active` RPC clients via `get_active_theme()`. The controller caches the compiled payload in Redis under `business_theme:active:v1` tagged with `(name, str(modified))` revision, and invalidates only that key (never the Redis `"bootinfo"` hash) on after-commit default changes plus a content-free `business_theme_changed` realtime ping. The [Desk runtime](../business_theme/public/js/business_theme.bundle.js) imports the list adapter (`business_theme_list.bundle.js`, version `"4"` keyboard-only on native handles) and SIRAJ icon enhancer (`siraj_elevate.bundle.js`), sets logical direction and style tokens and inserts scoped CSS into one `<style id="bt-component-styles">` tag. Insights styling uses `after_request` ([insights_theme.py](../business_theme/insights_theme.py), [insights_theme.css](../business_theme/public/css/insights_theme.css)). Frappe discovers the form script by filename, builds hashed assets for both directions, and resolves labels using the 52-entry [Arabic catalog](../business_theme/translations/ar.csv).

**Install.** Register this checkout with Bench (for an existing `apps/business_theme` checkout, fetch/checkout with `git -C apps/business_theme` instead of re-running `bench get-app`; for a fresh tag install use `bench get-app <url> --branch <tag>`, since bench `5.32.0` has `--branch`, not `--tag`). Run `bench --site <site> install-app business_theme`, `bench --site <site> migrate`, and `bench build --app business_theme`, then `bench --site <site> clear-cache`. Restart production services with `bench restart` (or `sudo supervisorctl restart frappe-bench-web:* frappe-bench-workers:*`; interactive `bench start` processes are stopped with `Ctrl+C` in their terminal — bench `5.32.0` has no `bench stop`) and hard-refresh Desk. Open `/desk/workspace-theme` as a System Manager. Preview an unsaved record or save it as the default. See the [installation commands, full directory tree, CSS allowlist, Insights/SIRAJ contracts and verification commands](../README.md).

The fenced blocks in §A, §B and §C below are generated directly from the exact lines of the three source files on disk (Markdown requires a single newline before the closing fence line; `workspace_theme.json` on disk has no final newline). Do not edit the fences by hand — edit the source files and regenerate this handoff page. These three files also rely on sibling modules in this app (`business_theme/theme.py`, `business_theme/insights_theme.py` referenced from `hooks.py`, `business_theme/user_settings.py` and the `public/js` / `public/css` bundles) and are covered by bench integration tests in `test_workspace_theme.py` (`test_workspace_theme.py` on disk has **11** `test_` methods on `TestWorkspaceTheme` vs **7** at tag `v2.0.1` (`03f26a8`) — **10** after the lifecycle rewrite, plus `test_settings_json_round_trip_is_db_portable`). **Executed live on 2026-12-22** in this workspace's `/tmp` environment (uncommitted working tree, Python **`3.14.11`** compiled locally in `/tmp` + Frappe **`v16.67.1`**, MariaDB **`10.6.9`** and PostgreSQL **`16.2`** locally — CI image tags are `mariadb:11.8` and `postgres:18.0`): `run-tests --app business_theme` ran **11/11 tests with `OK` (exit `0`)** on **both** MariaDB and PostgreSQL, on migrated sites and on freshly created `new-site` sites. Offline unit coverage in root `tests/unit/` (`4` files, **28** tests total: `8 + 9 + 4 + 7`) was run on `2026-12-22` on **both Python `3.14.11` and Python `3.11.2`** (`tinycss2 1.5.1`, stubbed `frappe`): **28 run, 28 pass, 0 skipped (`OK`)**. A real Chromium browser against live Frappe WSGI Desk servers on `/tmp` (`frappe.app.serve`) also passed on both databases (save/reload/preview/`settings_json` string/Ace editor/`set_user_language` HTTP 200 & 417). GitHub Actions itself was not triggered from this uncommitted local tree; CI is configured with a `Server` job on `mariadb:11.8` and a `Server (PostgreSQL)` job on `postgres:18.0`. Tag baseline note: tag `v2.0.0` (`42b60fe`) was published `2026-12-04` UTC after `2026-12-03` validation, and tag `v2.0.1` (`03f26a8`, this branch's `HEAD`) was published `2026-12-13` UTC; `post-2.0.1` in these docs means **after tag `v2.0.1`**, never `2026-12-03`.

## A. DocType schema

[`workspace_theme.json`](../business_theme/business_theme/doctype/workspace_theme/workspace_theme.json)

```json
{
  "doctype": "DocType",
  "name": "Workspace Theme",
  "module": "Business Theme",
  "autoname": "field:theme_name",
  "naming_rule": "By fieldname",
  "engine": "InnoDB",
  "creation": "2026-11-18 00:00:00.000000",
  "modified": "2026-11-18 00:00:00.000000",
  "sort_field": "modified",
  "sort_order": "DESC",
  "track_changes": 1,
  "field_order": [
    "identity_section", "theme_name", "is_default", "default_slot", "palette_column", "primary_color",
    "sidebar_section", "sidebar_style", "sidebar_column", "sidebar_density", "sidebar_tint",
    "advanced_section", "settings_json", "custom_css"
  ],
  "fields": [
    {
      "fieldname": "identity_section",
      "fieldtype": "Section Break",
      "label": "Theme Identity"
    },
    {
      "fieldname": "theme_name",
      "fieldtype": "Data",
      "label": "Theme Name",
      "reqd": 1,
      "unique": 1,
      "set_only_once": 1,
      "in_list_view": 1
    },
    {
      "fieldname": "is_default",
      "fieldtype": "Check",
      "label": "Default Desk Theme",
      "description": "Use this theme for everyone in Desk. This replaces the previous default.",
      "default": "0",
      "in_list_view": 1
    },
    {
      "fieldname": "default_slot",
      "fieldtype": "Data",
      "label": "Default Theme Slot",
      "hidden": 1,
      "read_only": 1,
      "no_copy": 1,
      "unique": 1
    },
    { "fieldname": "palette_column", "fieldtype": "Column Break" },
    {
      "fieldname": "primary_color",
      "fieldtype": "Color",
      "label": "Primary Color",
      "default": "#176b68",
      "reqd": 1
    },
    {
      "fieldname": "sidebar_section",
      "fieldtype": "Section Break",
      "label": "Workspace Sidebar"
    },
    {
      "fieldname": "sidebar_style",
      "fieldtype": "Select",
      "label": "Sidebar Style",
      "options": "Minimal\nGlassmorphism\nFloating\nExpanded",
      "default": "Minimal",
      "reqd": 1,
      "in_list_view": 1
    },
    { "fieldname": "sidebar_column", "fieldtype": "Column Break" },
    {
      "fieldname": "sidebar_density",
      "fieldtype": "Select",
      "label": "Sidebar Density",
      "options": "Comfortable\nCompact\nSpacious",
      "default": "Comfortable",
      "reqd": 1
    },
    {
      "fieldname": "sidebar_tint",
      "fieldtype": "Color",
      "label": "Sidebar Tint",
      "description": "Leave blank to use the primary color."
    },
    {
      "fieldname": "advanced_section",
      "fieldtype": "Section Break",
      "label": "Advanced Styling",
      "collapsible": 1
    },
    {
      "fieldname": "settings_json",
      "fieldtype": "JSON",
      "label": "Widget and Dashboard Settings",
      "description": "Optional pixel values: widget_radius (0–32), widget_padding (4–32), dashboard_gap (4–32)."
    },
    {
      "fieldname": "custom_css",
      "fieldtype": "Code",
      "label": "Custom CSS",
      "options": "CSS",
      "description": "Use component rules such as .widget { border-radius: 12px; }. URLs and at-rules are not allowed."
    }
  ],
  "permissions": [
    { "role": "System Manager", "read": 1, "create": 1, "write": 1, "delete": 1, "report": 1 }
  ],
  "actions": [],
  "links": [],
  "states": []
}
```

## B. Document controller and Desk APIs

[`workspace_theme.py`](../business_theme/business_theme/doctype/workspace_theme/workspace_theme.py)

```python
import json

import frappe
from frappe import _
from frappe.model.document import Document
from frappe.permissions import is_system_user
from frappe.utils import cint

from business_theme.theme import SIDEBARS, compile_theme, json_object, normalize_theme

DOCTYPE = "Workspace Theme"
CACHE_KEY = "business_theme:active:v1"
PRESENTATION_FIELDS = (
	"primary_color",
	"sidebar_style",
	"sidebar_density",
	"sidebar_tint",
	"custom_css",
	"settings_json",
)


class WorkspaceTheme(Document):
	def load_from_db(self):
		super().load_from_db()
		# PostgreSQL's native `json` column comes back from psycopg2 as dict/list on SELECT,
		# while MariaDB's longtext returns str. Normalize to the same canonical JSON string
		# that validate() writes so has_value_changed("settings_json"), track_changes diffs
		# and Desk's JSON editor see identical types on both databases.
		if isinstance(self.settings_json, (dict, list)):
			self.settings_json = json.dumps(self.settings_json, indent=2)
		return self

	def validate(self):
		values = normalize_theme(self.as_dict())
		values["settings_json"] = json.dumps(values["settings_json"], indent=2)
		self.update(values)

		# NULL for any number of drafts, one unique slot for the site default. The
		# DB constraint also arbitrates concurrent promotions on an empty table.
		self.default_slot = "active" if cint(self.is_default) else None
		# Demote other defaults only on promotion (not on a no-op re-save of the
		# current default), inside the same transaction as this document's save.
		if self.default_slot and not _is_default_before_save(self):
			frappe.db.set_value(
				DOCTYPE,
				{"is_default": 1, "name": ("!=", self.name)},
				{"is_default": 0, "default_slot": None},
			)

	def on_update(self):
		if self._needs_invalidation():
			frappe.db.after_commit.add(invalidate_theme)

	def on_trash(self):
		if cint(self.is_default):
			frappe.db.after_commit.add(invalidate_theme)

	def _needs_invalidation(self):
		is_default = bool(cint(self.is_default))
		was_default = _is_default_before_save(self)
		if not is_default:
			# Un-checking the default affects everyone; editing or saving a draft does not.
			return was_default
		if not was_default:
			# Inserted as default or promoted from draft.
			return True
		return any(self.has_value_changed(field) for field in PRESENTATION_FIELDS)


def _is_default_before_save(doc):
	before = doc.get_doc_before_save()
	return bool(before and cint(before.get("is_default")))


def invalidate_theme():
	# Extend_bootinfo re-runs on warm boots (frappe/sessions.py) and reads this cache.
	# Never delete the site-wide "bootinfo" hash: that would evict every user's boot cache.
	# Explicit room="all" (get_site_room()) also prevents publish_realtime from diverting
	# to task_progress:{task_id} when an after_commit callback runs in a background task.
	frappe.cache.delete_value(CACHE_KEY)
	frappe.publish_realtime("business_theme_changed", room="all")


def _active_theme():
	# Narrow query first: cache hits only need the active row's revision token,
	# never custom_css or the other presentation columns from the database.
	row = frappe.db.get_value(DOCTYPE, {"is_default": 1}, ["name", "modified"], as_dict=True, order_by=None)
	# Tag the compiled result with its DB revision. A slow reader cannot repopulate
	# Redis with an old default that will be used after another transaction commits.
	revision = (row.get("name"), str(row.get("modified"))) if row else None
	cached = frappe.cache.get_value(CACHE_KEY)
	if cached and cached[0] == revision:
		return cached[1]
	values = (
		frappe.db.get_value(DOCTYPE, row.get("name"), list(PRESENTATION_FIELDS), as_dict=True, order_by=None)
		if row
		else {}
	)
	# Direct db.get_value skips load_from_db: on PostgreSQL settings_json arrives as a dict
	# (native json column), on MariaDB as str (longtext); compile_theme accepts both.
	payload = compile_theme(values or {})
	frappe.cache.set_value(CACHE_KEY, (revision, payload))
	return payload


@frappe.whitelist(methods=["GET", "POST"])
def get_active_theme():
	"""Desk users receive presentation data, not read access to the configuration DocType."""
	if not is_system_user():
		frappe.throw(_("Desk access is required to load a workspace theme."), frappe.PermissionError)
	return _active_theme()


@frappe.whitelist(methods=["POST"])
def compile_theme_preview(theme: str | dict):
	"""Compile an unsaved draft. No document hooks, writes or shared cache entries."""
	frappe.has_permission(DOCTYPE, "write", throw=True)
	return compile_theme(json_object(theme, _("Theme preview settings must be a JSON object.")))


def extend_bootinfo(bootinfo):
	"""Called by frappe.sessions.get, including on warm per-user boots."""
	if not is_system_user():
		return
	try:
		active = _active_theme()
	except Exception as error:
		_log_boot_fallback(error)
		active = compile_theme({})
	bootinfo["business_theme"] = {"active": active, "sidebars": SIDEBARS}


def _log_boot_fallback(error):
	# File logging only (no Error Log DB insert during a boot read); never raises.
	try:
		frappe.logger("business_theme").warning(
			"Workspace Theme boot fallback to built-in defaults: %s", type(error).__name__
		)
	except Exception:
		pass
```

## C. Form controller

[`workspace_theme.js`](../business_theme/business_theme/doctype/workspace_theme/workspace_theme.js)

```javascript
frappe.ui.form.on("Workspace Theme", {
	refresh(frm) {
		frappe.business_theme?.sync_locale?.();
		frm.trigger("sidebar_style");
		frm.add_custom_button(__("Preview Theme"), () => {
			const { primary_color, sidebar_style, sidebar_density, sidebar_tint } = frm.doc;
			// Ace updates the model on a debounce. Include the latest editor keystroke.
			const editor_value = (field) =>
				frm.fields_dict?.[field]?.editor?.getValue() ?? frm.doc[field];
			return frappe.business_theme
				.preview({
					primary_color,
					sidebar_style,
					sidebar_density,
					sidebar_tint,
					custom_css: editor_value("custom_css"),
					settings_json: editor_value("settings_json"),
				})
				.catch(() => {
					// frappe.xcall surfaces the server validation message; keep the
					// current preview/active styling rather than rejecting unhandled.
				});
		});
	},

	sidebar_style(frm) {
		const sidebars = frappe.boot?.business_theme?.sidebars || {};
		const options = sidebars[frm.doc.sidebar_style];
		if (!options) return;
		frm.toggle_display("sidebar_tint", options.tinted);
		frm.set_df_property("sidebar_density", "options", options.densities.join("\n"));
		if (!options.densities.includes(frm.doc.sidebar_density)) {
			return frm.set_value("sidebar_density", options.densities[0]);
		}
	},

	after_save() {
		frappe.business_theme.end_preview();
		return frappe.business_theme.refresh_active();
	},
});
```
