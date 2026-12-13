"""Standalone tests for the narrowly scoped Insights HTML integration."""

import importlib.util
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import patch

MODULE = Path(__file__).resolve().parents[2] / "business_theme" / "insights_theme.py"
SHELL = (
	b'<!doctype html><html lang="en"><head><title>Insights</title>'
	b'<script src="/assets/insights/frontend/assets/index.js"></script></head>'
	b'<body><div id="app"></div><div id="modals"></div><div id="popovers"></div></body></html>'
)


class Response:
	def __init__(self, data=SHELL, *, status=200, mimetype="text/html", streamed=False, headers=None):
		self.data = data
		self.status_code = status
		self.mimetype = mimetype
		self.is_streamed = streamed
		self.headers = headers or {}

	def get_data(self):
		return self.data

	def set_data(self, data):
		self.data = data


class InsightsThemeTest(unittest.TestCase):
	def setUp(self):
		self.frappe = types.ModuleType("frappe")
		self.frappe.conf = {}
		spec = importlib.util.spec_from_file_location("bt_insights_theme_test", MODULE)
		self.module = importlib.util.module_from_spec(spec)
		with patch.dict(sys.modules, {"frappe": self.frappe}):
			spec.loader.exec_module(self.module)

	def apply(self, path="/insights", method="GET", response=None):
		response = response or Response()
		self.module.attach_insights_theme(types.SimpleNamespace(path=path, method=method), response)
		return response

	def test_shell_is_modified_once_and_validators_are_removed(self):
		response = Response(headers={"ETag": '"old"', "Content-MD5": "old"})
		self.apply("/insights/workbook/example", response=response)
		self.assertIn(b'<html data-bt-insights="1" lang="en">', response.data)
		self.assertIn(b"/assets/business_theme/css/insights_theme.css?v=", response.data)
		self.assertLess(response.data.index(b'id="bt-insights-theme"'), response.data.index(b"</head>"))
		self.assertNotIn("ETag", response.headers)
		self.assertNotIn("Content-MD5", response.headers)
		once = response.data
		self.apply(response=response)
		self.assertEqual(response.data, once)

	def test_custom_path_and_route_boundary(self):
		self.frappe.conf["insights_path"] = "analytics"
		self.assertNotEqual(self.apply("/analytics/dashboard").data, SHELL)
		self.assertEqual(self.apply("/insights").data, SHELL)
		self.assertEqual(self.apply("/analytics-extra").data, SHELL)

	def test_site_can_disable_the_integration(self):
		self.frappe.conf["business_theme_insights"] = False
		self.assertEqual(self.apply().data, SHELL)

	def test_only_recognized_successful_unencoded_get_html_is_changed(self):
		for path, method, response in [
			("/other", "GET", Response()),
			("/insights", "POST", Response()),
			("/insights", "HEAD", Response()),
			("/insights", "GET", Response(status=304)),
			("/insights", "GET", Response(mimetype="application/json")),
			("/insights", "GET", Response(streamed=True)),
			("/insights", "GET", Response(headers={"Content-Encoding": "gzip"})),
			("/insights", "GET", Response(data=b"<html><head></head><body>Other website</body></html>")),
			("/insights", "GET", Response(data=SHELL.replace(b'id="modals"', b'id="other"'))),
		]:
			original = response.data
			self.apply(path, method, response)
			self.assertEqual(response.data, original, (path, method, response.status_code))


if __name__ == "__main__":
	unittest.main()
