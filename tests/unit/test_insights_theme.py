"""Offline unit tests for business_theme/insights_theme.py (no bench needed)."""

import importlib.util
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import patch

HOOK_PATH = Path(__file__).resolve().parents[2] / "business_theme" / "insights_theme.py"

MARKERS = b'<script src="/assets/insights/frontend/assets/index.js"></script>'
SHELL = (
	b'<!DOCTYPE html><html lang="en" dir="ltr"><head><title>Insights</title></head>'
	b'<body><div id="app"></div><div id="modals"></div>' + MARKERS + b"</body></html>"
)


class FakeRequest:
	def __init__(self, path="/insights", method="GET"):
		self.path = path
		self.method = method


class FakeResponse:
	def __init__(self, data=SHELL, status=200, mimetype="text/html", headers=None, as_dict=False):
		self._data = data
		self.status_code = status
		self.mimetype = mimetype
		self.is_streamed = False
		self.direct_passthrough = False
		self.headers = dict(headers or {"Content-Type": "text/html"})

	def get_data(self):
		return self._data

	def set_data(self, value):
		self._data = value


class FakeLogger:
	def __init__(self):
		self.warnings = []

	def warning(self, msg, *args):
		self.warnings.append((msg, args))


def load_hook():
	logs = []
	frappe_stub = types.ModuleType("frappe")
	frappe_stub.conf = {}
	frappe_stub.logger = lambda *a, **k: logs.append(1) or FakeLogger()

	spec = importlib.util.spec_from_file_location("bt_insights_offline", HOOK_PATH)
	module = importlib.util.module_from_spec(spec)
	with patch.dict(sys.modules, {"frappe": frappe_stub}):
		spec.loader.exec_module(module)
	return module, frappe_stub, logs


hook, frappe_stub, logs = load_hook()


class TestInsightsThemeHook(unittest.TestCase):
	def setUp(self):
		frappe_stub.conf.clear()

	def test_hook_name_config_and_hrefs(self):
		self.assertEqual(hook.attach_insights_theme.__name__, "attach_insights_theme")
		self.assertTrue(hook._LINK.startswith(b'<link id="bt-insights-theme" rel="stylesheet" href="'))
		self.assertIn(b"/assets/business_theme/css/insights_theme.css?v=", hook._LINK)
		self.assertTrue(hook._CSS.is_file())

	def test_injects_before_head_end_with_length_validator_and_header_guards(self):
		original_csp = "default-src 'self'; script-src 'self'"
		resp = FakeResponse(
			headers={
				"Content-Encoding": "",
				"Content-Security-Policy": original_csp,
				"Set-Cookie": "sid=abc; HttpOnly; Path=/",
				"ETag": '"old-etag"',
				"Content-MD5": "old-md5==",
				"X-Custom": "keep",
			}
		)
		resp.headers["Content-Length"] = str(len(SHELL))
		hook.attach_insights_theme(FakeRequest(), resp)
		body = resp.get_data()
		self.assertIn(b'<html data-bt-insights="1" lang="en" dir="ltr">', body)
		self.assertIn(hook._LINK + b"</head>", body)
		self.assertEqual(body.count(b"bt-insights-theme"), 1)
		self.assertEqual(resp.headers["Content-Length"], str(len(body)))
		self.assertNotIn("ETag", resp.headers)
		self.assertNotIn("Content-MD5", resp.headers)
		self.assertEqual(resp.headers["Content-Security-Policy"], original_csp)
		self.assertEqual(resp.headers["Set-Cookie"], "sid=abc; HttpOnly; Path=/")
		self.assertEqual(resp.headers["X-Custom"], "keep")

	def test_plain_dict_headers_are_supported(self):
		resp = FakeResponse(as_dict=True)
		resp.headers.update({"ETag": '"x"', "Content-MD5": "abc", "Set-Cookie": "a=b"})
		hook.attach_insights_theme(FakeRequest(), resp)
		self.assertEqual(resp.headers["Content-Length"], str(len(resp.get_data())))
		self.assertNotIn("ETag", resp.headers)
		self.assertNotIn("Content-MD5", resp.headers)
		self.assertEqual(resp.headers["Set-Cookie"], "a=b")

	def test_uppercase_html_and_head_tags_preserve_casing_and_attributes(self):
		data = (
			b'<HTML LANG="en" DATA-X="1"><HEAD><META charset="utf-8"></HEAD>'
			b'<BODY><div id="app"></div><div id="modals"></div>'
			b'<script src="/assets/insights/frontend/main.js"></script></BODY></HTML>'
		)
		resp = FakeResponse(data=data)
		hook.attach_insights_theme(FakeRequest(), resp)
		body = resp.get_data()
		self.assertTrue(body.startswith(b'<HTML data-bt-insights="1" LANG="en" DATA-X="1">'), body[:100])
		self.assertIn(hook._LINK + b"</HEAD>", body)
		self.assertNotIn(b"</head>", body)
		self.assertEqual(resp.headers["Content-Length"], str(len(body)))

	def test_route_guards_default_prefix_and_insights_path(self):
		# Default path 'insights' exact and children, NOT '/insightsX'
		for good in ("/insights", "/insights/", "/insights/dashboard/1"):
			resp = FakeResponse()
			hook.attach_insights_theme(FakeRequest(path=good), resp)
			self.assertIn(b"bt-insights-theme", resp.get_data(), good)
		for bad in ("/insightsx", "/insightsx/page", "/", "/desk", "/insights-other"):
			resp = FakeResponse()
			hook.attach_insights_theme(FakeRequest(path=bad), resp)
			self.assertNotIn(b"bt-insights-theme", resp.get_data(), bad)

		# Custom insights_path with trailing slash in conf
		frappe_stub.conf["insights_path"] = "analytics/"
		for good in ("/analytics", "/analytics/"):
			resp = FakeResponse()
			hook.attach_insights_theme(FakeRequest(path=good), resp)
			self.assertIn(b"bt-insights-theme", resp.get_data(), good)
		resp = FakeResponse()
		hook.attach_insights_theme(FakeRequest(path="/insights"), resp)
		self.assertNotIn(b"bt-insights-theme", resp.get_data())

		# insights_path "/" must fall back safely to '/insights'
		frappe_stub.conf["insights_path"] = "/"
		resp = FakeResponse()
		hook.attach_insights_theme(FakeRequest(path="/"), resp)
		self.assertNotIn(b"bt-insights-theme", resp.get_data())
		resp = FakeResponse()
		hook.attach_insights_theme(FakeRequest(path="/insights"), resp)
		self.assertIn(b"bt-insights-theme", resp.get_data())

		# insights_path empty string -> default 'insights'
		frappe_stub.conf["insights_path"] = "   "
		resp = FakeResponse()
		hook.attach_insights_theme(FakeRequest(path="/insights"), resp)
		# Blank/whitespace-only path falls back to default "insights" cleanly.
		self.assertIn(b"bt-insights-theme", resp.get_data())

	def test_feature_flag_and_method_guards(self):
		for flag in (False, 0):
			frappe_stub.conf["business_theme_insights"] = flag
			resp = FakeResponse()
			hook.attach_insights_theme(FakeRequest(), resp)
			self.assertEqual(resp.get_data(), SHELL)
		# Default is True when key absent or value True
		frappe_stub.conf["business_theme_insights"] = True
		resp = FakeResponse()
		hook.attach_insights_theme(FakeRequest(), resp)
		self.assertIn(b"bt-insights-theme", resp.get_data())

		for method in ("POST", "HEAD", "PUT", "OPTIONS", None):
			resp = FakeResponse()
			hook.attach_insights_theme(FakeRequest(method=method), resp)
			self.assertEqual(resp.get_data(), SHELL)

	def test_response_state_guards(self):
		def check(resp):
			before = resp.get_data()
			hook.attach_insights_theme(FakeRequest(), resp)
			self.assertEqual(resp.get_data(), before)

		check(FakeResponse(status=201))
		check(FakeResponse(status=304))
		check(FakeResponse(status=500))
		check(FakeResponse(mimetype="application/json"))
		check(FakeResponse(mimetype="application/javascript"))

		streamed = FakeResponse()
		streamed.is_streamed = True
		check(streamed)

		passthrough = FakeResponse()
		passthrough.direct_passthrough = True
		check(passthrough)

		encoded = FakeResponse(headers={"Content-Encoding": "gzip"})
		check(encoded)
		encoded_dict = FakeResponse(headers={"content-encoding": "br"}, as_dict=True)
		check(encoded_dict)

	def test_markup_guards_idempotence_and_non_bytes_data(self):
		missing_frontend = SHELL.replace(b"/assets/insights/frontend/", b"/assets/other/")

		def check_data(data):
			resp = FakeResponse(data=data)
			hook.attach_insights_theme(FakeRequest(), resp)
			return resp.get_data()

		self.assertEqual(check_data(missing_frontend), missing_frontend)
		self.assertEqual(
			check_data(SHELL.replace(b'id="app"', b'id="application"')),
			SHELL.replace(b'id="app"', b'id="application"'),
		)
		self.assertEqual(check_data(SHELL.replace(b'id="modals"', b"")), SHELL.replace(b'id="modals"', b""))
		no_html = SHELL.replace(b"<html", b"<xhtml")
		self.assertEqual(check_data(no_html), no_html)
		no_head = SHELL.replace(b"</head>", b"")
		self.assertEqual(check_data(no_head), no_head)

		self.assertEqual(check_data("string not bytes"), "string not bytes")
		self.assertIsNone(check_data(None))

		# Double injection is prevented by the bt-insights-theme marker.
		resp = FakeResponse()
		hook.attach_insights_theme(FakeRequest(), resp)
		once = resp.get_data()
		hook.attach_insights_theme(FakeRequest(), resp)
		self.assertEqual(resp.get_data(), once)
		self.assertEqual(once.count(b'id="bt-insights-theme"'), 1)

	def test_none_arguments_and_throwing_response_never_propagate(self):
		hook.attach_insights_theme(None, None)
		hook.attach_insights_theme(FakeRequest(), None)
		hook.attach_insights_theme(None, FakeResponse())

		class Exploding(FakeResponse):
			def get_data(self):
				raise RuntimeError("stream broken")

		class ExplodingSet(FakeResponse):
			def set_data(self, value):
				raise ValueError("immutable body")

		hook.attach_insights_theme(FakeRequest(), Exploding())
		hook.attach_insights_theme(FakeRequest(), ExplodingSet())

		# Even if logging itself fails, nothing propagates to the caller.
		with patch.object(frappe_stub, "logger", side_effect=RuntimeError("logger down")):
			hook.attach_insights_theme(FakeRequest(), Exploding())
			hook.attach_insights_theme(FakeRequest(), ExplodingSet())

		# Also safe with werkzeug's real Response when direct_passthrough=True after iterating? skip — covered above.
		self.assertTrue(logs, "Expected best-effort logger to be attempted")


if __name__ == "__main__":
	unittest.main()
