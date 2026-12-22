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
