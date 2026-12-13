# Business Theme · Workspace Theme Engine

A Desk theme app for **Frappe v16.62.2** (target release, `version-16` line), including ERPNext sites on that framework.
It requires **Python 3.14** and **Node 24**, matching Frappe v16 itself. A System Manager designs a theme once; English and Arabic users see the same design in their own language and reading direction. The app does not change ordinary website pages, the login page, print formats or Frappe core; the separate Insights app is themed as described below.

[Implementation handoff: complete JSON, Python and JavaScript code blocks](docs/workspace-theme.md)

## Version 2.0.1

This maintenance release adds the Frappe 16.65 Desk and cross-app styling described below, with very translucent scrollbar thumbs that become more visible on hover. It preserves native section behavior and does not require a schema migration. The browser checks use fixtures; verify your own apps and accessibility needs on a staging bench before production.

## Desk design refresh (Frappe 16.65.0)

The Desk bundle includes a unified visual layer for the page and navigation chrome, search and form controls, workspace cards, lists, dialogs, dropdowns, form and Espresso tabs, and the v16 mobile bottom navigation. Colors follow the active Workspace Theme and Frappe's surface tokens, including dark mode; sidebar density, widget sizing, RTL, native validation and saved component CSS remain under their existing controls. The layer is scoped to the themed Desk and does not change the website or Frappe interaction logic. The existing SIRAJ Explorer page-specific treatment remains in place.

Shared form sections and field labels are styled across themed Desk pages. Native Frappe collapsible sections retain their own click, Enter, state and dependency behavior, with a clearer indicator and focus treatment; a purely visual indicator also covers Frappe’s `set_label()` removing its icon. Only sections configured as collapsible by the DocType are interactive: app-generated sections without native collapse metadata are not converted. SIRAJ-relocated location fields receive responsive spacing without changing the map’s layers or controls. Desk and Insights use transparent scrollbar tracks and theme-adaptive thumbs where supported, including frappe-ui ScrollArea thumbs, while preserving native sizing, intentional hiding, component overrides and forced-colors behavior. Custom scrollbars implemented independently by other apps may retain their own styling.

After updating the app, run `bench build --app business_theme`, clear the site cache, restart the bench and hard-refresh Desk. The CSS targets the component markup in Frappe 16.65.0; verify on your own site, especially custom apps and unusual controls. Run `npm ci --prefix tests/desk && npm test --prefix tests/desk` for the Desk suite; set `CHROMIUM_PATH` to run the optional browser layout and visual-contract tests. Those fixtures are not a substitute for a live Frappe site.

### Cross-app integration

Camera Archive 2.0's map filters, tool/playback bar, geography panel and overview cards, and Siraj Research 2.10.3's catalogue and hierarchy panels receive scoped Desk refinements. Map tiles, pins, drawing tools, status colors and layout are left to their owning apps. The existing Explorer-specific design remains separate.

Insights is a standalone Vue app, not a Desk page. For the recognizable Insights HTML shell only, a Frappe `after_request` hook adds a versioned, same-origin Insights stylesheet. It supports the configured `insights_path`, SPA navigation, body-mounted dialogs, dark mode and frappe-ui tabs and controls, without altering app code or API responses. The hook leaves unrelated routes, encoded/streamed responses and unrecognized shells untouched. To disable it, set `business_theme_insights` to `false` in the site's config and restart. Insights uses the built-in teal accent (and its own theme setting), **not** the active Workspace Theme's custom accent or preview; its isolated boot does not contain that payload. A restrictive Content Security Policy must allow same-origin styles. The integration targets the public Insights v3.50.0 source; `3.50.0-dev` builds can differ and should be checked on the installed site.

Standalone response-hook tests: `python3 -m unittest discover -s tests/unit -v`. The optional Chromium tests cover representative markup, not a running multi-app bench.

## Upgrading to v2.0.0 (Frappe v16)

**Release date:** 2026-12-03 · **Breaking:** drops Frappe v15 support. **Requires Frappe ≥16.62.2,<17, Python 3.14, Node 24.**

Highlights (details: [V16_MIGRATION_CHANGELOG.md](V16_MIGRATION_CHANGELOG.md)):

- Requires Frappe v16.62.2+; CI runs against real v16.62.2 (MariaDB 11.8, Python 3.14, Node 24).
- List-column width localStorage system removed in favor of Frappe v16's native 50–400px RTL-aware resize handles and `List View Settings.fields[].width` persistence (documented breaking change).
- Language switch targets the v16 desk dock avatar menu via `user_menu_options()` instead of the v15 sidebar.
- Boot-based theme injection, language switch, RTL logical properties, Arabic RTL support, Workspace Theme DocType, preview bar and the SIRAJ Explorer theme-level elevation are included.
- No schema changes, no patches, no data migration. Rollback = restore pre-migration backup + restore code refs ([V16_ROLLBACK_GUIDE.md](V16_ROLLBACK_GUIDE.md)).

Upgrade in place:

```bash
cd ~/frappe-bench/apps/business_theme
git fetch upstream   # or: git fetch origin
git checkout v2.0.0
cd ~/frappe-bench
bench setup requirements --python
bench --site <site> migrate
bench build --app business_theme
bench --site <site> clear-cache
bench restart
```

Fresh install from the tag (no checkout needed):

```bash
cd ~/frappe-bench
bench get-app https://github.com/josuecano22222-rgb/Business-Theme.git --tag v2.0.0
bench --site <site> install-app business_theme
bench --site <site> migrate
bench build --app business_theme
bench restart
```

**Honest validation status (release v2.0.0):** verified in CI on real v16.62.2 (install, build, integration tests), on a live local v16.62.2 bench (install, double migrate, build, 12 integration tests OK), and offline contract tests 26/27 (1 Chromium-conditional skip). **Not verified anywhere:** browser/visual smoke, Arabic/RTL end-to-end, permissions matrix, v15-restored production clone, and visual validation of the SIRAJ Explorer elevation (build-verified only — pending the operator's bench check). Realtime (Socket.IO) is a bench-environment concern, not an app dependency. Do not use this release as evidence of production readiness without staging.


## Install on a bench

Start in **this checkout**, outside an existing v16 bench. Use your bench directory and actual site name below. `--soft-link` lets Bench use the files in the checkout, including local changes.

```bash
THEME_SRC="$PWD"
cd ~/frappe-bench
SITE=erp.example.com
bench get-app --soft-link --skip-assets "$THEME_SRC"
bench --site "$SITE" install-app business_theme
bench --site "$SITE" migrate
bench build --apps business_theme
bench --site "$SITE" clear-cache
```

For an existing installation, update the checkout, run `bench setup requirements --python`, then run the migrate, build and clear-cache commands above. Restart production workers with `bench restart` and refresh Desk once. ERPNext is optional; the app depends only on Frappe and the `tinycss2` parser.

## Use it

1. As **System Manager**, open **Workspace Theme** in the Desk search bar (or `/desk/workspace-theme`) and create a record. Give it a unique name and pick a primary color.
2. Choose **Minimal**, **Glassmorphism**, **Floating** or **Expanded**. The density choices follow the style. Glassmorphism and Floating also accept a sidebar tint; blank inherits the primary color.
3. Click **Preview Theme**, even before the first save. Navigate to a Workspace to inspect real widgets and sidebar items. **End Preview** restores the latest saved default. A preview affects only this tab; it never writes a document, user preference or shared cache.
4. Check **Default Desk Theme** and save to publish. Saving an unchecked theme keeps it available without activating it. Unchecking or deleting the last default restores the built-in Minimal theme. Saving also ends a local preview.
5. In the user menu, choose **Switch to Arabic** / **التبديل إلى الإنجليزية**, or change **Language** in the native User settings. The menu saves only the current user's language and reloads the **same route once** so that Frappe also changes translations, number/date formats and its core RTL/LTR assets. It won't discard a dirty form. Theme previews do **not** need a reload.

## File placement

Bench checkout: `apps/business_theme/`. The first `business_theme/` inside the checkout is the **Python app package**; the next is the **Business Theme module** declared in `modules.txt`.

```text
apps/business_theme/
├── pyproject.toml
└── business_theme/
    ├── hooks.py
    ├── modules.txt
    ├── theme.py                         # shared validation and compiler
    ├── translations/ar.csv
    ├── public/
    │   ├── css/business_theme.bundle.css
    │   ├── js/business_theme.bundle.js
    │   └── fonts/                       # Cairo Arabic WOFF2 and its OFL license
    └── business_theme/doctype/workspace_theme/
        ├── __init__.py
        ├── workspace_theme.json         # schema, naming, permissions
        ├── workspace_theme.py           # controller, RPCs, boot hook
        ├── workspace_theme.js           # native form behavior
        └── test_workspace_theme.py
```

Core files: [DocType JSON](business_theme/business_theme/doctype/workspace_theme/workspace_theme.json) · [Python controller](business_theme/business_theme/doctype/workspace_theme/workspace_theme.py) · [form JavaScript](business_theme/business_theme/doctype/workspace_theme/workspace_theme.js).

When porting to a different app, the pattern is `apps/<app>/<app>/<module_slug>/doctype/workspace_theme/`. Keep `__init__.py` in the Python package directories. Match the JSON `module` to `modules.txt` and update the Python imports, boot hook, RPC prefix and `/assets/<app>/` font URL together. The three core files use the shared compiler and Desk assets; they are **not** three standalone Client Scripts.

## How it reaches Desk

- **Persistence:** `autoname: field:theme_name` names the record. Promotion clears the previous default in the same DB transaction. A hidden unique `default_slot` contains `active` for the default and SQL `NULL` for every other record. Even concurrent first-time promotions cannot commit two defaults. A manager who encounters a concurrent write conflict should reload and retry.
- **Compilation:** [theme.py](business_theme/theme.py) is the single validation path for saving, boot and preview. It normalizes six-digit hex colors, checks style-dependent options, bounds JSON pixel values and reconstructs allowed CSS rules. It computes a contrasting black or white primary-button foreground. The Desk payload contains only `sidebar_style`, `variables` and scoped `custom_css`, not the admin document.
- **Delivery:** [hooks.py](business_theme/hooks.py) registers `extend_bootinfo`. Frappe calls it even on warm per-user boots. `frappe.boot.business_theme` contains the active presentation and the sidebar option table. The compiled result is cached in site-prefixed Redis and matched against the active row's name and modification timestamp. A committed update or deletion drops just the compiled entry and the per-user `bootinfo` hash, **not login sessions**. A Desk realtime notification refreshes connected clients; without Socket.IO the next boot still picks up the change.
- **Assets:** `bench build` discovers the `*.bundle.js` and `*.bundle.css` entries, writes hashed files and registers the CSS/RTL-CSS and JS in Frappe's asset manifests. `app_include_css` and `app_include_js` load them on Desk. Frappe loads the same-named DocType form script separately and automatically. Changing a theme record requires **no asset rebuild**.
- **Rendering:** the [Desk runtime](business_theme/public/js/business_theme.bundle.js) sets `lang`/`dir` from `frappe.boot.lang`, mirrors direction on the body, and applies `--bt-*` variables with `style.setProperty`. Custom rules use one replaceable `<style>` node with `textContent`. The [stylesheet](business_theme/public/css/business_theme.bundle.css) uses logical edges and Frappe's surface tokens, preserving dark mode and the mobile drawer. InterVariable comes from Frappe; the Arabic subset of Cairo is served locally. DocType labels/select options use Frappe's native translation, and all additional messages use `__()` / `_()` and the [Arabic catalog](business_theme/translations/ar.csv).

### RPC contract

Both methods are in `business_theme.business_theme.doctype.workspace_theme.workspace_theme`. Use `frappe.xcall` or `/api/method/<dotted_method>` with the normal Frappe session/API authentication.

| Method | Access | Result |
| --- | --- | --- |
| `get_active_theme()` · GET/POST | Desk users | Active compiled presentation, or the built-in defaults |
| `compile_theme_preview(theme)` · POST | Workspace Theme write permission | Same payload for an unsaved settings object or JSON object string; no persistence |

## Advanced styling contract

**Widget and Dashboard Settings** accepts an object. All keys are optional; omitted keys take the defaults shown below. Values are whole CSS pixels, not CSS strings. Radius allows 0–32; padding and gap allow 4–32. Unknown keys or out-of-range values are rejected.

```json
{
  "widget_radius": 12,
  "widget_padding": 12,
  "dashboard_gap": 16
}
```

**Custom CSS** is a component stylesheet, not a general-purpose stylesheet. For example:

```css
.widget { border-radius: 18px; padding-block: 12px; }
.desk-sidebar { border-color: var(--bt-primary); } /* editor keyword; emitted as .body-sidebar on v16 */
```

- Targets: `.widget`, `.widget-title`, `.desk-sidebar`, `.standard-sidebar-item`, `.page-head`, `.navbar`. Comma-separated lists of these exact selectors are supported. On Frappe v16, `.desk-sidebar` is the editor keyword for the Desk navigation panel and compiles to the `.body-sidebar` class that v16 renders; `.standard-sidebar-item` compiles inside it. Saved v15 themes keep validating unchanged.
- `color`, `background-color`, `border-color`: `#RGB`, `#RRGGBB`, `transparent`, `currentcolor`, `var(--bt-primary)` or `var(--bt-sidebar-tint)`.
- `border-radius`, `padding-inline`, `padding-block`, `margin-block-start`: a single value of `0` or 0–64px. `font-weight`: 400, 500, 600 or 700.
- The server parses, validates and reserializes the rules before **either** preview or save. No URLs, at-rules, HTML, arbitrary functions, custom selectors or `!important`. The limit is 8192 characters. Use the version-controlled CSS bundle for broader changes.

## Verify

On a disposable installed site whose name starts with `test_`:

```bash
bench --site test_theme set-config allow_tests true
bench --site test_theme run-tests --app business_theme
```

Desk DOM tests (Node 18+, CI uses Node 24; from this checkout): `npm ci --prefix tests/desk && npm test --prefix tests/desk`. To check visually, preview a Floating theme, navigate to a Workspace, end the preview, then switch from English to Arabic. The sidebar's selected edge and preview control should change sides without reversing the content order manually.

For development, run `pre-commit install` in this checkout to enable the repository's formatting and lint checks.

## License

App code: [MIT](license.txt). The bundled unmodified Cairo Arabic weight subset is from `@fontsource-variable/cairo` 5.3.0 and is distributed under the [SIL Open Font License 1.1](business_theme/public/fonts/Cairo-OFL.txt).

## Advanced DocType list settings

Business Theme extends **Frappe v16's native List Settings**, rather than creating a second set of settings. A System Manager can open a DocType's **List** view, choose **Menu → List Settings**, and configure:

- **Disable Count**, **Disable Comment Count**, **Disable Sidebar Stats**, and **Disable Auto Refresh**.
- **Allow Bulk Editing** (permits the native bulk edit action for a DocType with a workflow; it does not bypass permissions or validation).
- **Disable Automatic Recency Filters** for large tables.
- **Fields → + Add / Remove Fields**: select fields, drag to reorder, or use **Reset Fields** in the selector. Save both the selector and the settings dialog. **Frappe v16 caps list columns at 50** (`max_number_of_fields` in the desk bundle); the hidden Tag column does not count toward that cap.

The settings are **shared per DocType**, not per user. Frappe can also append an ID column when a title field is configured. Use a reasonably small number of fields for good query and rendering performance. The header and rows share a horizontal scrollbar; on a narrow screen, swipe sideways or focus the results region and use the arrow keys.

**Column resizing on v16 is native.** Drag the divider at the edge of any column heading (Frappe renders `.list-col-resize-handle`, 50–400px clamp, RTL-aware); the width is saved **into the shared List View Settings `fields[].width`** for that DocType, so resizing persists per DocType and is shared with other users. Business Theme additionally makes the native handles keyboard-accessible: focus a divider and use the left/right arrow keys (hold Shift for larger steps), or press Home / double-click to reset the column. Business Theme no longer ships a parallel resize implementation or per-browser storage.

> **Behaviour change from v15:** column widths used to be stored per user/browser in `localStorage`; they are now shared per DocType through the native width mechanism. Existing v15 width memories in browsers are ignored.

The native save path creates `in_list_view` Property Setters on the target DocType, so the selection affects other consumers of that metadata too. Field visibility and reads remain subject to Frappe permissions. Frappe's **Reset Fields** reads the original DocType JSON and may not work for database-only custom DocTypes. Some options, including sidebar and realtime setup, take full effect when the list is reopened or Desk is reloaded. In v16, **Disable Auto Refresh** disables realtime updates, not Frappe's separate five-minute refresh timer. Disabling the recency filter can make very large lists slower.

**Migration note (v15 → v16):** Frappe v16 removed the `List View Settings.total_fields` DocField, so there is nothing for the app's install/migrate hook to widen anymore. `extend_list_field_options()` detects the missing field and exits without writing a Property Setter; the native cap of 50 columns (more than the app's previous limit of 40) applies. Any v15-era `options` Property Setter on the removed field is **inert** and is left in place — remove it manually only after reviewing which entries exceed the native default, and reduce saved values to 10 or less beforehand.

The list adapter is included in the existing Desk bundle so it loads even when an older cached hook only names `business_theme.bundle.js`. It retries installation at startup and navigation if the native ListView class is loaded later. The list layout does not depend on the workspace-theme boot payload or `bt-desk` body class. After updating on a production bench, restart the web workers and hard-refresh the browser so the new manifest and JavaScript are loaded. If the layout still looks compressed, open the browser console on the affected list and run `frappe.business_theme_list?.diagnostics()`; `active` should be true, `enhanced` and `handles` should be nonzero (native handles, enhanced with keyboard support), and for a wide list `scrollWidth` should exceed `clientWidth`. An undefined result means the updated Desk bundle has not loaded. The diagnostic includes the DocType name but no document rows.

Test the Desk adapters with `cd tests/desk && npm ci && npm test`. The Chromium layout test runs when `CHROMIUM_PATH` points to a Chromium executable (for example, `CHROMIUM_PATH=/usr/bin/chromium npm test`); otherwise it is skipped. It uses a Frappe-v16-style markup and CSS fixture, not a live Frappe site. On a v16 bench, run `bench --site SITE run-tests --module business_theme.business_theme.doctype.workspace_theme.test_list_settings` for the metadata integration tests.

## Migration documentation

This repository ships the Frappe v15 → v16 migration documents at its root: [MIGRATION_DISCOVERY.md](MIGRATION_DISCOVERY.md) · [V16_COMPATIBILITY_REPORT.md](V16_COMPATIBILITY_REPORT.md) · [V16_MIGRATION_PLAN.md](V16_MIGRATION_PLAN.md) · [V16_MIGRATION_CHANGELOG.md](V16_MIGRATION_CHANGELOG.md) · [V16_TEST_REPORT.md](V16_TEST_REPORT.md) · [V16_DEPLOYMENT_GUIDE.md](V16_DEPLOYMENT_GUIDE.md) · [V16_ROLLBACK_GUIDE.md](V16_ROLLBACK_GUIDE.md) · [V16_KNOWN_ISSUES.md](V16_KNOWN_ISSUES.md)
