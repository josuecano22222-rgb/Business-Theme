"""Attach the isolated visual layer to Insights' standalone HTML shell.

Insights serves a Vite-built document instead of Frappe's Desk template, so
app_include_css cannot reach it. Never alter API, asset, streamed or encoded
responses, or pages that merely happen to live under the configured route.
"""

import hashlib
import re
from pathlib import Path

import frappe

_CSS = Path(__file__).parent / "public" / "css" / "insights_theme.css"
_CSS_VERSION = hashlib.sha256(_CSS.read_bytes()).hexdigest()[:12]
_LINK = (
	f'<link id="bt-insights-theme" rel="stylesheet" '
	f'href="/assets/business_theme/css/insights_theme.css?v={_CSS_VERSION}">'
).encode()
_HTML_TAG = re.compile(rb"<html(?=[\s>])", re.IGNORECASE)
_HEAD_END = re.compile(rb"</head\s*>", re.IGNORECASE)


def attach_insights_theme(request=None, response=None):
	"""Add a same-origin stylesheet only to the recognizable Insights SPA shell.

	Must never raise: Frappe calls ``after_request`` hooks at the end of the
	request, and an Insights styling hiccup should never break a response.
	"""
	try:
		_attach(request, response)
	except Exception as error:
		try:
			frappe.logger("business_theme").warning(
				"Insights theme stylesheet not attached after an error: %s", type(error).__name__
			)
		except Exception:
			pass


def _attach(request, response):
	if request is None or response is None:
		return
	conf = getattr(frappe, "conf", None) or {}
	if not conf.get("business_theme_insights", True):
		return
	raw_path = conf.get("insights_path") or "insights"
	if not isinstance(raw_path, str):
		return
	path = raw_path.strip().strip("/") or "insights"
	method = getattr(request, "method", None)
	if not path or method != "GET":
		return
	prefix = "/" + path
	req_path = getattr(request, "path", None)
	if req_path != prefix and not (isinstance(req_path, str) and req_path.startswith(prefix + "/")):
		return

	headers = getattr(response, "headers", None)
	if headers is None:
		return
	encoding = headers.get("Content-Encoding") or headers.get("content-encoding")
	if (
		getattr(response, "status_code", None) != 200
		or getattr(response, "mimetype", None) != "text/html"
		or getattr(response, "is_streamed", False)
		or getattr(response, "direct_passthrough", False)
		or encoding
	):
		return

	data = response.get_data()
	if not isinstance(data, bytes):
		return
	# The Vite shell contains all three markers. This also avoids touching an
	# unrelated page if the route is occupied, or a future incompatible shell.
	if (
		b"/assets/insights/frontend/" not in data
		or b'id="app"' not in data
		or b'id="modals"' not in data
		or b"bt-insights-theme" in data
		or not _HTML_TAG.search(data)
		or not _HEAD_END.search(data)
	):
		return

	# Preserve original <html prefix casing + attributes and exact </head...> text.
	data = _HTML_TAG.sub(lambda m: m.group(0) + b' data-bt-insights="1"', data, count=1)
	out = _HEAD_END.sub(lambda match: _LINK + match.group(0), data, count=1)
	response.set_data(out)
	headers["Content-Length"] = str(len(out))
	# A validator for the original bytes must not survive the transformation;
	# CSP and Set-Cookie (and every unrelated header) are left untouched.
	for name in ("ETag", "Content-MD5"):
		if name in headers:
			del headers[name]
