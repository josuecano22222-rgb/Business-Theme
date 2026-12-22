"""Offline unit tests for business_theme/user_settings.py (no bench needed)."""

import importlib.util
import inspect
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import patch

MODULE_PATH = Path(__file__).resolve().parents[2] / "business_theme" / "user_settings.py"


def load_module():
	class ValidationError(Exception):
		pass

	class PermissionError(Exception):
		pass

	def _(msg, *args, **kwargs):
		return msg

	def throw(msg, exc=None):
		raise (exc or ValidationError)(msg)

	def whitelist(*args, **kwargs):
		# Supports both @frappe.whitelist and @frappe.whitelist(...)
		if len(args) == 1 and callable(args[0]) and not kwargs:
			return args[0]

		def deco(fn):
			fn.whitelisted = True
			return fn

		return deco

	frappe_stub = types.ModuleType("frappe")
	frappe_stub._ = _
	frappe_stub.whitelist = whitelist
	frappe_stub.throw = throw
	frappe_stub.ValidationError = ValidationError
	frappe_stub.PermissionError = PermissionError
	frappe_stub.session = types.SimpleNamespace(user="Administrator")
	frappe_stub.db = types.SimpleNamespace(set_value=None, exists=None)
	frappe_stub.clear_cache = lambda **kw: None

	spec = importlib.util.spec_from_file_location("bt_user_settings_offline", MODULE_PATH)
	module = importlib.util.module_from_spec(spec)
	with patch.dict(sys.modules, {"frappe": frappe_stub}):
		spec.loader.exec_module(module)
	return module, frappe_stub


module, frappe_stub = load_module()


class TestUserSettingsOffline(unittest.TestCase):
	def setUp(self):
		self.db_calls = []
		self.clear_calls = []
		self.enabled = {("Language", "en"), ("Language", "ar"), ("Language", "fr")}
		frappe_stub.session.user = "tester@example.com"

		def fake_exists(doctype, filters=None):
			if isinstance(filters, dict):
				name = filters.get("name")
				return (doctype, name) in self.enabled and filters.get("enabled") == 1
			return (doctype, filters) in {(d, n) for d, n in self.enabled}

		frappe_stub.db.exists = fake_exists
		frappe_stub.db.set_value = lambda *args, **kwargs: self.db_calls.append((args, kwargs))
		frappe_stub.clear_cache = lambda **kw: self.clear_calls.append(kw)

	def test_signature_is_exactly_one_parameter_and_whitelisted(self):
		sig = inspect.signature(module.set_user_language)
		self.assertEqual(list(sig.parameters), ["language"])
		self.assertFalse(any(p.kind == p.VAR_POSITIONAL for p in sig.parameters.values()))
		self.assertTrue(getattr(module.set_user_language, "whitelisted", False))
		# A type hint is required by Frappe's missing-argument-type-hint Semgrep rule;
		# `Any` keeps our own ValidationError branch reachable on non-string inputs.
		self.assertIn("language", inspect.get_annotations(module.set_user_language))

	def test_valid_language_sets_own_user_and_clears_only_own_cache(self):
		out = module.set_user_language("ar")
		self.assertEqual(out, {"language": "ar"})
		self.assertEqual(self.db_calls, [(("User", "tester@example.com", "language", "ar"), {})])
		self.assertEqual(self.clear_calls, [{"user": "tester@example.com"}])

		self.db_calls.clear()
		self.clear_calls.clear()
		module.set_user_language(" en ")  # trimmed safely before write
		self.assertEqual(self.db_calls[0][0], ("User", "tester@example.com", "language", "en"))

	def test_guest_is_rejected_with_permission_error(self):
		for guest in ("Guest", "", None):
			frappe_stub.session.user = guest
			with self.assertRaises(frappe_stub.PermissionError):
				module.set_user_language("ar")
		self.assertEqual(self.db_calls, [])
		self.assertEqual(self.clear_calls, [])

	def test_invalid_disabled_or_missing_language_is_rejected(self):
		self.enabled.discard(("Language", "fr"))  # 'fr' record is disabled
		for bad in ("", "   ", None, 123, ["ar"], {"language": "ar"}, "zz", "fr"):
			with self.subTest(bad=bad):
				with self.assertRaises(frappe_stub.ValidationError):
					module.set_user_language(bad)
		self.assertEqual(self.db_calls, [])
		self.assertEqual(self.clear_calls, [])


if __name__ == "__main__":
	unittest.main()
