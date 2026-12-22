"""Narrow, whitelisted RPC for the current user's Desk interface language.

Replaces client-side writes to ``frappe.client.set_value("User", ...)`` so the
browser only ever names a language code, never a DocType, fieldname or user.
"""

from typing import Any

import frappe
from frappe import _


@frappe.whitelist(methods=["POST"])
def set_user_language(language: Any):
	"""Set the logged-in user's own ``User.language`` to an enabled ``Language``.

	``language`` is annotated ``Any`` deliberately so Frappe's whitelist argument
	validator passes untrusted values through to our explicit checks below, which
	raise ``frappe.ValidationError`` (not ``FrappeTypeError``) for non-string input.
	"""
	if frappe.session.user in (None, "", "Guest"):
		frappe.throw(_("Sign in to switch interface language."), frappe.PermissionError)
	if not isinstance(language, str) or not language.strip():
		frappe.throw(_("Language code must be a non-empty string."), frappe.ValidationError)
	language = language.strip()
	if not frappe.db.exists("Language", {"name": language, "enabled": 1}):
		frappe.throw(_("The selected language is not enabled or does not exist."), frappe.ValidationError)

	user = frappe.session.user
	# db.set_value skips User ORM hooks (password/email workflows and permission
	# side effects) while clearing the cached User document. clear_cache(user=...)
	# only clears this user's cache entries (hdel on hashes like "bootinfo" and
	# "lang"), never the shared "bootinfo" hash as a whole.
	frappe.db.set_value("User", user, "language", language)
	frappe.clear_cache(user=user)
	return {"language": language}
