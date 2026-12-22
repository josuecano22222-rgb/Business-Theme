"""Offline unit tests for business_theme/theme.py (no bench or MariaDB needed).

Run with PYTHONPATH=/tmp/bt-pydeps (or any env with tinycss2>=1.4,<2):
    python3 -m unittest tests.unit.test_theme -v
"""

import copy
import importlib.util
import json
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import patch

import tinycss2

THEME_PATH = Path(__file__).resolve().parents[2] / "business_theme" / "theme.py"


def load_theme_module():
	"""Load business_theme/theme.py directly with a minimal stubbed frappe."""

	def _(msg, *args, **kwargs):
		return msg

	def throw(msg, exc=None):
		raise (exc or frappe_stub.ValidationError)(msg)

	frappe_stub = types.ModuleType("frappe")
	frappe_stub._ = _
	frappe_stub.ValidationError = type("ValidationError", (Exception,), {})
	frappe_stub.throw = throw

	spec = importlib.util.spec_from_file_location("bt_theme_offline", THEME_PATH)
	module = importlib.util.module_from_spec(spec)
	with patch.dict(sys.modules, {"frappe": frappe_stub}):
		spec.loader.exec_module(module)
	module._test_validation_error = frappe_stub.ValidationError
	return module, frappe_stub


theme, frappe_stub = load_theme_module()
ValidationError = frappe_stub.ValidationError


class TestThemeCompiler(unittest.TestCase):
	def assert_invalid(self, values, contains=None):
		with self.assertRaises(ValidationError) as ctx:
			theme.compile_theme(values)
		if contains:
			self.assertIn(contains, str(ctx.exception))
		return str(ctx.exception)

	def test_defaults_and_compile_contract(self):
		out = theme.compile_theme({})
		self.assertEqual(out["sidebar_style"], "Minimal")
		self.assertEqual(out["variables"]["--bt-primary"], "#176b68")
		self.assertEqual(out["variables"]["--bt-on-primary"], "#ffffff")
		self.assertEqual(out["variables"]["--bt-widget-radius"], "12px")
		self.assertEqual(out["variables"]["--bt-widget-padding"], "12px")
		self.assertEqual(out["variables"]["--bt-dashboard-gap"], "16px")
		self.assertEqual(out["variables"]["--bt-sidebar-row"], "34px")
		self.assertEqual(out["variables"]["--bt-sidebar-tint"], "#176b68")
		self.assertEqual(out["custom_css"], "")

	def test_contrast_choice_for_light_and_dark_primaries(self):
		for light in ("#ffffff", "#fafafa", "#FFFFFE"):
			out = theme.compile_theme({"primary_color": light})
			self.assertEqual(out["variables"]["--bt-on-primary"], "#000000", light)
		for dark in ("#000000", "#176b68", "#123456"):
			out = theme.compile_theme({"primary_color": dark})
			self.assertEqual(out["variables"]["--bt-on-primary"], "#ffffff", dark)

	def test_sidebar_styles_densities_and_tint_rules(self):
		self.assertEqual(set(theme.SIDEBARS), {"Minimal", "Glassmorphism", "Floating", "Expanded"})
		for style, spec in theme.SIDEBARS.items():
			for density in spec["densities"]:
				out = theme.compile_theme(
					{"sidebar_style": style, "sidebar_density": density, "sidebar_tint": "#336699"}
				)
				self.assertEqual(out["sidebar_style"], style)
				expected_row = {"Compact": "28px", "Comfortable": "34px", "Spacious": "42px"}[density]
				self.assertEqual(out["variables"]["--bt-sidebar-row"], expected_row)
				# Tint only applies on tinted sidebar styles; non-tinted fall back to primary.
				if spec["tinted"]:
					self.assertEqual(out["variables"]["--bt-sidebar-tint"], "#336699")
				else:
					self.assertEqual(out["variables"]["--bt-sidebar-tint"], "#176b68")

		self.assert_invalid({"sidebar_style": "Neon"})
		self.assert_invalid({"sidebar_style": 123})
		self.assert_invalid({"sidebar_density": "Ultra"})
		self.assert_invalid({"sidebar_style": "Minimal", "sidebar_density": "Spacious"})
		self.assert_invalid({"sidebar_style": "Floating", "sidebar_density": "Compact"})
		self.assert_invalid({"sidebar_tint": "#xyz"})
		self.assert_invalid({"primary_color": "teal"})
		self.assert_invalid({"primary_color": "#12345"})

	def test_widget_size_limits_types_and_unknown_keys(self):
		out = theme.compile_theme(
			{"settings_json": {"widget_radius": 0, "widget_padding": 32, "dashboard_gap": 4}}
		)
		self.assertEqual(out["variables"]["--bt-widget-radius"], "0px")
		self.assertEqual(out["variables"]["--bt-widget-padding"], "32px")
		self.assertEqual(out["variables"]["--bt-dashboard-gap"], "4px")

		# Strings containing JSON also work; empty settings default cleanly.
		out2 = theme.compile_theme({"settings_json": '{"widget_radius": 24}'})
		self.assertEqual(out2["variables"]["--bt-widget-radius"], "24px")
		self.assertEqual(out2["variables"]["--bt-widget-padding"], "12px")

		for bad_settings, needle in [
			('{"widget_radius":', "JSON object"),
			("[]", "JSON object"),
			('["radius"]', "JSON object"),
			({"widget_radius": "12"}, "widget_radius"),
			({"widget_radius": True}, "widget_radius"),
			({"widget_radius": False}, "widget_radius"),
			({"widget_radius": 12.5}, "widget_radius"),
			({"widget_radius": 33}, "widget_radius"),
			({"widget_radius": -1}, "widget_radius"),
			({"widget_padding": 0}, "widget_padding"),
			({"widget_padding": 33}, "widget_padding"),
			({"dashboard_gap": 0}, "dashboard_gap"),
			({"dashboard_gap": 3}, "dashboard_gap"),
			({"dashboard_gap": 33}, "dashboard_gap"),
			({"unknown_key": 5}, "Supported settings"),
		]:
			with self.subTest(settings=bad_settings):
				self.assert_invalid({"settings_json": bad_settings}, needle)

	def test_css_accept_matrix_and_scoping(self):
		accepted = [
			(".widget, .desk-sidebar { border-radius: 16px; }", "body.bt-desk .widget"),
			(".widget, .desk-sidebar { border-radius: 16px; }", "body.bt-desk .body-sidebar"),
			(".widget-title { color: #FFF; font-weight: 600; }", "#fff"),
			(".navbar { background-color: var(--bt-primary); }", "background-color:var(--bt-primary);"),
			(".page-head { border-color: transparent; }", "border-color:transparent"),
			(
				".standard-sidebar-item { color: var(--bt-sidebar-tint); padding-block: 64px; }",
				"padding-block:64px",
			),
			("/* section comment */\n.widget { color: currentcolor; }", "currentcolor"),
		]
		for css, expected in accepted:
			with self.subTest(css=css):
				out = theme.compile_theme({"custom_css": css})
				self.assertIn(expected, out["custom_css"], out["custom_css"])
		mapped = theme.compile_theme({"custom_css": ".widget-title { font-weight: 600; }"})["custom_css"]
		self.assertIn(
			"body.bt-desk .widget .widget-head .widget-label .widget-title{font-weight:600;}", mapped
		)
		lowered = theme.compile_theme({"custom_css": ".widget { color: #ABC; }"})["custom_css"]
		self.assertIn("color:#abc;", lowered)

	def test_css_reject_matrix_messages_and_line_numbers(self):
		cases = [
			("@import 'https://evil.example/x.css';", "Only component style rules"),
			("@media (max-width: 600px) { .widget { color: #fff; } }", "Only component style rules"),
			("body { background-color: #ffffff; }", "Unsupported component selector"),
			("html .widget { color: #ffffff; }", "Unsupported component selector"),
			(".widget:hover { color: #ffffff; }", "Unsupported component selector"),
			(".widget { position: fixed; }", "Unsupported CSS property or value"),
			(".widget { padding-inline: 65px; }", "Unsupported CSS property or value"),
			(".widget { padding-inline: 4px !important; }", "Unsupported CSS property or value"),
			(".widget { color: url(https://evil.example/x.png); }", "Unsupported CSS property or value"),
			(".widget { color: u\\72l(https://evil.example/x.png); }", "Unsupported CSS property or value"),
			(".widget { background-image: url(/x.png); }", "Unsupported CSS property or value"),
			(".widget { color: expression(alert(1)); }", "Unsupported CSS property or value"),
		]
		for css, expected in cases:
			with self.subTest(css=css):
				msg = self.assert_invalid({"custom_css": css}, expected)
				self.assertIn("line ", msg)

		# Multi-line input reports the real source line of the offending rule/property.
		line_tagged = [
			(".widget {\n  color: #fff;\n  position: fixed;\n}", "line 3"),
			(".widget { color: #fff; }\n\nbody { color: #000; }", "line 3"),
		]
		for css, expected_line in line_tagged:
			with self.subTest(css=css):
				self.assert_invalid({"custom_css": css}, expected_line)

		self.assert_invalid({"custom_css": "a" * 8193}, "at most 8192")
		self.assert_invalid({"custom_css": 12345}, "at most 8192")
		# A long list of tiny rules whose scoped compile output exceeds 8192 chars is rejected.
		many = "\n".join(f".widget {{ border-color: #{i:06x}; }}" for i in range(260))
		self.assert_invalid({"custom_css": many}, "at most 8192")

	def test_css_pathological_nesting_comments_and_parse_errors(self):
		# Massive function-argument nesting (RecursionError surface) — must be
		# ValidationError with a line number, never RecursionError or AttributeError.
		deep = ".widget { color: " + "f(" * 1500 + "#fff" + ")" * 1500 + "; }"
		msg = self.assert_invalid({"custom_css": deep}, "too deeply nested")
		self.assertIn("line ", msg)

		for broken in (
			".widget { border-radius: 12px;",
			".widget { border-radius: 12px; }}",
			".widget { border-radius: 12px;",
			"} .widget { color: red; }",
			".widget { color: red; /* unclosed comment",
			"/* never closed",
		):
			with self.subTest(broken=broken):
				self.assert_invalid({"custom_css": broken}, "line")

		# Braces inside CSS comments must be ignored by tinycss2's tokenizer path.
		theme.compile_theme({"custom_css": "/* { } unbalanced in comment */ .widget { border-radius: 8px; }"})

		# Force RecursionError on BOTH parse_stylesheet and serialize to verify both guards.
		real_parse = theme.tinycss2.parse_stylesheet
		with patch.object(theme.tinycss2, "parse_stylesheet", side_effect=RecursionError("boom")):
			self.assert_invalid({"custom_css": ".widget { color: #fff; }"}, "too deeply nested")
		self.assertIs(theme.tinycss2.parse_stylesheet, real_parse)

		with patch.object(theme.tinycss2, "serialize", side_effect=RecursionError("deep")):
			self.assert_invalid({"custom_css": ".widget { color: #fff; }"}, "too deeply nested")

	def test_normalize_and_compile_do_not_mutate_input(self):
		original = {
			"primary_color": "#ABCDEF",
			"sidebar_style": "Glassmorphism",
			"sidebar_density": "Compact",
			"sidebar_tint": "#102030",
			"custom_css": "/* keep */ .widget { border-radius: 10px; }",
			"settings_json": '{"widget_radius": 20, "dashboard_gap": 12}',
		}
		snapshot = copy.deepcopy(original)
		theme.compile_theme(original)
		self.assertEqual(original, snapshot)
		normalized = theme.normalize_theme(original)
		normalized["settings_json"]["widget_radius"] = 999
		self.assertEqual(original, snapshot)

		# settings_json as a dict with nested dict rejected by settings validation cleanly.
		with self.assertRaises(ValidationError):
			theme.compile_theme({"settings_json": {"widget_radius": {"inner": 1}}})

		# json_object helper rejects non-dict JSON and non-JSON strings.
		self.assertEqual(theme.json_object('{"a": 1}', "msg"), {"a": 1})
		with self.assertRaises(ValidationError):
			theme.json_object(json.dumps([1, 2]), "msg")
		with self.assertRaises(ValidationError):
			theme.json_object("not json", "msg")


if __name__ == "__main__":
	unittest.main()
