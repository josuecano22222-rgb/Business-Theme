"""Offline unit tests for workspace_theme.py controller logic (no bench needed).

Exercises validate(), on_update(), on_trash(), invalidate_theme(),
_active_theme(), extend_bootinfo(), get_active_theme() and compile_theme_preview()
with an in-memory fake frappe so the actual controller code runs in this sandbox.
"""

import copy
import importlib.util
import json
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
THEME_PATH = ROOT / "business_theme" / "theme.py"
WT_PATH = ROOT / "business_theme/business_theme/doctype/workspace_theme/workspace_theme.py"


def build_stubs():
	frappe_mod = types.ModuleType("frappe")
	frappe_mod.__path__ = []  # make it a package-like module

	class ValidationError(Exception):
		pass

	class PermissionError(Exception):
		pass

	frappe_mod.ValidationError = ValidationError
	frappe_mod.PermissionError = PermissionError
	frappe_mod._ = lambda msg, *a, **k: msg
	frappe_mod.throw = lambda msg, exc=None: (_ for _ in ()).throw((exc or ValidationError)(msg))

	def whitelist(*args, **kwargs):
		if len(args) == 1 and callable(args[0]) and not kwargs:
			return args[0]

		def deco(fn):
			fn._whitelist_methods = kwargs.get("methods")
			return fn

		return deco

	frappe_mod.whitelist = whitelist
	frappe_mod.cache = types.SimpleNamespace(
		get_value=lambda k: None, set_value=lambda k, v: None, delete_value=lambda k: None
	)
	frappe_mod.db = types.SimpleNamespace(
		set_value=lambda *a, **k: None,
		get_value=lambda *a, **k: None,
		after_commit=types.SimpleNamespace(add=lambda fn: None),
	)
	frappe_mod.publish_realtime = lambda *a, **k: None
	frappe_mod.has_permission = lambda *a, **k: True
	frappe_mod.logger = lambda *a, **k: types.SimpleNamespace(warning=lambda *wa, **wk: None)

	document_pkg = types.ModuleType("frappe.model")
	document_pkg.__path__ = []
	document_mod = types.ModuleType("frappe.model.document")

	class Document:
		def load_from_db(self):
			return self

	document_mod.Document = Document
	perms_mod = types.ModuleType("frappe.permissions")
	perms_mod.is_system_user = lambda: True
	utils_mod = types.ModuleType("frappe.utils")
	utils_mod.cint = lambda v: int(v or 0)

	spec = importlib.util.spec_from_file_location("business_theme.theme", THEME_PATH)
	tmod = importlib.util.module_from_spec(spec)
	bt_pkg = types.ModuleType("business_theme")
	bt_pkg.__path__ = []
	sys_modules = {
		"frappe": frappe_mod,
		"frappe.model": document_pkg,
		"frappe.model.document": document_mod,
		"frappe.permissions": perms_mod,
		"frappe.utils": utils_mod,
		"business_theme": bt_pkg,
		"business_theme.theme": tmod,
	}
	spec_wt = importlib.util.spec_from_file_location("business_theme.workspace_theme_offline", WT_PATH)
	wt = importlib.util.module_from_spec(spec_wt)
	with patch.dict(sys.modules, sys_modules):
		spec.loader.exec_module(tmod)
		spec_wt.loader.exec_module(wt)
	return wt, tmod, frappe_mod, perms_mod


wt, tmod, F, PERMS = build_stubs()


class FakeRow(dict):
	pass


class FakeDoc:
	def __init__(self, before=None, changed=(), **values):
		defaults = {
			"name": "Theme A",
			"doctype": "Workspace Theme",
			"is_default": 0,
			"primary_color": "#176b68",
			"sidebar_style": "Minimal",
			"sidebar_density": "Comfortable",
			"sidebar_tint": "",
			"custom_css": "",
			"settings_json": "",
			"default_slot": None,
		}
		defaults.update(values)
		self._data = defaults
		self._before = before
		self._changed = set(changed)
		for k, v in defaults.items():
			setattr(self, k, v)

	def as_dict(self):
		return dict(self._data)

	def update(self, values):
		self._data.update(values)
		for k, v in values.items():
			setattr(self, k, v)

	def get_doc_before_save(self):
		return self._before

	def _needs_invalidation(self):
		return wt.WorkspaceTheme._needs_invalidation(self)

	def has_value_changed(self, fieldname):
		return fieldname in self._changed or (self._before is None)


def run_validate(doc):
	wt.WorkspaceTheme.validate(doc)


def run_on_update(doc):
	wt.WorkspaceTheme.on_update(doc)


def run_on_trash(doc):
	wt.WorkspaceTheme.on_trash(doc)


class TestWorkspaceThemeControllerOffline(unittest.TestCase):
	def setUp(self):
		self.cache_store = {}
		self.deleted_keys = []
		self.published = []
		self.db_set = []
		self.after_commit = []
		self.system_user = True

		F.cache = types.SimpleNamespace(
			get_value=lambda k: self.cache_store.get(k),
			set_value=lambda k, v: self.cache_store.__setitem__(k, v),
			delete_value=lambda k: (self.deleted_keys.append(k), self.cache_store.pop(k, None)),
		)
		F.db = types.SimpleNamespace(
			set_value=lambda *a, **k: self.db_set.append((a, k)),
			get_value=lambda *a, **k: None,
			after_commit=types.SimpleNamespace(add=lambda fn: self.after_commit.append(fn)),
		)
		F.publish_realtime = lambda *a, **k: self.published.append((a, k))
		F.has_permission = lambda *a, **k: True
		PERMS.is_system_user = lambda: self.system_user
		# Patch module-global helpers too where functions call them directly
		wt.is_system_user = lambda: self.system_user

	def test_validate_normalizes_and_demotes_only_on_promotion(self):
		draft = FakeDoc(is_default=0, primary_color="#ABCDEF", settings_json='{"widget_radius": 20}')
		run_validate(draft)
		self.assertEqual(draft.primary_color, "#abcdef")
		self.assertEqual(draft.default_slot, None)
		self.assertIn('"widget_radius": 20', draft.settings_json)
		self.assertEqual(self.db_set, [])

		# Promotion from non-default -> demotes others to (is_default=0, default_slot=None)
		promoting = FakeDoc(is_default=1, name="Promoted")
		promoting._before = FakeRow(is_default=0)
		run_validate(promoting)
		self.assertEqual(promoting.default_slot, "active")
		self.assertEqual(len(self.db_set), 1)
		args, _ = self.db_set[0]
		self.assertEqual(args[0], wt.DOCTYPE)
		self.assertEqual(args[2], {"is_default": 0, "default_slot": None})

		# Re-saving an already-default theme (e.g. editing CSS) must NOT run demotion SQL.
		self.db_set.clear()
		resave = FakeDoc(is_default=1, name="AlreadyDefault", primary_color="#112233")
		resave._before = FakeRow(is_default=1)
		run_validate(resave)
		self.assertEqual(self.db_set, [])

		# Brand-new default on an empty table also promotes cleanly.
		new_default = FakeDoc(is_default=1, name="NewDefault")
		run_validate(new_default)
		self.assertEqual(len(self.db_set), 1)

	def test_load_from_db_normalizes_json_dict_to_canonical_str(self):
		def load_with(settings):
			doc = object.__new__(wt.WorkspaceTheme)
			doc.settings_json = settings
			out = doc.load_from_db()
			self.assertIs(out, doc)
			return doc.settings_json

		# PostgreSQL psycopg2 returns fieldtype JSON (native json column) as a dict on SELECT.
		loaded = load_with({"widget_radius": 20, "dashboard_gap": 8})
		self.assertIsInstance(loaded, str)
		self.assertEqual(json.loads(loaded), {"widget_radius": 20, "dashboard_gap": 8})
		self.assertEqual(loaded, '{\n  "widget_radius": 20,\n  "dashboard_gap": 8\n}')

		# Empty JSON object (what validate() stores by default) also normalizes cleanly.
		self.assertEqual(load_with({}), "{}")

		# MariaDB longtext values (already str) and NULL/None pass through untouched.
		self.assertEqual(load_with('{"widget_radius": 14}'), '{"widget_radius": 14}')
		self.assertIsNone(load_with(None))

	def test_drafts_never_schedule_invalidation_active_changes_do(self):
		# Draft create, draft edit, draft delete -> silent
		draft_new = FakeDoc(is_default=0)
		run_on_update(draft_new)
		draft_edit = FakeDoc(is_default=0, changed=("primary_color",), primary_color="#123456")
		draft_edit._before = FakeRow(is_default=0)
		run_on_update(draft_edit)
		run_on_trash(draft_new)
		self.assertEqual(self.after_commit, [])

		# Draft save where only non-presentation fields changed on active -> silent
		meta_only = FakeDoc(is_default=1, changed=("is_default",))  # same default state
		meta_only._before = FakeRow(is_default=1)
		meta_only._changed = set()
		run_on_update(meta_only)
		self.assertEqual(self.after_commit, [])

		# Active edit of a presentation field -> scheduled after commit
		edit_active = FakeDoc(is_default=1, changed=("primary_color",), primary_color="#222222")
		edit_active._before = FakeRow(is_default=1)
		run_on_update(edit_active)
		self.assertEqual(self.after_commit, [wt.invalidate_theme])
		self.after_commit.clear()

		# Promotion from draft -> scheduled
		promote = FakeDoc(is_default=1)
		promote._before = FakeRow(is_default=0)
		run_on_update(promote)
		self.assertEqual(self.after_commit, [wt.invalidate_theme])
		self.after_commit.clear()

		# Un-setting default -> scheduled
		lose_default = FakeDoc(is_default=0)
		lose_default._before = FakeRow(is_default=1)
		run_on_update(lose_default)
		self.assertEqual(self.after_commit, [wt.invalidate_theme])
		self.after_commit.clear()

		# Deleting active default -> scheduled; deleting draft -> silent
		run_on_trash(FakeDoc(is_default=1))
		self.assertEqual(self.after_commit, [wt.invalidate_theme])

	def test_invalidate_never_touches_bootinfo_hash(self):
		deleted = []
		deleted_bootinfo = []
		F.cache = types.SimpleNamespace(
			delete_value=lambda key: deleted.append(key),
			delete_key=lambda key: deleted_bootinfo.append(key),
		)
		self.published.clear()
		wt.invalidate_theme()
		self.assertEqual(deleted, [wt.CACHE_KEY])
		self.assertEqual(deleted_bootinfo, [])
		self.assertEqual(self.published, [(("business_theme_changed",), {"room": "all"})])

	def test_active_theme_uses_narrow_query_and_revision_tagged_cache(self):
		# Case 1: active exists in DB, cache misses, then hits on revision.
		calls = []
		modi = "2026-12-21 10:00:00"

		def get_value(doctype, filters, fields, **kw):
			calls.append((doctype, filters, list(fields), dict(kw)))
			if filters == {"is_default": 1} and "name" in fields:
				return FakeRow(name="ActiveOne", modified=modi)
			if filters == "ActiveOne":
				return FakeRow(primary_color="#112233")
			raise AssertionError(f"Unexpected query: {filters}")

		F.db = types.SimpleNamespace(
			get_value=get_value, set_value=F.db.set_value, after_commit=F.db.after_commit
		)
		p1 = wt._active_theme()
		self.assertEqual(p1["variables"]["--bt-primary"], "#112233")
		# First query must ONLY ask for name + modified (narrow query).
		self.assertEqual(calls[0][2], ["name", "modified"])
		self.assertEqual(self.cache_store.get(wt.CACHE_KEY)[0], ("ActiveOne", modi))

		# Hit: only the narrow query runs; payload served from cache.
		calls.clear()
		p2 = wt._active_theme()
		self.assertEqual(p2, p1)
		self.assertEqual(len(calls), 1)
		self.assertEqual(calls[0][2], ["name", "modified"])

		# Case 2: no default in DB -> built-in defaults with revision None.
		calls.clear()
		self.cache_store.clear()
		F.db = types.SimpleNamespace(
			get_value=lambda *a, **k: None, set_value=F.db.set_value, after_commit=F.db.after_commit
		)
		p3 = wt._active_theme()
		self.assertEqual(p3, tmod.compile_theme({}))
		self.assertEqual(self.cache_store[wt.CACHE_KEY][0], None)

	def test_extend_bootinfo_and_rpc_gates_and_fallback(self):
		self.system_user = False
		boot = {}
		wt.extend_bootinfo(boot)
		self.assertEqual(boot, {})
		with self.assertRaises(F.PermissionError):
			wt.get_active_theme()

		self.system_user = True
		boot = {}
		wt.extend_bootinfo(boot)
		self.assertIn("business_theme", boot)
		self.assertIn("variables", boot["business_theme"]["active"])
		self.assertEqual(boot["business_theme"]["sidebars"], tmod.SIDEBARS)

		# Simulate broken DB/cache in _active_theme: boot falls back to defaults and never raises.
		orig_active = wt._active_theme
		try:
			wt._active_theme = lambda: (_ for _ in ()).throw(RuntimeError("db down"))
			boot2 = {}
			wt.extend_bootinfo(boot2)
			self.assertEqual(boot2["business_theme"]["active"], tmod.compile_theme({}))
		finally:
			wt._active_theme = orig_active

	def test_preview_compiles_without_writes_or_cache(self):
		self.writes_before = len(self.db_set)
		calls = []
		orig_perms = F.has_permission
		F.has_permission = lambda *a, **k: calls.append((a, k)) or True
		try:
			out = wt.compile_theme_preview('{"primary_color": "#fafafa"}')
			self.assertEqual(out["variables"]["--bt-on-primary"], "#000000")
			self.assertEqual(len(self.db_set), self.writes_before)
			self.assertEqual(self.after_commit, [])
			self.assertTrue(calls)
			# Permission failure propagates via has_permission(throw=True)
			F.has_permission = lambda *a, **k: (_ for _ in ()).throw(F.PermissionError("no"))
			with self.assertRaises(F.PermissionError):
				wt.compile_theme_preview({})
		finally:
			F.has_permission = orig_perms


if __name__ == "__main__":
	unittest.main()
