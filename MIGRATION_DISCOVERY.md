# Business Theme — Frappe v16 Migration Discovery

**Date:** 2026-12-03
**App:** `business_theme` (repository `josuecano22222-rgb/Business-Theme`)
**Source framework:** Frappe v15.126.1 (`version-15`)
**Target framework:** Frappe v16.62.2 (`v16.62.2` tag, commit `5cd95b920cbf849abe4064a8f83b882d2f9f4ff2`, released 2026-12-03; compatibility baseline also verified against the `version-16` branch head)
**Migration type:** Existing application migration, not a greenfield rewrite
**Author:** Migration engineering (automated discovery)

> **Historical snapshot — pre-migration v15 inventory (`edf6182`, dated 2026-12-03).**
> This document inventories Business Theme **before** its v16 migration (baseline `1.0.0` on v15.126.1). That is why its tables, tree and diagrams list `business_theme/list_settings.py`, `test_list_settings.py`, `after_install`/`after_migrate` hooks, `total_fields` widening, `setup_columns`/`toggle_tags`/`refresh_columns` patches, `.bt-scrollable-list`, `#toolbar-user` language switch and `frappe.cache().delete_key([CACHE_KEY, "bootinfo"])` — those items describe the **v15 baseline that was being migrated**, not the current code.
> Current post-`2.0.1` unreleased state (hardened 2026-12-21) is summarised in **§12** below and in [README — Current unreleased hardening](README.md#current-unreleased-hardening-2026-12-21-after-201). All version pins in §§3–5 (`>=15.126.1,<16.0.0`, Python `>=3.10`, ruff `py310`, Node 18 / MariaDB 10.6 in CI, esbuild `^0.14.29`) are historical v15-baseline values; current pins are `frappe = ">=16.62.2,<17.0.0"`, `requires-python = ">=3.14,<3.15"`, ruff `py314`, CI Python `3.14` / Node `24` / MariaDB `11.8` / Frappe `v16.62.2`.

---

## 1. Executive summary

`business_theme` is a single-purpose **Desk theme app** for Frappe. It has:

- One custom DocType (`Workspace Theme`) that compiles a small, validated CSS/variable
  payload served to Desk at boot time.
- A `Property Setter` extension hook that widened the (now removed in v16) `total_fields`
  select of the native `List View Settings` DocType — whose stock v15.126.1 options were the
  seven newline-separated values `4` through `10` (`4`–`10`, field `options` string
  `"\n4\n5\n6\n7\n8\n9\n10"`, checked in `frappe` `v15.126.1` `list_view_settings.json` via
  GitHub API) — to include integer options **4 through 40** (`MAX_FIELDS = 40`, `range(4, 41)`).
- A JavaScript/CSS bundle that brands Desk, adds a quick Arabic⇄English language switch
  to the user menu, and enhances List View columns (horizontal scroll + custom resize
  handles with per-user `localStorage` persistence).
- One shared CSS/JS compiler module (`business_theme/theme.py`) with a small,
  allowlisted CSS sanitizer.
- No custom reports, print formats, pages, workspaces, patches, scheduled jobs,
  doc_events, overrides, or third-party app integrations.
- No ERPNext code dependency.

The app is **architecturally simple** and has **no database-migration burden beyond its
single DocType**. The real v16 risk is in **client-side Desk integration points**, most
of which were reworked upstream in v16 (navigation, sidebar, user menu, list view).

Discovery result: **the app can be made compatible with v16.62.2 with contained changes;
no feature needs to be removed.** Two app conveniences are superseded by native v16
functionality and are refactored onto supported APIs (see `V16_COMPATIBILITY_REPORT.md`):

1. `List View Settings.total_fields` **no longer exists** in v16 (native JS column cap is
   `max_number_of_fields = 50`) — in the `v2.0.0`/`v2.0.1` tags the Property Setter hook was a
   guarded no-op on v16, and post-tag-`v2.0.1` the hook module itself was deleted.
2. List column resizing is **built into v16** (`.list-col-resize-handle`,
   `column_max_widths`, native `save_column_width` persistence) — the parallel custom
   resize handle implementation was refactored onto native handles. *(Update note 2026-12-21:
   in that `v2.0.0` plan `list_settings.py` became a guarded no-op on v16; in the current
   post-tag-`v2.0.1` tree `list_settings.py` is **deleted** and LJS v4 wraps **only**
   `render_header` with keyboard support on native handles.)*

---

## 2. Method and evidence base

All statements below are derived from direct inspection of this repository and from the
official Frappe sources listed in §10. **No runtime v16 server was available in this
workspace** (no `bench`, no installed `frappe`, no database/Redis). Statements marked
"source-verified" were checked against Frappe v16.62.2 source code on GitHub; statements
marked "repo-verified" were checked against this repository; anything that still needs a
live v16 site is listed in §8 (Missing information) and in `V16_KNOWN_ISSUES.md`.

---

## 3. Application architecture

### 3.1 Repository layout

```
Business-Theme/
├── pyproject.toml                  # packaging, frappe pin (>=15.126.1,<16.0.0), ruff config
├── README.md, docs/workspace-theme.md, license.txt
├── business_theme/
│   ├── __init__.py                 # __version__ = "1.0.0"
│   ├── hooks.py                    # app_include_css/js, after_migrate/after_install, extend_bootinfo
│   ├── modules.txt                 # "Business Theme"
│   ├── patches.txt                 # empty [pre_model_sync] / [post_model_sync]
│   ├── patches/__init__.py
│   ├── theme.py                    # CSS sanitizer + theme compiler (tinycss2)
│   ├── list_settings.py            # extends List View Settings total_fields options via Property Setter
│   ├── business_theme/doctype/workspace_theme/
│   │   ├── workspace_theme.json    # DocType "Workspace Theme" (autoname field:theme_name)
│   │   ├── workspace_theme.py      # validate/on_update/on_trash, whitelisted APIs, bootinfo, cache
│   │   ├── workspace_theme.js      # form script (Desk UI: preview toolbar etc.)
│   │   ├── workspace_theme.py tests: test_workspace_theme.py, test_list_settings.py
│   ├── public/
│   │   ├── css/business_theme.bundle.css    # Desk theme CSS (Cairo @font-face, bt-desk variables, sidebar, list)
│   │   ├── js/business_theme.bundle.js      # Desk boot: apply theme, locale, language switch, preview
│   │   ├── js/business_theme_list.bundle.js # ListView adapter (v15 DOM/classes)
│   │   ├── fonts/Cairo-OFL.txt, cairo-arabic-wght-normal.woff2
├── tests/desk/                     # Node tests (linkedom + node:test) for the JS bundles
│   ├── desk.test.cjs, list-settings.test.cjs, browser-layout.test.cjs, package.json
├── .github/workflows/ci.yml        # bench init v15.126.1; Python 3.10; Node 18; MariaDB 10.6
│   └── linter.yml                  # Python 3.10; pre-commit; semgrep; pip-audit
└── business_theme/translations/ar.csv  # Arabic translations
```

### 3.2 Runtime architecture and data flow

```
System Manager
   │  edits
   ▼
Workspace Theme (DocType) ──validate──► business_theme/theme.py
   │  save/insert/delete                 (normalize_theme, _clean_css sanitizer, compile_theme)
   ▼
validate() also demotes previous default (default_slot unique "active")
on_update/on_trash ──after_commit──► invalidate_theme()
   • frappe.cache().delete_key([CACHE_KEY, "bootinfo"])
   • frappe.publish_realtime("business_theme_changed")
   ▼
Desk boot ──hooks.extend_bootinfo──► frappe.boot.business_theme = { active, sidebars }
   ▼
public/js/business_theme.bundle.js (IIFE)
   • sync_locale()   → <html lang/dir>, body.bt-rtl/ltr, body.bt-desk
   • apply(active)   → body classes, CSS variables, inline <style id="bt-component-styles">
   • language switch → prepends button to #toolbar-user (v15), persists User.language via xcall
   • realtime "business_theme_changed" → refresh_active() re-fetches get_active_theme()
   ▼
public/js/business_theme_list.bundle.js (IIFE, also imported by the main bundle)
   • patches frappe.views.ListView.prototype.{setup_columns, render_header, toggle_tags, refresh_columns}
   • per-user horizontal-scroll columns, custom .bt-column-resize handles, localStorage widths
```

### 3.3 Module dependency graph

```
frappe (framework)
  ▲
  │ imports
business_theme (app)
  ├── theme.py            → frappe, tinycss2
  ├── list_settings.py    → frappe
  ├── workspace_theme.py  → frappe, business_theme.theme
  └── hooks.py            → wiring only (no imports)
```

No other apps are imported or required. `required_apps` is unset.

---

## 4. Inventory (items identified by Phase 1 scan)

### 4.1 Application architecture & modules

- Single Python module `business_theme`, one Frappe module definition (`modules.txt`:
  `Business Theme`), one DocType.

### 4.2 Custom DocTypes

| DocType | Module | Naming | Notes |
|---|---|---|---|
| `Workspace Theme` | Business Theme | `field:theme_name` (naming_rule By fieldname) | Single table, no child tables, no workflow, `track_changes=1`, `sort_field="modified"`, permissions: System Manager (read/create/write/delete/report). Unique hidden `default_slot` enforces one active default at the DB level. |

### 4.3 Custom controllers / document lifecycle

`WorkspaceTheme(Document)` in `workspace_theme.py`:

- `validate()` — coerces the single default via `default_slot`, demotes other defaults
  with `frappe.db.set_value` (bulk), normalizes via `normalize_theme()`.
- `on_update()` / `on_trash()` — register `invalidate_theme()` with `frappe.db.after_commit`.

No submittable DocTypes, no `on_submit/on_cancel`, no `autoname()` override (autoname is
declarative via `field:theme_name`).

### 4.4 Whitelisted methods / REST endpoints

| Method | Methods | Purpose | Permission model |
|---|---|---|---|
| `get_active_theme()` | GET, POST | Return compiled presentation for the site default | Explicit `is_system_user()` gate (Desk-only); not a DocType read |
| `compile_theme_preview(theme)` | POST | Compile an unsaved draft; no writes | `frappe.has_permission("Workspace Theme", "write", throw=True)` |

Both are module-level `@frappe.whitelist()` functions under
`business_theme.business_theme.doctype.workspace_theme.workspace_theme`.
Seed `frappe.client.set_value` (Desk language switch) is called client-side to set
`User.language` — permission checked server-side by `frappe.client.set_value` itself.

### 4.5 Client-side scripts / controllers

- `workspace_theme.js` — Desk form script (preview button, uses `frappe.xcall`).
- `business_theme.bundle.js` — Desk boot IIFE (locale, theme apply, user-menu language
  switch, realtime refresh, preview bar).
- `business_theme_list.bundle.js` — ListView adapter (see §3.2).

### 4.6 Hooks and framework customizations

| Hook | Value |
|---|---|
| `app_include_css` | `business_theme.bundle.css` |
| `app_include_js` | `business_theme.bundle.js` |
| `after_migrate` | `business_theme.list_settings.extend_list_field_options` |
| `after_install` | `business_theme.list_settings.extend_list_field_options` |
| `extend_bootinfo` | `business_theme.business_theme.doctype.workspace_theme.workspace_theme.extend_bootinfo` |

No `doc_events`, `override_*`, `permission_query_conditions`, `has_permission`, fixtures,
`doctype_js`, `website_route_rules`, `scheduler_events`, `auth_hooks` — nothing else.

### 4.7 Scheduled jobs / background tasks

None.

### 4.8 Reports / dashboards / print formats / pages / fixtures

None.

### 4.9 Custom fields / property setters / fixtures

- *(v15 baseline `edf6182`, verbatim inventory — verified from `list_settings.py` at `edf6182` via GitHub API)* Created/updated one **Property Setter** (`doctype`/`doc_type = 'List View Settings'`, `field_name = 'total_fields'`, `property = 'options'`, `property_type = 'Small Text'`) widening the `total_fields` select options from stock `\n4\n5...\n10` to include **4–40** (`range(4, 41)`, preserving existing options; idempotent via early `return` when `value == field.options`, calling `frappe.clear_cache(doctype='List View Settings')` on write; skipped when field is missing). Never touched `in_list_view` or `tabList View Settings` data rows. *(Current post-`v2.0.1` tree creates **zero** Property Setters — `list_settings.py` is deleted.)*
- `Workspace Theme.default_slot` is a hidden unique Data field (drafts hold NULL, the
  default holds `"active"`); uniqueness is enforced by a DB unique key, not a fixture.

### 4.10 Third-party integrations

None. No network calls except Desk→backend `xcall`s to the two whitelisted methods and
`frappe.client.set_value`.

### 4.11 Dependencies

- Python: `tinycss2>=1.4,<2` (CSS parser/serializer), `frappe` (pinned in
  `[tool.bench.frappe-dependencies]` to `>=15.126.1,<16.0.0`).
- `requires-python = ">=3.10"`; ruff `target-version = "py310"`.
- Node (tests): `esbuild ^0.14.29`, `linkedom 0.18.12`, `playwright-core ^1.57.0`;
  tests run on the system Node (workspace: v22.22.3, npm 10.9.8).
- No build-time JS dependency for the shipped bundles (plain ES5-ish IIFE + one
  `import` statement processed by Frappe's esbuild).

### 4.12 Packaging / deployment

- flit_core build backend; `dynamic = ["version"]` from `business_theme/__init__.py`
  (`__version__ = "1.0.0"`).
- Frappe Cloud apt dependency section (empty). No other deployment metadata.
- CI: bench init (`--frappe-branch v15.126.1`), MariaDB 10.6, Node 18, Python 3.10,
  Redis alpine images; linter workflow with pre-commit, semgrep, pip-audit.

### 4.13 Test infrastructure

- Python (Frappe integration tests, require a live site): `test_workspace_theme.py`
  (7 test methods), `test_list_settings.py` (3 test methods). Base class:
  `frappe.tests.utils.FrappeTestCase`.
- Node (no Frappe required): `tests/desk/*.test.cjs` — `node --test`, mock `ListView`
  via linkedom/vm; a Chromium layout test runs only when `CHROMIUM_PATH` is set.

### 4.14 Environment variables / site configuration

- No app-specific keys. `tests/desk/browser-layout.test.cjs` honors `CHROMIUM_PATH`.
- CI sets `CI: 'Yes'`, `TYPE: server`, `/home/runner/frappe-bench`.

---

## 5. Installed application versions (source of truth = this repo)

| Component | Version / state |
|---|---|
| App `business_theme` | `__version__ = 1.0.0` (branch `arena/cfa78a3e-business-theme`, base `edf6182`) |
| Frappe pin (declares) | `>=15.126.1,<16.0.0` (to be bumped to v16) |
| Python requirement | `>=3.10` (to be bumped; v16 requires `>=3.14,<3.15`) |
| CI Frappe branch | `v15.126.1` (to be bumped to `v16.62.2`) |
| ERPNext | **not used** |
| tinycss2 | `>=1.4,<2` |

Workspace toolchain observed locally: Python 3.11.2, Node v22.22.3, npm 10.9.8,
no `bench` installed, no `~/frappe-bench`. See §8.

---

## 6. Critical business functionality (must be preserved)

1. **Site-wide Desk theme** compiled from a validated, allowlisted theme definition
   (primary color + WCAG-contrast on-primary, sidebar style/density/tint, widget radius/
   padding, dashboard gap, sanitized custom CSS).
2. **One active default theme at a time**, enforced at both the application layer
   (`validate()` demotion) and the database layer (unique `default_slot`).
3. **Instant propagation** of theme changes to connected Desk sessions (Redis cache
   invalidation after commit + realtime event + warm-boot revalidation).
4. **Safe preview** of unsaved themes (no writes, no shared cache, permission-gated to
   write users; session-local preview bar with explicit end).
5. **Desk theming scope only** — never website/login/print/portal.
6. **Arabic (RTL) first-class support** — locale detection, `lang`/`dir`, Cairo font
   subset, Arabic translations for all user-visible strings.
7. **List View with many columns** — on v16 via Frappe's native 50-column cap (`max_number_of_fields` in `list_view.js`/`list_settings.js`; Tag column spliced after slicing) and native list scrolling/resizing (`List View Settings` fields / List Filter layouts). Business Theme adds only keyboard accessibility on native handles; post-`2.0.1` it no longer wraps list scrolling or forces custom min-widths.
8. **System Manager control** — only System Managers can create/edit themes or preview
   them; plain Desk users (e.g. Workspace Manager) get presentation only, never the
   DocType.
9. **Explicit, reversible CSS contract** — no raw CSS pass-through; the sanitizer is the
   security boundary for user-supplied CSS.

---

## 7. Potential compatibility risks (initial, pre-analysis)

> Full evidence and classification lives in `V16_COMPATIBILITY_REPORT.md`.

| # | Area | Initial risk |
|---|---|---|
| R1 | `pyproject.toml` frappe pin `<16`, Python `>=3.10` vs v16's `>=3.14,<3.15` | Install/boot blocker if un-changed |
| R2 | `.desk-sidebar` selectors (Python `_TARGETS`, CSS bundle) — class removed in v16 (now `.body-sidebar`) | Sidebar theme silently no-ops |
| R3 | `#toolbar-user` prepend for language switch — element removed in v16 (user menu moved into sidebar/dock user button via `frappe.ui.Dropdown` + `user_menu_options()`) | Language switch disappears silently |
| R4 | `total_fields` field removed from `List View Settings` DocType in v16; native JS cap is 50 | `extend_list_field_options` is obsolete; existing tests would fail; app's +1 Tag-column bump dead code |
| R5 | `proto.toggle_tags` no longer exists in v16 ListView | Dead monkey-patch (guarded, but misleading) |
| R6 | Custom `.bt-column-resize` handles duplicate native v16 `.list-col-resize-handle` resize (50–400px, persisted into `List View Settings.fields[].width`) | Two competing resize systems UX conflict |
| R7 | `FrappeTestCase` deprecated → `IntegrationTestCase` (`frappe.tests`) | Test collection breakage on v16 |
| R8 | `frappe.cache()` deprecated in v16 (`frappe.cache` property instead) | Deprecation warning now; removal in v17 |
| R9 | `bootinfo` cache-path comment references v15; mechanism still present in v16 `sessions.py` | Low risk; comment stale |
| R10 | CI bench install uses `v15.126.1`, Python 3.10, Node 18, MariaDB 10.6 | CI cannot build v16 baseline |
| R11 | `extend_bootinfo` / `app_include_*` / `after_migrate` hook mechanics changed? | Source-verified present in v16 — low risk |
| R12 | DocType JSON `sort_field: "modified"` vs v16's new `creation` default | Informational only; explicit `modified` still valid |
| R13 | Arabic RTL assumptions against v16 sidebar/dock markup | Needs runtime verification on live site |

---

## 8. Missing information / cannot be established statically

1. **No live v16 site in this workspace.** `bench`, Frappe v16, MariaDB/PostgreSQL,
   Redis, and Node 24 are not installed; `python3` here is 3.11.2 (v16 needs 3.14).
   All "runs on v16" claims must therefore be validated in CI and on a staging bench.
2. Actual rendered v16 Desk DOM in the production asset build (hashed asset bundle
   contents) — inferred from source, not from a browser session.
3. Whether the consuming site customizes the sidebar via other apps (none declared
   here).
4. Real user `bootinfo` payload size impact (presentation is tiny; no concern expected).
5. Exact Chromium layout test behavior under v16 markup (test is skipped without
   `CHROMIUM_PATH`; the fixture models v15 markup and must be refreshed).

---

## 9. Migration prerequisites

- [ ] Target bench on **Frappe v16.62.2** (tag) with **Python 3.14** and **Node 24**,
      MariaDB ≥ 11 (11.8 matches Frappe's own CI) or PostgreSQL 18.
- [ ] Full site backup (files + `bench --site <site> backup --with-files`), verified
      restore into staging. **No production migration without this + explicit
      authorization.**
- [ ] Staging clone of production app list; install `business_theme` from this branch.
- [ ] `bench build` on staging; smoke-test Desk in a real browser incl. Arabic locale.
- [ ] `bench --site <site> run-tests --app business_theme` green on staging before
      production rollout; rollback plan from `V16_ROLLBACK_GUIDE.md` rehearsed.

---

## 10. References (official sources consulted 2026-12-03)

- Frappe v16 migration wiki — https://github.com/frappe/frappe/wiki/Migrating-to-version-16
- Frappe v16.62.2 tag/commit and release notes — `v16.62.2`,
  `5cd95b920cbf849abe4064a8f83b882d2f9f4ff2`, published 2026-12-03
- `frappe/pyproject.toml` @ version-16 (`requires-python >=3.14,<3.15`)
- `frappe/sessions.py` @ v16.62.2 — `extend_bootinfo` hook and `"bootinfo"` cache still
  in use (source-verified)
- `frappe/permissions.py` @ v16.62.2 — `has_permission(print_logs=...)`, no
  `raise_exception` (source-verified); `is_system_user` present (`permissions.py:919–920`, checks cached `User.user_type == "System User"`)
- `frappe/__init__.py` @ v16.62.2 — `whitelist(methods=...)`, `make_property_setter`,
  `clear_cache` (via `frappe.cache_manager`), `publish_realtime` (via `frappe.realtime`),
  `frappe.has_permission` with `throw=` (source-verified)
- `frappe/utils/redis_wrapper.py` @ v16.62.2 — `frappe.cache()` callable deprecated
  ("use `frappe.cache` instead"), still functional (source-verified)
- `frappe/utils/__init__.py` @ v16.62.2 — `CallbackManager.add()` (`after_commit`)
  present (source-verified)
- `frappe/database/database.py` @ v16.62.2 — `get_value(... order_by=None)` honored
  (no `ORDER BY` when falsy), default ordering falls back to `creation` (source-verified)
- `frappe/desk/doctype/list_view_settings/list_view_settings.json` @ v16.62.2 —
  `total_fields` **removed**; `frappe/public/js/frappe/list/list_view.js` and
  `list_settings.js` @ v16.62.2 — `max_number_of_fields = 50`, Tag column spliced after
  slicing (`list_view.js:43,695–750`; `list_settings.js:15`; `layout_field_selector.js:10`), native
  column-resize (`.list-col-resize-handle`) with 50–400px clamp (`list_view.js:1095,1109–1110`)
  and `save_column_width` persistence (`list_view.js:1120–1172`): on default layout via
  `save_listview_settings` (`frappe/desk/doctype/list_view_settings/list_view_settings.py:33–52` —
  `List View Settings` is **not** a Single; rows live in `tabList View Settings` with `name = <DocType>`
  and `fields` is one `Code` column holding a JSON array of `{fieldname, label, width?}` entries —
  `fields[].width` is shorthand for `.width` inside parsed `fields` JSON, not a SQL column — and
  `set_listview_fields` writes `in_list_view` Property Setters on the listed DocType, not on
  `List View Settings` itself; `System Manager` only per `list_view_settings.json`); on non-default
  `List Filter` layouts via `update_list_filter` (`list_filter.py:254`) updating that layout's `columns`
  JSON (source-verified 2026-12-21)
- `frappe/public/js/frappe/ui/sidebar/*` @ v16.62.2 — `.body-sidebar` markup,
  `sidebar-user-button`, `user_menu_options()`, `frappe.ui.Dropdown` + `MenuTree`
  (source-verified); `.desk-sidebar` class no longer rendered (grep: 0 hits)
- `frappe/tests/__init__.py` @ version-16 — `IntegrationTestCase`, `UnitTestCase`
  (source-verified)
- Frappe CI `_base-server-tests.yml` @ version-16 — Python 3.14 / Node 24 / MariaDB 11.8 /
  Postgres 18 (source-verified)
- Frappe support versions — https://frappe.io/support-versions

---

## 11. Proposed migration strategy (summary)

1. Re-pin runtime/dependencies to v16 (Python 3.14, Frappe `>=16.62.2,<17`, Node 24 CI,
   MariaDB 11.8) — no code change beyond metadata.
2. Repoint client integration seams to v16 equivalents, preserving behavior:
   - `.desk-sidebar` → `.body-sidebar` (theme CSS + sanitizer target map),
   - language switch from `#toolbar-user` prepend → `user_menu_options()` injection via
     the public-ish sidebar prototype, with retry+guards,
   - List View adapter: drop obsolete `total_fields` bump and `toggle_tags` patch;
     enhance **native** resize handles with keyboard/a11y support (2026-12-03 plan kept the
     `bt-scrollable-list` container; post-`2.0.1` hardening removed `bt-scrollable-list` and all
     custom min-width math so only native Frappe list scrolling is used).
3. ~~Make the `total_fields` Property Setter extension a guarded no-op on v16~~ *(2026-12-03 step — superseded in the post-`2.0.1` hardening: `business_theme/list_settings.py`, `test_list_settings.py` and the `after_install`/`after_migrate` hooks were **deleted completely**; Frappe's own `installer.py` / `after_install` / `after_migrate` mechanisms remain in v16 unchanged).*
4. Replace deprecated APIs: `FrappeTestCase` → `IntegrationTestCase`;
   `frappe.cache()` → `frappe.cache`.
5. Migrate Node test fixtures to the v16 contract; keep Chromium test skipped unless
   `CHROMIUM_PATH` is provided.
6. Update CI, docs, README, translations; produce the remaining 7 deliverable documents.
7. Validate in two stages: (a) static + unit (this workspace), (b) staging bench
   (`bench build`, `run-tests`, manual Desk smoke incl. Arabic RTL) — production only
   after sign-off and a rehearsed rollback.

See `V16_MIGRATION_PLAN.md` for the executable plan and `V16_COMPATIBILITY_REPORT.md`
for the classified gap list.

---

## 12. Current architecture summary (post-`2.0.1` unreleased hardening, 2026-12-21)

What this repository's `business_theme` Python package actually contains today (replacing the 2026-12-03 baseline tree in §3 for current readers):

- **Python modules in `business_theme/`:**
  - `theme.py` — `compile_theme`, `normalize_theme`, `json_object`, `SIDEBARS` (Minimal: Comfortable/Compact, untinted; Glassmorphism: Comfortable/Compact, tinted; Floating: Comfortable/Spacious, tinted; Expanded: Comfortable/Spacious, untinted; Compact/Comfortable/Spacious row heights 28/34/42px), `DEFAULT_PRIMARY` (`#176b68`) and WCAG on-primary contrast; `settings_json` keys `widget_radius` (int 0–32), `widget_padding` (int 4–32), `dashboard_gap` (int 4–32) checked with `type(val) is int`; `custom_css` allowlist of six selectors (emitted under `body.bt-desk`; `.desk-sidebar` keyword → `.body-sidebar`, `.standard-sidebar-item` under `.body-sidebar`, `.widget-title` → `.widget .widget-head .widget-label .widget-title`) and color/size/font-weight value allowlists; max 8192 chars on input and compiled CSS; pre-parse balance scan rejecting unclosed `{`/`/*`/strings (even though tinycss2 tolerates them) and `RecursionError` caught into `frappe.ValidationError` with line numbers; never mutates caller's dict.
  - `workspace_theme.py` (`business_theme/business_theme/doctype/workspace_theme/`) — `WorkspaceTheme` controller with `default_slot = "active"` / `NULL` unique slot; demotion via `db.set_value` only on promotion; `invalidate_theme()` on `frappe.db.after_commit` **only for default-affecting changes** (promotion, presentation-field change on current default, unset default, trash of default); invalidation does only `frappe.cache.delete_value(CACHE_KEY)` (`business_theme:active:v1`, storing `(revision, payload)` with revision `(name, str(modified))`) and `frappe.publish_realtime("business_theme_changed")` — **never deletes the Redis `"bootinfo"` hash** (which per `frappe/sessions.py:171–179` is a Redis hash of per-user Desk boot dicts, not login sessions; sessions are stored in Redis hash `"session"` backed by `tabSessions` in MariaDB). `extend_bootinfo` sets `bootinfo["business_theme"]` only for `is_system_user()` (cached `User.user_type == "System User"`) and serves built-in defaults via `compile_theme({})` if `_active_theme()` raises (logging failure guarded). Frappe's `sessions.py:206–207` runs `extend_bootinfo` hooks on **every** boot request, including warm `bootinfo` cache hits — this is why invalidating `bootinfo` is unnecessary.
  - `user_settings.py` — `@frappe.whitelist(methods=["POST"])` `set_user_language(language)` (method path `business_theme.user_settings.set_user_language`): rejects Guest with `PermissionError`, invalid/disabled/blank language with `ValidationError` (`Language` record with `enabled=1` must exist); updates only `User.language` for `frappe.session.user` via `frappe.db.set_value`, then `frappe.clear_cache(user=frappe.session.user)` — which runs `frappe.cache.hdel_names(user_cache_keys, user)` (`cache_manager.py:99–100`, `user_cache_keys` includes `"bootinfo"` and `"lang"`), removing **only that user's hash fields** (`hdel` per user key) and never the whole `"bootinfo"` hash or login sessions.
  - `insights_theme.py` — `after_request` hook (registered in `hooks.py`) `attach_insights_theme(request=None, response=None)` (never raises; `try/except Exception` around the whole body with guarded logging; optional config `business_theme_insights` default `True`, `insights_path` default `"insights"` — non-string values return without touching the response; string values stripped of surrounding whitespace and `/` (`raw_path.strip().strip("/")`) with empty result falling back to `"insights"` (so `insights_path: "/"` → `/insights`)). Adds `<link id="bt-insights-theme" rel="stylesheet" href="/assets/business_theme/css/insights_theme.css?v=<sha256[:12]>">` immediately before `</head...>` (exact match `match.group(0)` preserved) and marks the `<html` prefix as `<html data-bt-insights="1" ...>` (original `HTML` casing and attributes such as `lang="en"` kept — e.g. `<HTML lang="en">` → `<HTML data-bt-insights="1" lang="en">`) on unencoded non-streamed `text/html` 200 `GET` responses whose path is exactly `/{path}` or starts with `/{path}/` (`path` from `insights_path`, default `"insights"`) and whose bytes contain `b"/assets/insights/frontend/"`, `b'id="app"'`, `b'id="modals"'` plus `<html` and `</head...>` and do not already contain `b"bt-insights-theme"`. Updates `Content-Length` to `str(len(out))`, removes `ETag` and `Content-MD5` if present, and never touches `Content-Security-Policy` or `Set-Cookie`.
  - `hooks.py` — `app_include_css` (`business_theme.bundle.css`), `app_include_js` (`business_theme.bundle.js`), `extend_bootinfo` and `after_request` (`insights_theme.attach_insights_theme`). `after_install`/`after_migrate` hooks for `list_settings` are **gone**.
  - `translations/ar.csv` — **52** Arabic translations (no header, unique msgids, LF); `workspace_theme.json` field descriptions and permissions (System Manager only, `sort_field: "modified"` on the DocType's own list view) unchanged; `Workspace Manager` role untouched (never seeded by this app).
- **JavaScript/CSS:**
  - `business_theme.bundle.js` — imports `business_theme_list.bundle.js` and `siraj_elevate.bundle.js` at top level; sets `lang`/`dir` and `bt-rtl`/`bt-ltr`/`bt-desk` classes; tab-local `preview`/`end_preview`; coalesced `refresh_active` not applied over open preview; single `business_theme_changed` realtime listener per page; language switch via `business_theme.user_settings.set_user_language` (`xcall`, dirty-form guard, single reload on success, error message without reload on failure).
  - `business_theme_list.bundle.js` (v4) — wraps **only** `ListView.prototype.render_header` (idempotent even across subclass/double load); enhances only native handles Frappe rendered (`can_resize` per Frappe permissions), skipping Tag / `.tag-col`; keyboard arrows (10px / Shift 40px, 50–400px, RTL-aware), `Home`/double-click reset (`column_max_widths`, inline width/flex, `col.df.width` cleared, `save_column_width(fn, undefined)` delegated); skips `disable_scrolling`, `frappe.is_mobile()` and non-`List` views. No `setup_columns`/`refresh_columns` wrap, no `view.fields`/`view.columns`/`tags_shown` mutation, no `bt-scrollable-list` or `--bt-list-min-width`.
  - `siraj_elevate.bundle.js` — matches `.sx-tabs` buttons by normalized label text (`geograph`/`الجغراف`, `relationship`/`علاق`, `structure`/`هيكل`/`هياكل` — see `docs/siraj-explorer-elevation.md` for exact stems) only on route `siraj-explorer` and inside `SCOPE`, prepends inline SVG idempotently without changing labels; `schedule()` runs at load and is registered for `DOMContentLoaded` (`{ once: true }`), router `change` and jQuery `page-change` — each call runs `try_decorate()` synchronously once and then schedules one coalesced 150 ms `setTimeout` follow-up (only on route `siraj-explorer` — `frappe.get_route()` must be a list starting with `"siraj-explorer"`).
  - `business_theme/public/css/insights_theme.css` — isolated Insights stylesheet (`html[data-bt-insights]`). `business_theme.bundle.css` contains Desk design system (with `body.bt-desk .list-col-resize-handle:focus-visible`), Camera Archive 2.0 scoped rules, and the SIRAJ Explorer elevation section last; `.bt-scrollable-list` rules removed.
- **Tag baseline clarity:** `HEAD` of this branch is commit `03f26a8` = lightweight tag **`v2.0.1`** (published `2026-12-13` UTC); the post-`v2.0.1` hardening is uncommitted working-tree changes on `2026-12-21`. Historical tag `v2.0.0` (`42b60fe`) was published `2026-12-04` UTC after `2026-12-03` validation runs.
- **Verification status:** measured 2026-12-21 offline in this sandbox — **27/27** Python `unittest` tests in `tests/unit/` pass (need only `tinycss2` installed, no Frappe/MariaDB/Redis/bench), **41/41** Desk tests in `tests/desk` pass with `CHROMIUM_PATH` (32 pass / 9 skip without `CHROMIUM_PATH`), `npm audit` 0 vulnerabilities, pre-commit all hooks pass. The bench `IntegrationTestCase` (`workspace_theme/test_workspace_theme.py`, now defining 10 test methods vs 7 at tag `v2.0.1`) was rewritten for this contract but **not executed here** (no bench/MariaDB/Redis/Python 3.14 in sandbox); it is wired into CI's bench job (Frappe `v16.62.2`, MariaDB `11.8`, Python `3.14`, `test_site`), which has not been triggered from this workspace. Live SIRAJ and live Insights rendering were **not** verified.
