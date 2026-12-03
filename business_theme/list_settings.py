"""Extend Frappe's native List View Settings field limit without changing core files.

Frappe v16.62.2 removed the ``total_fields`` DocField from the native ``List View
Settings`` DocType and caps list columns at 50 in the desk bundle
(``max_number_of_fields``), splicing the hidden Tag column in *after* the slice.
On v16 there is therefore nothing to extend: this function detects the missing field
and exits without touching the database.

The v15 code path is kept for sites still bridging from v15 during a rolling upgrade.
It is a no-op on v16.
"""

import frappe

MAX_FIELDS = 40


def extend_list_field_options():
	"""Run after install/model sync; preserve any pre-existing custom select options."""
	field = frappe.get_meta("List View Settings").get_field("total_fields")
	if not field:
		# Frappe v16 removed the total_fields DocField; the native desk bundle
		# caps columns at 50. Nothing to extend — do not write a Property Setter.
		frappe.logger("business_theme").info(
			"List View Settings.total_fields is absent (Frappe v16); skipping the "
			"field-limit extension. Native v16 cap is 50 columns."
		)
		return
	filters = {
		"doc_type": "List View Settings",
		"field_name": "total_fields",
		"property": "options",
	}
	name = frappe.db.get_value("Property Setter", filters, "name")
	options = (field.options or "").split("\n")
	for number in range(4, MAX_FIELDS + 1):
		if str(number) not in options:
			options.append(str(number))
	value = "\n".join(options)
	if value == (field.options or ""):
		return
	if name:
		setter = frappe.get_doc("Property Setter", name)
		setter.value = value
		setter.save(ignore_permissions=True)
	else:
		frappe.make_property_setter(
			{
				"doctype": "List View Settings",
				"doctype_or_field": "DocField",
				"fieldname": "total_fields",
				"property": "options",
				"value": value,
				"property_type": "Small Text",
			},
			ignore_validate=True,
		)
	frappe.clear_cache(doctype="List View Settings")
