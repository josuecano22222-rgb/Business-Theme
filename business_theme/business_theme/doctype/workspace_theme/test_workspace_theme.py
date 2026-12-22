import csv
import inspect
import io
import json
from pathlib import Path
from unittest.mock import patch

import frappe
from frappe.tests import IntegrationTestCase, set_user
from frappe.translate import get_translations_from_csv

from business_theme.theme import DEFAULT_PRIMARY, SIDEBARS, compile_theme
from business_theme.user_settings import set_user_language

from . import workspace_theme as wt_module
from .workspace_theme import (
	CACHE_KEY,
	DOCTYPE,
	compile_theme_preview,
	extend_bootinfo,
	get_active_theme,
	invalidate_theme,
)


def bt_pings(mock):
	return [call for call in mock.call_args_list if call.args and call.args[0] == "business_theme_changed"]


class TestWorkspaceTheme(IntegrationTestCase):
	def setUp(self):
		super().setUp()
		# Reset any pending transaction/callback queue left over from earlier work;
		# every write made by this test is undone by our cleanup rollback below.
		frappe.db.rollback()
		previous_user = frappe.session.user
		frappe.set_user("Administrator")
		self.addCleanup(frappe.set_user, previous_user)
		self.addCleanup(frappe.db.rollback)
		self.addCleanup(frappe.cache.delete_value, CACHE_KEY)
		frappe.cache.delete_value(CACHE_KEY)
		# Neutralize any default already on a non-fresh site (rolled back in cleanup)
		# so fallback expectations do not depend on pre-existing records.
		frappe.db.set_value(DOCTYPE, {"is_default": 1}, {"is_default": 0, "default_slot": None})

	def new_theme(self, **values):
		return frappe.get_doc({"doctype": DOCTYPE, "theme_name": frappe.generate_hash(length=12), **values})

	def test_default_replacement_and_fallback(self):
		first = self.new_theme(is_default=1, primary_color="#ABCDEF").insert()
		frappe.db.after_commit.run()
		self.assertEqual(first.name, first.theme_name)
		self.assertEqual(get_active_theme()["variables"]["--bt-primary"], "#abcdef")

		second = self.new_theme(is_default=1, primary_color="#123456").insert()
		frappe.db.after_commit.run()
		self.assertEqual(frappe.db.get_value(DOCTYPE, first.name, "is_default"), 0)
		self.assertIsNone(frappe.db.get_value(DOCTYPE, first.name, "default_slot"))
		self.assertEqual(frappe.db.count(DOCTYPE, {"is_default": 1}), 1)
		self.assertEqual(get_active_theme()["variables"]["--bt-primary"], "#123456")

		second.is_default = 0
		second.save()
		frappe.db.after_commit.run()
		self.assertEqual(get_active_theme(), compile_theme({}))

		second.is_default = 1
		second.save()
		frappe.db.after_commit.run()
		second.delete()
		frappe.db.after_commit.run()
		self.assertEqual(get_active_theme()["variables"]["--bt-primary"], DEFAULT_PRIMARY)

	def test_default_slot_is_unique_but_drafts_are_not(self):
		self.new_theme().insert()
		self.new_theme().insert()
		active = self.new_theme(is_default=1).insert()
		self.assertEqual(active.default_slot, "active")
		self.assertEqual(frappe.db.count(DOCTYPE, {"default_slot": None, "name": ("in", [active.name])}), 0)

		# Exercise the real DB unique constraint directly via db_insert (skips the
		# validate() demotion hook) inside a savepoint that is always rolled back.
		conflict = self.new_theme(
			is_default=1,
			default_slot="active",
			primary_color="#176b68",
			sidebar_style="Minimal",
			sidebar_density="Comfortable",
		)
		conflict.name = conflict.theme_name
		sp = "bt_default_slot_sp"
		frappe.db.savepoint(sp)
		caught = False
		try:
			conflict.db_insert()
		except frappe.UniqueValidationError:
			caught = True
		finally:
			frappe.db.rollback(save_point=sp)
		self.assertTrue(caught, "A second row with default_slot='active' must be rejected by the DB")
		self.assertFalse(frappe.db.exists(DOCTYPE, conflict.name))
		self.assertEqual(frappe.db.count(DOCTYPE, {"is_default": 1}), 1)

	def test_drafts_never_invalidate_cache_or_broadcast(self):
		sentinel = ("test-draft-sentinel", {"draft": True})
		with patch.object(frappe, "publish_realtime") as publish:
			draft = self.new_theme(is_default=0).insert()
			frappe.db.after_commit.run()
			publish.reset_mock()
			frappe.cache.set_value(CACHE_KEY, sentinel)

			draft.primary_color = "#112233"
			draft.save()
			draft2 = self.new_theme(is_default=0, primary_color="#445566").insert()
			draft2.delete()
			draft.delete()
			frappe.db.after_commit.run()

			self.assertEqual(frappe.cache.get_value(CACHE_KEY), sentinel)
			self.assertEqual(bt_pings(publish), [])

	def test_active_changes_invalidate_only_after_commit_and_rollback_drops_them(self):
		doc = self.new_theme(is_default=1).insert()
		frappe.db.after_commit.run()
		self.assertIsNotNone(get_active_theme())

		with patch.object(frappe, "publish_realtime") as publish:
			# Edit active default: cached entry survives until after_commit runs.
			doc.primary_color = "#223344"
			doc.save()
			self.assertIsNotNone(frappe.cache.get_value(CACHE_KEY))
			self.assertEqual(bt_pings(publish), [])
			frappe.db.after_commit.run()
			self.assertIsNone(frappe.cache.get_value(CACHE_KEY))
			self.assertEqual(len(bt_pings(publish)), 1)

			# Re-saving the active default with unchanged presentation fields is a no-op.
			get_active_theme()
			publish.reset_mock()
			doc.save()
			frappe.db.after_commit.run()
			self.assertIsNotNone(frappe.cache.get_value(CACHE_KEY))
			self.assertEqual(bt_pings(publish), [])

			# Rollback discards the queued invalidation without touching CACHE_KEY.
			doc.primary_color = "#556677"
			doc.save()
			self.assertIsNotNone(frappe.cache.get_value(CACHE_KEY))
			frappe.db.rollback()
			self.assertIsNotNone(frappe.cache.get_value(CACHE_KEY))
			self.assertEqual(bt_pings(publish), [])

	def test_bootinfo_hash_survives_every_invalidation_path(self):
		field = f"bt-test-{frappe.generate_hash(length=10)}"
		self.addCleanup(frappe.cache.hdel, "bootinfo", field)
		frappe.cache.hset("bootinfo", field, {"sentinel": True})

		doc = self.new_theme(is_default=1).insert()
		frappe.db.after_commit.run()
		self.assertIsNotNone(frappe.cache.hget("bootinfo", field))

		invalidate_theme()
		self.assertIsNone(frappe.cache.get_value(CACHE_KEY))
		self.assertIsNotNone(frappe.cache.hget("bootinfo", field))

		doc.delete()
		frappe.db.after_commit.run()
		self.assertIsNotNone(frappe.cache.hget("bootinfo", field))

	def test_boot_preview_and_save_share_a_compiler(self):
		base = self.new_theme(is_default=1).insert()
		frappe.db.after_commit.run()
		original = get_active_theme()
		draft = {
			"primary_color": "#FAFAFA",
			"sidebar_style": "Floating",
			"sidebar_density": "Spacious",
			"sidebar_tint": "#234567",
			"custom_css": "/* Cards */ .widget, .desk-sidebar { border-radius: 16px; }",
			"settings_json": '{"widget_radius": 0, "widget_padding": 18, "dashboard_gap": 8}',
		}
		preview = compile_theme_preview(json.dumps(draft))
		self.assertEqual(get_active_theme(), original)
		self.assertEqual(preview["variables"]["--bt-on-primary"], "#000000")
		self.assertEqual(preview["variables"]["--bt-widget-radius"], "0px")
		self.assertEqual(preview["variables"]["--bt-sidebar-tint"], "#234567")
		self.assertIn("body.bt-desk .body-sidebar", preview["custom_css"])
		base.update(draft)
		base.save()
		frappe.db.after_commit.run()
		base.reload()
		self.assertNotIn("/*", base.custom_css)
		self.assertEqual(base.primary_color, "#fafafa")
		bootinfo = {}
		extend_bootinfo(bootinfo)
		self.assertEqual(bootinfo["business_theme"], {"active": preview, "sidebars": SIDEBARS})
		self.assertEqual(set(preview), {"sidebar_style", "variables", "custom_css"})

	def test_settings_json_round_trip_is_db_portable(self):
		settings = {"widget_radius": 20, "dashboard_gap": 8}
		doc = self.new_theme(is_default=1, settings_json=settings).insert()
		frappe.db.after_commit.run()
		doc.reload()
		# MariaDB (longtext) and PostgreSQL (native json via psycopg2) must expose the same str on docs.
		self.assertIsInstance(doc.settings_json, str)
		self.assertEqual(json.loads(doc.settings_json), settings)

		compiled = get_active_theme()
		self.assertEqual(compiled["variables"]["--bt-widget-radius"], "20px")
		self.assertEqual(compiled["variables"]["--bt-dashboard-gap"], "8px")
		self.assertIsNotNone(frappe.cache.get_value(CACHE_KEY))

		# A no-op save on a freshly loaded default must not think settings_json changed or evict CACHE_KEY.
		fresh = frappe.get_doc(DOCTYPE, doc.name)
		fresh.load_doc_before_save()
		fresh.validate()
		self.assertFalse(fresh.has_value_changed("settings_json"))
		fresh.save()
		frappe.db.after_commit.run()
		self.assertIsNotNone(frappe.cache.get_value(CACHE_KEY))

		# Direct db.get_value returns str on MariaDB and dict on PostgreSQL; compile_theme handles both.
		raw = frappe.db.get_value(DOCTYPE, doc.name, "settings_json")
		self.assertEqual(compile_theme({"settings_json": raw})["variables"]["--bt-widget-radius"], "20px")

		# Changing settings_json still invalidates after commit and updates compiled variables.
		fresh.settings_json = '{"widget_radius": 6, "dashboard_gap": 12}'
		fresh.save()
		frappe.db.after_commit.run()
		self.assertIsNone(frappe.cache.get_value(CACHE_KEY))
		self.assertEqual(get_active_theme()["variables"]["--bt-widget-radius"], "6px")

	def test_invalid_drafts_and_saves_are_rejected(self):
		for fields in (
			{"primary_color": "blue"},
			{"sidebar_tint": "#12345g"},
			{"sidebar_style": "Other"},
			{"sidebar_style": "Minimal", "sidebar_density": "Spacious"},
			{"settings_json": "{"},
			{"settings_json": "[]"},
			{"settings_json": {"arbitrary": 1}},
			{"settings_json": {"widget_radius": True}},
			{"settings_json": {"dashboard_gap": 33}},
			{"custom_css": "@import 'palette.css';"},
			{"custom_css": "body { color: #fff; }"},
			{"custom_css": ".widget { color: url(/palette); }"},
			{"custom_css": ".widget { position: fixed; }"},
			{"custom_css": ".widget { padding-inline: 4px !important; }"},
		):
			with self.subTest(fields=fields):
				with self.assertRaises(frappe.ValidationError):
					compile_theme_preview(fields)
				with self.assertRaises(frappe.ValidationError):
					self.new_theme(**fields).insert()

	def test_desk_access_boot_fallback_and_editor_permissions(self):
		reader = frappe.get_doc(
			{
				"doctype": "User",
				"email": f"theme-{frappe.generate_hash(length=8)}@example.com",
				"first_name": "Theme Reader",
				"send_welcome_email": 0,
				"roles": [{"role": "Workspace Manager"}],
			}
		).insert()
		self.assertEqual(frappe.db.get_value("User", reader.name, "user_type"), "System User")

		with set_user(reader.name):
			self.assertIn("variables", get_active_theme())
			boot = {}
			extend_bootinfo(boot)
			self.assertIn("business_theme", boot)
			self.assertFalse(frappe.has_permission(DOCTYPE, "read"))
			with self.assertRaises(frappe.PermissionError):
				compile_theme_preview({})
			with self.assertRaises(frappe.PermissionError):
				self.new_theme().insert()

		with set_user("Guest"):
			with self.assertRaises(frappe.PermissionError):
				get_active_theme()
			boot = {}
			extend_bootinfo(boot)
			self.assertNotIn("business_theme", boot)

		# Website Users (not just Guest) also receive no theme boot payload.
		website_user = frappe.get_doc(
			{
				"doctype": "User",
				"email": f"web-{frappe.generate_hash(length=8)}@example.com",
				"first_name": "Website Visitor",
				"send_welcome_email": 0,
				"user_type": "Website User",
			}
		).insert()
		self.assertEqual(frappe.db.get_value("User", website_user.name, "user_type"), "Website User")
		with set_user(website_user.name):
			with self.assertRaises(frappe.PermissionError):
				get_active_theme()
			boot = {}
			extend_bootinfo(boot)
			self.assertNotIn("business_theme", boot)

		# A compiler/cache failure must never break Desk boot for system users.
		with set_user("Administrator"):
			with patch.object(wt_module, "_active_theme", side_effect=RuntimeError("cache offline")):
				boot = {}
				extend_bootinfo(boot)
				self.assertEqual(boot["business_theme"], {"active": compile_theme({}), "sidebars": SIDEBARS})

	def test_set_user_language_rpc_contract_and_cache_scope(self):
		self.assertEqual(list(inspect.signature(set_user_language).parameters), ["language"])
		# Enable ar and en inside this transaction only (rolled back in cleanup).
		for code in ("en", "ar"):
			frappe.db.set_value("Language", code, "enabled", 1)

		reader = frappe.get_doc(
			{
				"doctype": "User",
				"email": f"lang-{frappe.generate_hash(length=8)}@example.com",
				"first_name": "Language Switcher",
				"send_welcome_email": 0,
				"roles": [{"role": "Workspace Manager"}],
			}
		).insert()
		admin_language_before = frappe.db.get_value("User", "Administrator", "language")

		with set_user(reader.name):
			self.assertEqual(set_user_language("ar"), {"language": "ar"})
			self.assertEqual(frappe.db.get_value("User", reader.name, "language"), "ar")
			self.assertEqual(set_user_language("en")["language"], "en")
			self.assertEqual(frappe.db.get_value("User", reader.name, "language"), "en")
			self.assertEqual(frappe.db.get_value("User", "Administrator", "language"), admin_language_before)

			for bad in (None, "", "   ", 123, ["ar"], {"code": "ar"}):
				with self.assertRaises(frappe.ValidationError):
					set_user_language(bad)
			with self.assertRaises(frappe.ValidationError):
				set_user_language("zz-not-a-language")
			with self.assertRaises(TypeError):
				set_user_language("ar", user="Administrator")
			self.assertEqual(frappe.db.get_value("User", reader.name, "language"), "en")

		# A real Language record that is disabled must be rejected too.
		other = frappe.db.get_value("Language", {"enabled": 1, "name": ("not in", ("en", "ar"))}, "name")
		if other:
			frappe.db.set_value("Language", other, "enabled", 0)
			with self.assertRaises(frappe.ValidationError):
				set_user_language(other)

		with set_user("Guest"):
			with self.assertRaises(frappe.PermissionError):
				set_user_language("ar")
		# The Guest user row itself was never modified.
		self.assertNotEqual(frappe.db.get_value("User", "Guest", "language"), "ar")

	def test_arabic_labels_messages_and_catalog_shape(self):
		catalog = Path(__file__).resolve().parents[3] / "translations" / "ar.csv"
		self.assertTrue(catalog.is_file(), f"Missing Arabic catalog at {catalog}")
		raw = catalog.read_bytes()
		self.assertNotIn(b"\r\n", raw)
		rows = list(csv.reader(io.StringIO(raw.decode("utf-8"))))
		self.assertGreater(len(rows), 40)
		self.assertTrue(all(len(row) == 2 and row[0] and row[1] for row in rows))
		msgids = [row[0] for row in rows]
		self.assertEqual(len(msgids), len(set(msgids)), "Duplicate msgids in ar.csv")
		self.assertNotIn("msgid", msgids)
		for source, translated in rows:
			with self.subTest(source=source):
				self.assertTrue(
					any("\u0600" <= ch <= "\u06ff" for ch in translated),
					f"Missing Arabic script in translation of {source!r}",
				)

		# Use Frappe's own CSV reader (reads the app's ar.csv from disk directly and
		# drops/warns on malformed row lengths) instead of mutating Redis caches.
		translations = get_translations_from_csv("ar", "business_theme")
		for source, translated in rows:
			self.assertEqual(translations.get(source), translated.strip())
		for required in (
			"Preview Theme",
			"Switch to English",
			"Choose a supported sidebar style.",
			"The interface language could not be updated.",
			"Save or discard your changes before switching languages.",
			"Sign in to switch interface language.",
			"Language code must be a non-empty string.",
			"The selected language is not enabled or does not exist.",
			"Custom CSS is too deeply nested (line {0}).",
			"Custom CSS has unbalanced braces or an unclosed comment (line {0}).",
			"Only component style rules are allowed in Custom CSS (line {0}).",
			"Unsupported component selector on line {0}.",
			"Unsupported CSS property or value on line {0}.",
		):
			self.assertIn(required, translations)
