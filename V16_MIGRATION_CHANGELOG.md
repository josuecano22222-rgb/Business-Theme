# Business Theme — Frappe v16.62.2 Migration Changelog

**Date:** 2026-12-03
**Baseline:** `arena/cfa78a3e-business-theme` branched from `edf6182` (`main`); Frappe source `v16.62.2` (commit `5cd95b920cbf849abe4064a8f83b882d2f9f4ff2`) + `version-16` branch cross-checks.
**Migration type:** in-place, no data migration, no schema change.

All entries are grouped by deliverable impact. "WP#" refers to `V16_MIGRATION_PLAN.md`.

> **Release v2.0.0 — 2026-12-03.** This changelog is the release notes for `v2.0.0` (Frappe v16 support; breaking: drops v15). Validation boundary as of the tag: CI green on v16.62.2 (Server/Linter/Vulnerable Dependency Check), live local v16.62.2 bench evidence (install, double migrate, build, 12 integration tests OK, socketio resolved by operator), offline desk suite 26/27 (1 Chromium-conditional skip). NOT executed anywhere: browser/visual smoke, Arabic/RTL end-to-end, permissions matrix, v15-restored production clone, and visual validation of the SIRAJ Explorer elevation (build-verified only). Do not cite this release as production-ready without completing the staging gate in `V16_DEPLOYMENT_GUIDE.md`.

## SIRAJ Explorer elevation (theme-level, no `siraj_research` changes)

| File | Change |
|---|---|
| `business_theme/public/css/business_theme.bundle.css` | New "SIRAJ Explorer elevation" section: the elevated teal/gold design system for `/app/siraj-explorer` — tokens, pill tabs, floating toolbar, framed deep-teal map card, elevated records/inspector/structures cards, serif page-crumb title with gold flourish (targets the v16 breadcrumb `[aria-current="page"]` crumb), focus rings, reduced-motion. Every rule is scoped to `.page-container[data-page-route="siraj-explorer"]`; the only unscoped rules are `.siraj-help-overlay*` (body-mounted Frappe dialog) which re-declare tokens locally. See `docs/siraj-explorer-elevation.md`. |
| `business_theme/public/js/siraj_elevate.bundle.js` | **New.** Imported by `business_theme.bundle.js`. Route-gated injector of inline SVG tab icons (globe/nodes/layers) into the existing `.sx-tabs` buttons. Idempotent, no-op elsewhere, never throws. |
| `docs/siraj-explorer-elevation.md` | **New.** Scope contract, rollback, and bench verification steps (not yet run — no bench in this environment). |
| `docs/design/siraj-explorer-elevated-mock.png` | **New.** Approved design reference (option 2). |
| `tests/desk/siraj-elevate.test.cjs` | **New.** Scope-contract pinning: CSS section exists; every SIRAJ-class rule carries the page-container scope or is a documented exception; enhancer injects one icon per tab only on the `siraj-explorer` route, idempotently; no-op on other routes/markup. |
| `tests/desk/desk.test.cjs` | Import-strip for the whole desk bundle widened from first import to all imports (bundle now imports two modules). |

- `siraj_research` is **not touched**; earlier in-app work was reverted out of that clone before this landed. Canvas-drawn ocean/land and the `SIRAJ_EXPLORER_BUILD` token live in `siraj_research` by design and are out of scope here.
- **2026-12-03 revision (owner review — "styling only, nothing removed or hidden"):** removed every hiding/clipping declaration from the elevation (it previously duplicated a few rules the app ships itself — `.sx-panel-hidden`, `.sd-table[hidden]`, `.sd-legend:empty`, `-webkit-details-marker`, the 480px `.btn-link` rule), removed the theme-injected `↗` glyph on the primary action, and replaced ellipsis clipping of titles/tags/labels/connection names with wrapping (the themed view shows *more* than the unthemed app, never less). Legend chrome is now scoped behind `:not(:empty)` so no hiding rule is needed. `siraj-elevate.test.cjs` gained a fourth pin forbidding `display:none` / `visibility:hidden` / ellipsis / text-valued `content` / marker suppression / rule-level `opacity:0`. Suite: **27 tests / 26 pass / 1 conditional skip**.
- Verification honesty: `tests/desk` passes offline (26/27; skip = Chromium-dependent browser-layout regression, unchanged). **On-bench rendering not yet validated** — do not claim visual parity until the steps in `docs/siraj-explorer-elevation.md` are run on the bench.

## Dependencies and metadata (WP1)

| File | Change |
|---|---|
| `pyproject.toml` | `requires-python` `>=3.10` → **`>=3.14,<3.15`**; Frappe dependency `>=15.126.1,<16.0.0` → **`>=16.62.2,<17.0.0`**; ruff `target-version` `py310` → **`py314`**; tinycss2 unchanged (`>=1.4,<2`) |
| `.pre-commit-config.yaml` | `ruff-pre-commit` `v0.8.1` → **`v0.17.6`** (first line with reliable `py314` target support; tag verified to exist) |
| `.github/workflows/ci.yml` | bench `--frappe-branch v15.126.1` → **`v16.62.2`**; Python `3.10` → **`3.14`**; Node `18` → **`24`**; MariaDB `10.6` → **`11.8`** with `healthcheck.sh --connect --innodb_initialized`; `MARIADB_ROOT_PASSWORD`; `mariadb-client` apt install made explicit; actions bumped (`checkout@v4`, `setup-python@v5`, `setup-node@v4`) |
| `.github/workflows/linter.yml` | Python `3.10` → **`3.14`** |

## APIs and code replaced

### WP2 — Sidebar selectors (`business_theme/theme.py`, `public/css/business_theme.bundle.css`)

- `_TARGETS` (custom-CSS contract): editor keyword `.desk-sidebar` now expands to v16's **`.body-sidebar`** (the class v16 renders; `.desk-sidebar` no longer exists upstream). `.standard-sidebar-item` compiles inside `.body-sidebar` as in v15. **The editor-facing keyword `.desk-sidebar` is unchanged** — saved themes and the test fixtures that use it keep validating.
- New comment notes the v16 mapping.
- CSS bundle: all `.desk-sidebar` rules → **`.body-sidebar`**; active-item accent `.standard-sidebar-item.selected` → **`.active-sidebar`** (v16's actual current-item class).

### WP3 — Language switch (`business_theme/public/js/business_theme.bundle.js`)

- **Removed:** `add_language_switch()` — waited on `toolbar_setup` and prepended a button to `#toolbar-user` (element removed in v16).
- **Added:** `install_user_menu()` — wraps **`frappe.ui.Sidebar.prototype.user_menu_options()`** once (marker `__business_theme_user_menu`), inserting a `bt-language-switch` entry (`icon: "languages"`, label "Switch to Arabic"/"Switch to English") **directly before the `Logout` item** of the existing menu; falls back to a trailing section if no logout group exists.
  - Injection points/retries: at script evaluation, on `DOMContentLoaded`, on `app_ready`, and on router `change` — mirrors the list adapter's late-load resilience; all guards are no-ops if upstream internals change.
  - The toggle keeps the v15 behavior: dirty-form guard (`frappe.get_route()[0] === "Form"` + `window.cur_frm?.is_dirty()`) → `frappe.client.set_value(User, language)` → hard reload so Frappe reloads dictionaries, formats and RTL assets. Failure path shows a message instead of reloading.
  - Also covers the desktop dock's avatar menu (shares `create_user_menu`).
- `sync_locale()` refactored to a shared `base_lang()` helper; `document.addEventListener("DOMContentLoaded", …)` added for the menu installer; obsolete `toolbar_setup` subscription removed.

### WP4 — List View Settings `total_fields` retirement (`business_theme/list_settings.py`, `test_list_settings.py`)

- Frappe v16 **removed the `total_fields` DocField** from `List View Settings` (verified in `list_view_settings.json` @ v16.62.2). Native desk bundle caps columns at **50** (`max_number_of_fields`), slicing before the hidden Tag column is spliced in — the app's previous 40-value extension (and its +1 bump) is obsolete.
- `extend_list_field_options()`: detects the missing field and **no-ops with an informational log entry**; does **not** create or modify any Property Setter on v16. The v15 code path is retained for rolling bridges off v15.
- `test_list_settings.py`: new `test_extend_is_a_safe_noop_when_field_is_missing` asserts no-crash and **no Property Setter is written** on v16; the v15-specific assertions (`total_fields` options extended, `_validate_selects`, persisted `25`) are skip-guarded on v16; a new `test_native_flags_still_persist` covers the still-valid native flags.
- **No database writes are performed by install/migrate on v16.** Existing v15-era `options` Property Setters on the removed field are left untouched (inert in v16); removal is a manual, reviewed step (see `V16_KNOWN_ISSUES.md`).

### WP5 — List adapter rewritten onto native v16 resize (`business_theme_list.bundle.js`, CSS, tests)

- **Removed:** custom `.bt-column-resize` handles, `localStorage` width storage (`business_theme:list_widths:*`), the injected `<style id="bt-list-column-widths">` nth-child width tracks, the `--bt-col-N` / `--bt-list-left-width` CSS variables and their flex rules, and the `toggle_tags` monkey-patch (method no longer exists in v16).
- **Kept:** the horizontally scrollable `.bt-scrollable-list` container (`overflow-x:auto`, `role="region"`, `aria-label`, `tabindex=0`), the min-width computation (`--bt-list-min-width`, sum of visible column defaults/widths + activity allowance), the `setup_columns`/`render_header`/`refresh_columns` prototype wraps, and the `frappe.business_theme_list` diagnostics object (now reports native `handles` and our `enhanced` count).
- **Added:** keyboard/ARIA enhancement of **native** `.list-col-resize-handle` elements after each header render — `tabindex=0`, `role="separator"`, `aria-orientation="vertical"`, `aria-label` ("Resize {label} column"), `aria-valuemin/max` (50/400, matching the native clamp), live `aria-valuenow`, RTL-aware `ArrowLeft/ArrowRight` (10px; 40px with Shift), **`Home` and double-click reset** (clears `column_max_widths[fieldname]` and inline widths; persists the reset through `save_column_width(fieldname, undefined)`).
- **Persistence semantics changed:** widths now persist where v16 persists them — into the shared per-DocType `List View Settings.fields[].width` — instead of per-user `localStorage`. This is deliberate reuse of the supported v16 mechanism (see "Breaking changes").
- CSS: `.bt-column-resize*` rules deleted; `.list-col-resize-handle:focus-visible` outline added; min-width rule falls back to `auto`.
- `setup_columns` wrap now **removes** `bt-scrollable-list` when the view is not `List` (previously it only ever added it).

### WP6 — Python deprecations

- `workspace_theme.py`: `frappe.cache()` → **`frappe.cache`** (v16 deprecates the callable form; removal slated for v17); stale "v15" bootinfo comment refreshed.
- `test_workspace_theme.py` / `test_list_settings.py`: `frappe.tests.utils.FrappeTestCase` → **`frappe.tests.IntegrationTestCase`**; cache property syntax; the `custom_css` assertion now expects the v16 selector (`body.bt-desk .body-sidebar`). The fixture deliberately still authors `.desk-sidebar` to prove the editor-keyword contract.
- `theme.py`: multi-exception handler written without the 3.14-only `except A, B` spelling so the file parses on any runtime (style-neutral, keeps the pinned linter green).

### WP7 — Node test fixtures and translations

- `tests/desk/list-settings.test.cjs` rewritten to the v16 contract (no `total_fields`; native-handle enhancement tests; RTL; min-width tracking; diagnostics; late-load/replacement-class installation).
- `tests/desk/desk.test.cjs` rewritten for the sidebar user-menu injection (idempotent insert before Logout; switching labels/icons; dirty-form guard; success and failure paths for the save; late sidebar-class installation).
- `tests/desk/browser-layout.test.cjs` updated: comment/fixture now models v16 (native handles, `column_max_widths`, `apply_column_widths`, tag splicing); assertions target the enhanced native handle flow; still opt-in via `CHROMIUM_PATH`.
- `ar.csv`: added `The interface language could not be updated.` → `تعذر تحديث لغة الواجهة.`

## Breaking changes addressed / introduced

| Change | Direction | Action required |
|---|---|---|
| Frappe v15 → v16.62.2 baseline | Upstream-breaking, handled here | bench + site migrate per deployment guide |
| `.desk-sidebar` class removed upstream | Handled (WP2) | none; saved themes keep working |
| `#toolbar-user` removed upstream | Handled (WP3) | none; language switch now in the user menu |
| `total_fields` removed upstream | Handled (WP4) | none; native 50-column cap is a superset of 40 |
| Column-width persistence now **shared per DocType** (native `List View Settings.fields[].width`) instead of per-user `localStorage` | **New, intentional** | communicate to end users; old browser widths are ignored |
| Active sidebar accent now requires `.active-sidebar` | Handled (WP2) | none |
| Default list ordering upstream changed `modified` → `creation` | Observed, not adopted | app DocType keeps explicit `sort_field: "modified"` |

## Business logic preserved

Theme validation/compilation (hex, WCAG foreground, sidebar style/density/tint contract, settings JSON bounds, CSS allowlist sanitizer), default-promotion semantics with DB-level `default_slot` uniqueness, after-commit cache invalidation + realtime refresh + warm-boot revalidation, bootinfo payload shape, permission gates (`is_system_user` for read/preview of presentation; write permission for preview), form-script behavior, Arabic/RTL support, and the Desk-only scope guarantee are all unchanged. The List View Settings flags (`disable_count`, …) behavior is unchanged and is now covered by `test_native_flags_still_persist`.

## Post-change verification (PR #3, branch `arena/cfa78a3e-business-theme`)

- **CI Server job — pass** (run 47212198828): fresh v16.62.2 bench (MariaDB 11.8, Python 3.14, Node 24), `bench get-app`, `install-app business_theme`, `bench build`, `run-tests --app business_theme` — step exit 0. `bench new-site` implies model sync of the `Workspace Theme` DocType on v16.
- **Live local v16.62.2 bench — pass** (2026-12-03, operator-executed on `~/frappe-bench`, site `site1.local` with erpnext/hrms/siraj_research, real local data; `apps/frappe` @ `5cd95b92`):
  - `bench get-app <repo> --branch arena/cfa78a3e-business-theme` → cloned; `uv pip install -e`; build OK (bundles 8.76/5.23 Kb JS, 4.44 Kb CSS + RTL).
  - `bench --site site1.local install-app business_theme` → OK; DocTypes and dashboards synced.
  - `bench --site site1.local migrate` ×2 → no errors on either run (SIRAJ `after_migrate` OK both times).
  - `bench build` (all apps) → DONE; assets linked; translations compiled (incl. `ar` for business_theme).
  - `bench --site site1.local run-tests --app business_theme` → **Ran 12 tests in 5.279s — OK (skipped=3)** (the 3 skips are the v15-only `total_fields` tests, correctly skipped on v16).
  - One operational defect: `frappe-bench-node-socketio` **spawn error** during the post-build supervisor restart; web worker and workers OK. Realtime unavailable until `bench restart` + log review (`V16_KNOWN_ISSUES.md` §1a-8a).
  - Environmental caveat: validation ran on the operator's **live local site**, not an isolated wp10 site.
- **Frappe Linter — pass** (54s; two prettier-alignment commits were required; `pre-commit run --all-files` was reproduced locally and is green).
- **Vulnerable Dependency Check — pass** (pip-audit).
- Node desk-adapter suite: 19 pass / 0 fail / 1 skipped (no `CHROMIUM_PATH` locally).
- Not yet evidenced: migration of a restored v15 production database, browser/RTL rendering, permissions smoke — the WP10 staging gate remains binding (see `V16_TEST_REPORT.md`).

## Database patches

**None added.** `patches.txt` remains with empty `[pre_model_sync]`/`[post_model_sync]` sections. No data was read, written or dropped by this migration. The v16 `List View Settings` removal does not require an app patch; bench migrate applies DocType JSON deltas natively.

## Remaining compatibility concerns

See `V16_KNOWN_ISSUES.md`: staging-verification items (live v16 Desk render, RTL smoke, permissions smoke), the v15-era Property Setter cleanup decision, native resize modifier clamp differences vs the old 80–800px range, and the shared-persistence behavioural change.
