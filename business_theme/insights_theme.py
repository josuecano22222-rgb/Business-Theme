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


def attach_insights_theme(request, response):
	"""Add a same-origin stylesheet only to the recognizable Insights SPA shell."""
	if not frappe.conf.get("business_theme_insights", True):
		return
	path = (frappe.conf.get("insights_path") or "insights").strip("/")
	if not path or request.method != "GET":
		return
	prefix = "/" + path
	if request.path != prefix and not request.path.startswith(prefix + "/"):
		return
	if (
		response.status_code != 200
		or response.mimetype != "text/html"
		or response.is_streamed
		or getattr(response, "direct_passthrough", False)
		or response.headers.get("Content-Encoding")
	):
		return

	data = response.get_data()
	# The Vite shell contains all three markers. This also avoids touching an
	# unrelated page if the route is occupied, or a future incompatible shell.
	if (
		b"/assets/insights/frontend/" not in data
		or b'id="app"' not in data
		or b'id="modals"' not in data
		or b'id="bt-insights-theme"' in data
		or not _HTML_TAG.search(data)
		or not _HEAD_END.search(data)
	):
		return
	data = _HTML_TAG.sub(b'<html data-bt-insights="1"', data, count=1)
	data = _HEAD_END.sub(_LINK + b"</head>", data, count=1)
	response.set_data(data)
	# A validator for the original bytes must not survive the transformation.
	response.headers.pop("ETag", None)
	response.headers.pop("Content-MD5", None)
