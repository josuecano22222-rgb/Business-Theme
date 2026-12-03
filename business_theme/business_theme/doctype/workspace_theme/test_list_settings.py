"""Integration tests for the native List View Settings extension.

Frappe v16 removed the ``total_fields`` DocField from ``List View Settings``;
the native desk bundle now caps list columns at 50. The extension hook must be a
safe no-op there. On a v15 site the original widening behaviour still applies and
is covered by the branch below.
"""

import frappe
from frappe.tests import IntegrationTestCase

from business_theme.list_settings import extend_list_field_options

TOTAL_FIELDS_FILTERS = {
	"doc_type": "List View Settings",
	"field_name": "total_fields",
	"property": "options",
}


def _total_fields_field():
	return frappe.get_meta("List View Settings").get_field("total_fields")


class TestListSettings(IntegrationTestCase):
	def test_extend_is_a_safe_noop_when_field_is_missing(self):
		"""On v16 (no total_fields), the hook must not write or crash."""
		evidence = frappe.db.get_value("Property Setter", TOTAL_FIELDS_FILTERS, "name")
		extend_list_field_options()
		extend_list_field_options()
		if _total_fields_field() is not None:
			self.skipTest("List View Settings.total_fields exists here; no-op path not applicable")
		self.assertIsNone(_total_fields_field())
		self.assertEqual(
			evidence,
			frappe.db.get_value("Property Setter", TOTAL_FIELDS_FILTERS, "name"),
			"the v16 no-op path must not create or rewrite a Property Setter",
		)

	def test_options_are_extended_and_idempotent(self):
		if _total_fields_field() is None:
			self.skipTest("Frappe v16 removed List View Settings.total_fields")
		extend_list_field_options()
		field = _total_fields_field()
		options = field.options.split("\n")
		for value in ("", "4", "10", "11", "40"):
			self.assertIn(value, options)
		name = frappe.db.get_value("Property Setter", TOTAL_FIELDS_FILTERS, "name")
		extend_list_field_options()
		self.assertEqual(
			name,
			frappe.db.get_value("Property Setter", TOTAL_FIELDS_FILTERS, "name"),
		)
		self.assertEqual(
			options, frappe.get_meta("List View Settings").get_field("total_fields").options.split("\n")
		)

	def test_extended_select_value_passes_native_validation(self):
		if _total_fields_field() is None:
			self.skipTest("Frappe v16 removed List View Settings.total_fields")
		extend_list_field_options()
		doc = frappe.new_doc("List View Settings")
		doc.total_fields = "25"
		doc._validate_selects()

	def test_native_settings_persist_extended_limit_and_flags(self):
		if _total_fields_field() is None:
			self.skipTest("Frappe v16 removed List View Settings.total_fields")
		extend_list_field_options()
		name = "Business Theme Test " + frappe.generate_hash(length=8)
		doc = frappe.get_doc(
			{
				"doctype": "List View Settings",
				"name": name,
				"total_fields": "25",
				"disable_count": 1,
				"disable_comment_count": 1,
				"disable_sidebar_stats": 1,
				"disable_auto_refresh": 1,
				"allow_edit": 1,
				"disable_automatic_recency_filters": 1,
				"fields": '[{"fieldname":"name","label":"ID"}]',
			}
		).insert()
		saved = frappe.get_doc("List View Settings", doc.name)
		self.assertEqual(saved.total_fields, "25")

	def test_native_flags_still_persist(self):
		name = "Business Theme Test " + frappe.generate_hash(length=8)
		doc = frappe.get_doc(
			{
				"doctype": "List View Settings",
				"name": name,
				"disable_count": 1,
				"disable_comment_count": 1,
				"disable_sidebar_stats": 1,
				"disable_auto_refresh": 1,
				"allow_edit": 1,
				"disable_automatic_recency_filters": 1,
				"fields": '[{"fieldname":"name","label":"ID"}]',
			}
		).insert()
		saved = frappe.get_doc("List View Settings", doc.name)
		for fieldname in (
			"disable_count",
			"disable_comment_count",
			"disable_sidebar_stats",
			"disable_auto_refresh",
			"allow_edit",
			"disable_automatic_recency_filters",
		):
			self.assertEqual(saved.get(fieldname), 1)
