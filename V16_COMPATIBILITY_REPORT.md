# Business Theme — Frappe v16.62.2 Compatibility Report

**Date:** 2026-12-03
**Baseline:** Frappe `v16.62.2` (tag `v16.62.2`, commit `5cd95b920cbf849abe4064a8f83b882d2f9f4ff2`) + `version-16` branch head for cross-checking.
**Scope:** every Python, JS, CSS, JSON, hook, CI and packaging file in this repository (see `MIGRATION_DISCOVERY.md` §4).
**Method:** static inspection of this repo + source-verified reading of Frappe v16.62.2. Nothing here was executed against a live v16 site — see `V16_TEST_REPORT.md` for what was actually run.

> **Historical baseline record — read labels before citing (annotated 2026-12-21).**
> This report was written on **2026-12-03** comparing the **v15 baseline (`1.0.0`, base `edf6182`)** against Frappe `v16.62.2`. Throughout §§A–D below, words like **"Current"**, **"Recommended"** and **"Testing: ... (runs here)"** refer to that 2026-12-03 pre-migration state and the plan of that day — **not** the current unreleased working tree.
> - V16-001…V16-020 were addressed during the `v2.0.0` migration (PR #3 work on **2026-12-03**; annotated tag **`v2.0.0`** on commit **`42b60fe`** published **`2026-12-04` UTC**) and tag **`v2.0.1`** (commit **`03f26a8`** = this repo's `HEAD`, published **`2026-12-13` UTC**), and were then further hardened in the **uncommitted post-`v2.0.1` working tree (measured offline 2026-12-21; `__version__` still `"2.0.1"`)**. Where later releases changed an approach again (e.g. `list_settings.py` kept as a no-op at `v2.0.1` vs **deleted** post-`v2.0.1`), §E and the inline notes describe today's state. See **[§E. Post-`2.0.1` hardening deltas (2026-12-21)](#e-post-201-hardening-deltas-2026-12-21)** below for what is true on disk today.
> - `business_theme/list_settings.py`, `test_list_settings.py`, the `after_install`/`after_migrate` hooks (`extend_list_field_options`), `bt-scrollable-list`, `toggle_tags`/`setup_columns`/`refresh_columns` wraps and `frappe.client.set_value` language saving are **no longer in the codebase**.
> - Current pins on disk (`pyproject.toml`) are `requires-python = ">=3.14,<3.15"`, `frappe = ">=16.62.2,<17.0.0"`, ruff `py314` — §B's "**Current:** `requires-python = ">=3.10"` ..." is quoting the pre-migration v15 file.
> - Current offline verification (measured **2026-12-21**, unlike the bench numbers from 2026-12-03): **27/27** offline Python tests (`tests/unit`, needing only `tinycss2` installed) and **41/41** Node tests (`tests/desk` with `CHROMIUM_PATH`; 32 pass / 9 skip without `CHROMIUM_PATH`). The bench `test_workspace_theme.py` and `bench migrate`/`build` were **not executed in the hardening sandbox** (no bench/MariaDB/Redis/Python 3.14).

## Classification legend

| Class | Meaning |
|---|---|
| Critical | Prevents app install/startup or corrupts data |
| High | Breaks essential business functionality |
| Medium | Partial functional/integration failure |
| Low | Deprecated API / maintainability / minor UI |
| Informational | Recommended, no migration impact |

> Evidence rule: no issue is labelled confirmed solely from memory. Each row cites a repo
> file/line (inspection) or an upstream source path (source-verified). Issues that can
> only be settled on a live site are marked **“verify on staging”**.

---

## A. Summary table

| ID | Class | File (component) | v16 issue |
|---|---|---|---|
| V16-001 | Critical | `pyproject.toml` (frappe pin `>=15.126.1,<16.0.0`, `requires-python>=3.10`) | v16 requires Python `>=3.14,<3.15`; pin forbids the target release — app cannot be installed on the selected framework |
| V16-002 | High | `business_theme/public/css/business_theme.bundle.css`, `business_theme/theme.py` (`_TARGETS`) | `.desk-sidebar` element no longer rendered in v16 (replaced by `.body-sidebar`); all sidebar theming and `.desk-sidebar` custom-CSS targets silently stop applying |
| V16-003 | High | `business_theme/public/js/business_theme.bundle.js` (`add_language_switch`) | `#toolbar-user` removed in v16; user menu is now `frappe.ui.Dropdown` on `.sidebar-user-button` (sidebar bottom and dock avatar) via `user_menu_options()` |
| V16-004 | High | `business_theme/list_settings.py`, `test_list_settings.py`, `business_theme_list.bundle.js` (`setup_columns` wrap) | `List View Settings.total_fields` DocField **removed** in v16; native JS column cap is 50; the +1 Tag-column bump is dead logic; existing tests assert a non-existent field |
| V16-005 | Medium | `business_theme/public/js/business_theme_list.bundle.js` (`toggle_tags` wrap) | `toggle_tags` method removed from v16 ListView — dead patch |
| V16-006 | Medium | `business_theme/public/js/business_theme_list.bundle.js`, CSS (`bt-column-resize`) | Duplicates v16 native column resize (`.list-col-resize-handle`, 50–400px clamp, persists `fields[].width` via `save_listview_settings`) — risk of two competing resize systems on the same columns |
| V16-007 | Medium | `test_workspace_theme.py`, `test_list_settings.py` | `FrappeTestCase` deprecated; v16 provides `IntegrationTestCase`/`UnitTestCase` from `frappe.tests` |
| V16-008 | Low | `workspace_theme.py` (`invalidate_theme`, `_active_theme`) | `frappe.cache()` deprecated in v16 — use `frappe.cache` (removal slated for v17) |
| V16-009 | Low | `workspace_theme.py` comment; `README.md`; `docs/workspace-theme.md` | Comments/docs still reference v15 semantics (`v15 bench`, `bootinfo` wording) |
| V16-010 | Medium | `.github/workflows/ci.yml` | CI builds v15.126.1 with Python 3.10/Node 18/MariaDB 10.6 — cannot validate v16; update to v16.62.2, Python 3.14, Node 24, MariaDB 11.8 |
| V16-011 | Low | `.github/workflows/linter.yml` | Python 3.10 linter runtime; pip-audit runs against v15 marker environment |
| V16-012 | Medium | `tests/desk/list-settings.test.cjs`, `desk.test.cjs`, `browser-layout.test.cjs` | Node test fixtures encode v15 DOM/globals (`#toolbar-user`, `total_fields` slice, v15 flex CSS comments) — will fail/falsely pass against new bundle |
| V16-013 | Informational | `workspace_theme.json` (`sort_field: "modified"`) | v16 default list sort changed `modified`→`creation`; explicit value remains valid — keep, document |
| V16-014 | Informational | `hooks.py` (`after_migrate`, `after_install`, `extend_bootinfo`) | All three mechanisms still present in v16 (source-verified) — no change needed |
| V16-015 | Informational | `workspace_theme.py` `order_by=None`, `frappe.db.set_value(dict)`, `after_commit.add`, `has_permission(throw=)`, `whitelist(methods=)` | All verified present with compatible semantics in v16 (source-verified) |
| V16-016 | Medium | `business_theme/translations/ar.csv` (+ JS strings) | New/changed user-facing strings after the v16 refactor must carry Arabic translations (RTL promise) |
| V16-017 | Low | `pyproject.toml` ruff `target-version="py310"` | Bump to `py314` to match v16 runtime and Frappe’s own ruff config |
| V16-018 | Informational | `patches.txt` | Empty; **no** v15→v16 DB patches required for this app (schema unchanged). Document the absence deliberately |
| V16-019 | Informational | `README.md` support/claims | Docs claim "v15.126.1 only"; must be rewritten to v16 contract + runtime caveats |
| V16-020 | Medium | `business_theme/public/css/business_theme.bundle.css` (`.standard-sidebar-item.selected`) | v16 marks the current sidebar item with `active-sidebar` (`sidebar.scss` lines 169/373/552; `highlight_active_item()` in `sidebar.js`); `selected` is unused in v16 — the app's active-item accent never renders |

No issue is classified Critical other than V16-001: the app’s DocType, hooks and server
code paths are structurally unchanged between v15 and v16.

---

## B. Detailed findings

### V16-001 — Framework/runtime pin blocks installation (Critical)

- **File:** `pyproject.toml` (`[project].requires-python`, `[tool.bench.frappe-dependencies]`, `[tool.ruff].target-version`)
- **Current:** `requires-python = ">=3.10"`, `frappe = ">=15.126.1,<16.0.0"`, ruff `py310`.
- **v16 incompatibility:** Frappe v16 declares `requires-python = ">=3.14,<3.15"` and
  ships v16.62.2 as a Python-3.14-only release. The declared pin **excludes** every v16
  release, so `bench get-app`/`pip install -e .` resolution for the declared target fails
  and the app would remain pinned to an EOL framework line.
- **Reference:** Frappe `pyproject.toml` @ version-16 (source-verified); migration wiki
  ("Python 3.14+"); v16.62.2 tag metadata.
- **Recommended:** `requires-python = ">=3.14,<3.15"`; `frappe = ">=16.62.2,<17.0.0"`;
  ruff `target-version = "py314"`. Keep `tinycss2>=1.4,<2` (parser only, framework-agnostic).
- **Side effects:** none for app code; local dev must use Python 3.14.
- **Testing:** `pip install -e .` in a v16 bench (staging); CI build; `ruff check` on 3.14.

### V16-002 — Sidebar theme targets a removed class (High)

- **Files:** `business_theme/public/css/business_theme.bundle.css` (`.desk-sidebar` ×~14),
  `business_theme/theme.py` (`_TARGETS`, comment), `business_theme/business_theme/doctype/workspace_theme/workspace_theme.py` (no direct refs), docs.
- **Current:** styles `.bt-desk .desk-sidebar`, `[data-bt-sidebar="…"] .desk-sidebar`, and
  the sanitizer maps the editor selector `.desk-sidebar` → `.desk-sidebar` ("expand to the
  actual v15 components").
- **v16 incompatibility:** v16 renders the Desk navigation panel as
  `.body-sidebar-container > .body-sidebar` (`sidebar.html` @ v16.62.2); grep for the
  literal class `desk-sidebar` returns **0 hits** in v16 SCSS/JS except a
  `desk-sidebar-bg` CSS custom property, which is not a class hook for these rules.
  `.standard-sidebar-item` **is** still used (`sidebar_item.html`). The Cairo font, widget,
  page-head, navbar and preview-bar selectors are unaffected.
- **Reference:** `frappe/public/js/frappe/ui/sidebar/sidebar.html` and `sidebar.scss`,
  `sidebar.js` @ v16.62.2 (source-verified).
- **Recommended:** rename all `.desk-sidebar` stylesheet selectors to `.body-sidebar`;
  update `_TARGETS` so the editor selector `.desk-sidebar` expands to `.body-sidebar`
  (keep the legacy editor keyword so saved themes remain valid); refresh the "v15
  components" comment.
- **Side effects:** saved themes keep working — the custom-CSS contract is unchanged at
  the editor level; only the emitted selector changes. Visual regression: users see
  their sidebar styling again (it was silently inert).
- **Testing:** Node/browser CSS checks; visual smoke on staging Desk in all four sidebar
  styles + density variants, LTR and RTL.

### V16-003 — Language switch targets a removed element/menu (High)

- **File:** `business_theme/public/js/business_theme.bundle.js` (`add_language_switch`),
  `tests/desk/desk.test.cjs` (asserts `#toolbar-user`), `README.md`, `docs/workspace-theme.md`.
- **Current:** waits for `toolbar_setup`, finds `#toolbar-user`, prepends a
  `.dropdown-item` button toggling `User.language` between `en` and `ar`, reloads.
- **v16 incompatibility:** `#toolbar-user` does not exist in v16 (code search: 0 hits).
  v16 shows the user menu from the sidebar’s `.sidebar-user-button` (inside
  `.dropdown-navbar-user`) and, on the desktop dock, from the avatar; both are built by
  `frappe.ui.Sidebar#create_user_menu` from `user_menu_options()` (a plain array, consumed
  by `frappe.ui.Dropdown`/`MenuTree`). `toolbar_setup` still fires, but its target is gone.
- **Reference:** `frappe/public/js/frappe/ui/sidebar/sidebar.js` and `sidebar.html`
  (`dropdown-navbar-user`, `sidebar-user-button`, `user_menu_options()`),
  `frappe/public/js/frappe/ui/components/menu.js` (item shape `{label, icon, onclick,
  condition}`), `dock.js` (`this.sidebar.create_user_menu(...)`) @ v16.62.2
  (source-verified).
- **Recommended:** inject the language toggle as an extra user-menu entry by wrapping
  `frappe.ui.Sidebar.prototype.user_menu_options` **before** the sidebar is constructed
  (bundle ships at Desk boot; install with the same retry/guard pattern used by the list
  adapter, on script load + `DOMContentLoaded` + `app_ready`). The entry mirrors the old
  behavior: `languages` icon, label "Switch to Arabic"/"Switch to English", `onclick` →
  same dirty-form guard (`frappe.get_route()[0]==="Form" && window.cur_frm?.is_dirty()`)
  → `frappe.client.set_value` → `location.reload()`. Keep the dirty-form guard and the
  `User.language` mechanism unchanged.
- **Side effects:** menu appears once per menu open; `condition` optional. No change to
  persisted data. If the sidebar class is not present yet when the wrapper installs, retry
  logic prevents a hard failure; the switch simply never exists (same degradation as today
  on v15 if the toolbar element was missing).
- **Testing:** Node test with a mocked `frappe.ui.Sidebar` prototype; manual staging check:
  open user menu in English and Arabic, click toggle, confirm `User.language` flips and
  Desk reloads; confirm dirty form blocks the switch.

### V16-004 — `total_fields` no longer exists; native cap is 50 (High)

- **Files:** `business_theme/list_settings.py`, `test_list_settings.py`,
  `business_theme/public/js/business_theme_list.bundle.js` (`setup_columns` wrap, Tag +1),
  `tests/desk/list-settings.test.cjs`, `hooks.py` (unchanged call site), `README.md`.
- **Current:** `after_migrate`/`after_install` widen the `total_fields` Select of the
  native `List View Settings` DocType to 4–40 via a Property Setter; the list adapter adds
  +1 to `total_fields` around `setup_columns` so the hidden Tag column doesn’t consume a
  slot.
- **v16 incompatibility:** v16.62.2 `list_view_settings.json` **removed** the
  `total_fields` DocField entirely (field_order no longer contains it). Both
  `list_view.js` and `list_settings.js` now cap columns with `max_number_of_fields = 50`,
  and splice the hidden Tag column **after** slicing (source: `setup_columns`, comment
  "2nd column: tag - normally hidden doesn't count towards total_fields", line 749).
  `get_field("total_fields")` therefore returns `None` in v16: the Property Setter writer
  early-returns (harmless), but the shipped integration tests would fail, the +1 bump is
  dead weight (`setup_columns` ignores `total_fields`), and users get **more** than 40
  columns out of the box.
- **Reference:** `list_view_settings.json`, `list_view.js`, `list_settings.js` @ v16.62.2
  (all source-verified).
- **Recommended (feature preserved, mechanism replaced by the supported v16 behavior):**
  - `extend_list_field_options()`: keep the function and its hooks; detect the missing
    field and no-op with an explicit `frappe.logger`/comment noting v16’s native 50 cap.
    Keep the Property Setter logic untouched for any site still on v15 during transition.
  - List adapter: delete the `total_fields` read/slice logic (native slicing already
    excludes the Tag column).
  - Tests: assert the v16 contract (no-op, no Property Setter created, no exception).
- **Side effects:** Desk users may now select up to 50 list columns — a superset of the
  previous 40. Existing v15-era `List View Settings` documents keep their (inert)
  `total_fields` values in the DB; the DocType column itself is not dropped by bench
  migrate. **Stored Property Setters on `total_fields` from v15 remain in the database —
  do not delete them without approval; they are inert in v16.** (See `V16_KNOWN_ISSUES.md`.)
- **Testing:** Python integration tests on staging (module import + no-op), Node tests,
  manual: open List Settings on a DocType, select ≥20 columns, verify render.

### V16-005 — `toggle_tags` patch is dead code (Medium)

- **File:** `business_theme_list.bundle.js` (`proto.toggle_tags` wrapper).
- **Current:** wraps `ListView.prototype.toggle_tags` to re-apply widths after tag toggles.
- **v16 incompatibility:** no `toggle_tags` symbol anywhere in v16 (code search: total 0).
  `tags_shown` is now assigned inside `refresh_columns` (v16 list_view.js lines ~622,
  ~2609) and tag visibility is applied at render time.
- **Reference:** code search `toggle_tags` @ v16.62.2 → 0 hits (source-verified).
- **Recommended:** remove the wrapper (guarded, but misleading); width re-application on
  settings change flows through the existing `refresh_columns`/`setup_columns` wrappers.
- **Side effects:** none — the wrapper never executed on v16.
- **Testing:** Node tests updated accordingly.

### V16-006 — Competing resize implementations (Medium)

- **Files:** `business_theme_list.bundle.js` (`add_handles`, `set_width`, localStorage
  `business_theme:list_widths:*`), `business_theme.bundle.css` (`.bt-column-resize*`),
  `tests/desk/*`, `README.md` (feature description).
- **Current:** app renders its own `.bt-column-resize` span per header cell: drag,
  arrow-key, dblclick/Home reset, 80–800px clamp, per-user/per-host localStorage.
- **v16 incompatibility:** v16 renders **native** handles
  (`.list-col-resize-handle` inside `.list-row-col[data-fieldname]`): drag via
  `mousedown/mousemove/mouseup` on document namespaced `list-col-resize`, RTL-aware,
  50–400px clamp, `column_max_widths` state, `apply_column_widths()`, and persistence of
  `width` into `List View Settings.fields[].width` (saved via
  `frappe.desk.doctype.list_view_settings.list_view_settings.save_listview_settings`) or
  into the custom column layout when one is active. Two handle systems on the same cells
  would stack visually and fight over inline `width/flex` styles (native sets inline
  styles; the app sets CSS-var + nth-child flex rules).
- **Reference:** `list_view.js` `setup_column_resize()`, `save_column_width()`,
  `capture_column_widths_from_dom()`, `apply_column_widths()` @ v16.62.2
  (source-verified).
- **Recommended (preserve the user-facing capability, adopt the native mechanism):**
  - Delete the parallel handle/localStorage code path.
  - Keep the horizontal-scroll container (`bt-scrollable-list`, min-width CSS) — still
    valuable and orthogonal.
  - Add a **keyboard-accessibility enhancement** onto the native handles: after each
    `render_header`, tag native handles with `tabindex=0`, `role="separator"`,
    `aria-orientation="vertical"`, `aria-label`, and implement `ArrowLeft/Right` (10/40px
    with Shift), `Home`/double-click reset (delete `column_max_widths[fieldname]`, clear
    inline width, persist via `save_column_width`). This preserves (and exceeds) the
    keyboard support the app promised, on top of the supported v16 mechanism.
- **Side effects:** width persistence changes from per-user localStorage to the shared
  per-doctype `List View Settings` (the v16 native semantic, and consistent with how
  column choices are already shared). Documented as a breaking change in the changelog.
  Reset is now per column width, not a wipe of every stored width.
- **Testing:** Node tests for the enhancement; staging: drag, keyboard arrows, Home/dblclick
  reset, verify persistence across reload; RTL layout check.

### V16-007 — Deprecated test base class (Medium)

- **Files:** `test_workspace_theme.py`, `test_list_settings.py`.
- **Current:** `from frappe.tests.utils import FrappeTestCase`.
- **v16 incompatibility:** wiki + source: `FrappeTestCase` deprecated; use
  `IntegrationTestCase` (or `UnitTestCase`) from `frappe.tests`.
- **Reference:** `frappe/tests/__init__.py` @ version-16 (`IntegrationTestCase`,
  `UnitTestCase`, `global_test_dependencies=["User"]`) — source-verified.
- **Recommended:** `from frappe.tests import IntegrationTestCase`; class bases updated.
  No assertion changes.
- **Side effects:** v16 integration tests still require a live site with test config;
  behavior identical for this app (DB-backed tests).
- **Testing:** `bench --site <site> run-tests --app business_theme` on staging.

### V16-008 — `frappe.cache()` call syntax deprecated (Low)

- **File:** `workspace_theme.py` (`frappe.cache().delete_key`, `frappe.cache().get_value`,
  `frappe.cache().set_value`), `test_workspace_theme.py` (same).
- **v16 incompatibility:** `RedisWrapper.__call__` emits
  `DeprecationWarning("`frappe.cache()` is deprecated, use `frappe.cache` instead.")` and
  is slated for removal in v17 (source comment: "WARNING: Added for backward
  compatibility").
- **Recommended:** `frappe.cache.delete_key(...)` / `.get_value(...)` / `.set_value(...)`
  (property, no call). Functional semantics identical in v16.
- **Side effects:** none in v16; silences v17 breakage later.
- **Testing:** staging integration tests; local syntax/lint only here.

### V16-009 — Stale v15 references in comments/docs (Low)

- **Files:** `workspace_theme.py` (bootinfo comment), `README.md`, `docs/workspace-theme.md`,
  `browser-layout.test.cjs` header.
- **Recommended:** rewrite to v16 semantics. Docs updated in the same change set.

### V16-010 — CI cannot build/test the v16 baseline (Medium)

- **File:** `.github/workflows/ci.yml` (and `linter.yml`).
- **Current:** `bench init --frappe-branch v15.126.1`, Python 3.10, Node 18, MariaDB 10.6,
  actions/checkout@v3 etc.
- **v16 incompatibility:** v16 needs Python 3.14/Node 24; upstream CI uses MariaDB 11.8 /
  Postgres 18 (`_base-server-tests.yml` @ version-16). Current CI would either fail to
  resolve `frappe>=16` or, worse, green-light a v15-only build while claiming v16 support.
- **Recommended:** `v16.62.2`, Python 3.14, Node 24, `mariadb:11.8` health-cmd
  (`healthcheck.sh --connect --innodb_initialized`), `skip-ssl` client cnf retained, Node
  desk tests unchanged (`npm ci && npm test`), bench build for the app.
- **Side effects:** none beyond CI minutes.
- **Testing:** CI run on this branch (this workspace cannot run bench locally).

### V16-011 — Linter workflow runtime (Low)

- Python 3.10 → 3.14; keep pre-commit + semgrep + pip-audit; no rule removals.

### V16-012 — Node test fixtures encode v15 contracts (Medium)

- **Files:** `tests/desk/list-settings.test.cjs` (expects `observedLimit === 5` for
  `total_fields:"4"`, `toggle_tags` symbol, `#toolbar-user`-era markup),
  `desk.test.cjs` (`#toolbar-user` fixture + assertions),
  `browser-layout.test.cjs` ("Frappe 15.126.1" header, v15 flex fixture).
- **Recommended:** rewrite fixtures to the v16 contract (native-handle enhancement tests,
  `user_menu_options` injection test, refreshed header comments/markup). Keep Chromium test
  opt-in via `CHROMIUM_PATH`; do not delete it.
- **Side effects:** Node tests gain coverage of the new wrap path.
- **Testing:** `cd tests/desk && npm ci && npm test` (runs here — see V16_TEST_REPORT.md).

### V16-013 — DocType `sort_field: "modified"` vs new default (Informational)

Explicit and still legal in v16 (default for lists silently changed to `creation`, but an
explicit property is unaffected). **Keep as-is** to preserve behavior; note for reviewers.

### V16-014 — Hooks still valid in v16 (Informational)

`after_migrate`, `after_install`, `extend_bootinfo` all source-verified in v16
(`sessions.py`, `hooks` resolution). No change.

### V16-015 — Verified-compatible API surface (Informational)

`frappe.db.after_commit.add(fn)` (`CallbackManager` present @ v16.62.2),
`frappe.has_permission(..., throw=True)` (no `raise_exception` arg used — compatible),
`@frappe.whitelist(methods=[...])`, `frappe.db.set_value(doctype, filters, dict)` (dict
`field` supported by `_get_update_dict`), `frappe.db.get_value(..., order_by=None)`
(falsy → no ORDER BY), `frappe.UniqueValidationError`, `frappe.permissions.is_system_user`,
`frappe.db.count`. No ORM-ordering sensitivities (single-row default lookup).

### V16-016 — Arabic translations for new strings (Medium, completeness)

New strings introduced by the refactor (e.g. enhanced-handle labels) must be translated in
`ar.csv`; the app’s RTL promise and the existing test
`test_arabic_labels_and_messages_are_available` make this non-optional.

### V16-017 — Ruff `target-version` (Low)

`py310` → `py314`; keeps `UP` rules honest against v16 syntax.

### V16-018 — No DB patches required (Informational)

`patches.txt` ships empty sections in v15 and stays empty for v16: the schema is
unchanged (`Workspace Theme` DocType identical), and bench migrate applies DocType JSON
changes automatically. The `total_fields` removal is upstream’s, not ours. **Recorded
deliberately so the absence of a patch is a decision, not an omission.**

### V16-019 — Documentation/support claims (Informational)

README/docs claim v15-only support and v15 install steps; rewrite for v16.62.2 with
staging-first guidance, and record the runtime-validation gap honestly.

### V16-020 — Active sidebar item class renamed (Medium)

- **File:** `business_theme/public/css/business_theme.bundle.css` (`.standard-sidebar-item.selected`).
- **v16 incompatibility:** v16 styles and marks the current item with `active-sidebar`
  (`sidebar.scss` @ v16.62.2: `&.active-sidebar .item-anchor`, `.active-sidebar` at line
  552; `sidebar.js` `highlight_active_item()` adds `active-sidebar`). The class
  `selected` is not emitted by v16, so the primary-color accent on the active item never
  renders.
- **Recommended:** selector becomes `.bt-desk .body-sidebar .standard-sidebar-item.active-sidebar`.
- **Side effects:** none; purely additive visual correctness.
- **Testing:** staging smoke — navigate between Desk pages, confirm accent follows the
  active item (LTR and RTL).

---

## C. Verified non-issues (checked, no change required)

- Bootinfo extension: `extend_bootinfo` hooks are still invoked in v16
  `sessions.py::get()` and `frappe.cache.hget/hset("bootinfo", user)` still exists — the
  app’s boot contract survives.
- `.widget`, `.widget-title`, `.page-head`, `.navbar`, `.btn.btn-primary`,
  `.list-row*`, `.tag-col`, `.list-col-resize-handle`, `.standard-sidebar-item` —
  all present in v16 (source-verified).
- `frappe.db.set_value` on a **non-single** DocType with dict payload — supported.
- `default_slot` unique index — unchanged semantics; no data migration.
- `extend_bootinfo` + `is_system_user()` gate — permission model unchanged.
- tinycss2 sanitizer — pure Python, framework-agnostic; unchanged.
- No ERPNext coupling anywhere in the repo.

---

## D. Prioritized migration checklist

| # | Step | IDs addressed |
|---|---|---|
| 1 | Re-pin Python/Frappe/ruff; bump package metadata | V16-001, V16-017 |
| 2 | Sidebar selectors `.desk-sidebar`→`.body-sidebar` in CSS + `_TARGETS`; `.selected`→`.active-sidebar` | V16-002, V16-020 |
| 3 | User-menu language switch via `user_menu_options()` injection (+ retry/guard) | V16-003 |
| 4 | `total_fields` extension → guarded no-op on v16; list adapter cleanup | V16-004, V16-005 |
| 5 | List resize → native handle enhancement (kbd/aria/Home/dblclick reset) | V16-006 |
| 6 | `FrappeTestCase`→`IntegrationTestCase`; `frappe.cache()`→`frappe.cache` | V16-007, V16-008 |
| 7 | Node fixtures rewritten to v16 contract; ar.csv strings added | V16-012, V16-016 |
| 8 | CI (ci.yml + linter.yml) to v16.62.2/Py3.14/Node 24/MariaDB 11.8 | V16-010, V16-011 |
| 9 | Docs, README, changelog, known issues | V16-009, V16-019 |
| 10 | Staging validation matrix (build, tests, desk smoke, RTL, permissions) | V16-020, all |

See `V16_MIGRATION_PLAN.md` for tasks, owners, risks and rollback per step.

---

## E. Post-`2.0.1` hardening deltas (2026-12-21)

What changed relative to the state described in §§A–D and relative to tag `v2.0.1` (`business_theme/__init__.py` still declares `__version__ = "2.0.1"` because this hardening is unreleased). Current source of truth is the working tree and [README — Current unreleased hardening](README.md#current-unreleased-hardening-2026-12-21-after-201).

| Original ID | State in the post-`2.0.1` unreleased tree (2026-12-21) | Verification on 2026-12-21 |
|---|---|---|
| V16-001 / V16-017 | Pins unchanged from migration target: `requires-python = ">=3.14,<3.15"`, `frappe = ">=16.62.2,<17.0.0"` in `pyproject.toml` and ruff `py314` (tabs, line-length 110). `tinycss2` dependency is `>=1.4,<2`. Python code stays parseable under Python 3.11 (`check-ast` in pre-commit passes on Python 3.11.2). | `pyproject.toml` parsed by pre-commit `check-toml`; `ruff check .` and `ruff format --check .` pass under both `0.14.14` (`/tmp/bt-pydeps/bin/ruff`) and `0.17.6` (pre-commit). |
| V16-002 / V16-020 | `.body-sidebar` and `.active-sidebar` mappings unchanged. `_TARGETS` maps `.desk-sidebar` → `.body-sidebar`, `.standard-sidebar-item` → `.body-sidebar .standard-sidebar-item`, `.widget-title` → `.widget .widget-head .widget-label .widget-title`; emitted rules prefixed with `body.bt-desk`. | **8 `test_theme.py` tests pass** (measured individually: `Ran 8 tests`; allowlist + rejection matrix — part of 27/27 across 4 files in `tests/unit`). |
| V16-003 | User-menu entry is still injected idempotently via `user_menu_options()` wrap right before `Logout`, with the dirty-form guard (`Form` route + `cur_frm.is_dirty()`). **Changed since v2.0.0:** saving language no longer calls `frappe.client.set_value` (which let callers pass doc/user names and runs full User save/ORM hooks); it calls the narrow RPC **`business_theme.user_settings.set_user_language`** (`business_theme/user_settings.py`, `@frappe.whitelist(methods=["POST"])`, signature has only `language`). Rejects Guest (`frappe.PermissionError`), blank/non-string/disabled language (`frappe.db.exists("Language", {"name": ..., "enabled": 1})` → `frappe.ValidationError`); writes own `User.language` via `frappe.db.set_value("User", frappe.session.user, "language", language)` and calls `frappe.clear_cache(user=frappe.session.user)` (which calls `clear_user_cache(user)` → `frappe.cache.hdel_names(user_cache_keys, user)` — `hdel` on field `user` in hashes `bootinfo`, `lang`, etc., plus `user:<user>` keys — never deleting the whole site `bootinfo` hash or sessions). Client calls `frappe.xcall(..., {language: ...})`, reloads once on success, shows `The interface language could not be updated.` and never reloads on failure. | 4 `test_user_settings.py` tests pass; language-switch flows in `desk.test.cjs` pass. |
| V16-004 / V16-014 | `business_theme/list_settings.py`, `test_list_settings.py` and the `after_migrate`/`after_install` hook entries (`extend_list_field_options`) are **deleted** (v15 back-compat path removed too — app targets Frappe v16 only now). Frappe's own `after_install`/`after_migrate` hooks still exist upstream; Business Theme simply registers none of its own for `List View Settings`. Native `max_number_of_fields = 50` applies (Tag column spliced after slicing). `Workspace Manager` is never seeded or referenced by Business Theme permissions (`workspace_theme.json` lists `System Manager` only; Frappe's own `Domain`/`Workspace`/`Dock` DocTypes cause `make_module_and_roles` to create the `Workspace Manager` role). | Source/pin checks in Node tests; `test_list_settings.py` and `list_settings.py` confirmed absent. |
| V16-005 / V16-006 | LJS v4 (`business_theme_list.bundle.js`, `version: "4"`) wraps **only** `ListView.prototype.render_header` (marked `__bt_wrapped` on the function and `__business_theme_list` on prototype so subclass/double-load is idempotent). Wraps for `setup_columns` and `refresh_columns` are **removed**; `bt-scrollable-list` class, `--bt-list-min-width` inline style and `.bt-scrollable-list` CSS are **removed**; `view.fields`, `view.columns`, `tags_shown` are never touched, and `.result` is never given `role`, `tabindex` or `aria-label`. Enhances only native `.list-col-resize-handle` inside `.list-row-col` with valid `data-fieldname` ≠ `"undefined"` (skips `.tag-col` and `col.type === "Tag"`). Native Frappe renders handles under `can_resize` (`list_view.js:1470–1472`): `layout = view.list_filter?.get_active_layout()` (returns `null` on default layout `active_layout_name` falsy/`"default_layout"`) → `can_resize = layout ? list_filter.can_edit_layout(layout) : frappe.user.has_role("System Manager")`; Frappe also checks `can_resize && headerFieldname && col.type !== "Tag"`. `can_edit_layout` requires: for `is_standard` layout → `developer_mode` true; if `layout.for_user` falsy → role `System Manager` or `Administrator`; else `layout.for_user === frappe.session.user`. Persistence delegates to `view.save_column_width(fieldname, width)` (returns `undefined`, not a Promise, in `list_view.js:1120–1170`): on default layout it calls `save_listview_settings` → `List View Settings` `doc.save()` (`System Manager` only in `list_view_settings.json` permissions) + writes `in_list_view` Property Setters on the **listed DocType** (`doc_type = <listed DocType>`, `property = 'in_list_view'`) for DocField entries present in `fields` JSON (`save_column_width` passes `removed_listview_fields: []`), skipping `status_field`/non-DocFields via `if not field or field.fieldname == "status_field": return` (`list_view_settings.py:55–69`) — width itself is saved in the `fields` JSON string column of `tabList View Settings` (`List View Settings` is **not** a Single DocType; `name = <listed DocType>`); on non-default active layout it updates that List Filter layout's `columns` via `update_list_filter` (`_can_update_list_filter` server check). Reset (`Home` / double-click) clears `column_max_widths[fn]`, inline `width`/`flex` on matching `.list-row-col` cells, `col.df.width` (where `col.df` exists) and calls `save_column_width(fn, undefined)` — does not call `apply_column_widths()` (Business Theme avoids forcing a reflow Frappe skips when `disable_scrolling`). Keyboard resize/reset skipped when `list_view_settings.disable_scrolling`, `frappe.is_mobile()`, or `view_name` set and `!== "List"`. `LCSS` has only `body.bt-desk .list-col-resize-handle:focus-visible` for handles. | 6 `list-settings.test.cjs` tests pass (no `$`/timers, VM) and 2 Chromium `browser-layout.test.cjs` tests pass against Frappe v16.62.2 `desk.bundle.css` rules embedded in the `.cjs` file — all without `body.bt-desk` in the layout test. |
| V16-007 | `test_workspace_theme.py` uses `from frappe.tests import IntegrationTestCase`. **`test_list_settings.py` is deleted.** | AST/ruff clean; `IntegrationTestCase` body **not executed in sandbox** (no bench/MariaDB/Redis/Python 3.14). |
| V16-008 | Uses `frappe.cache` property (no `frappe.cache()` calls). More importantly, `invalidate_theme()` now calls only `frappe.cache.delete_value(CACHE_KEY)` (`business_theme:active:v1`) and `frappe.publish_realtime("business_theme_changed")` — it never calls `delete_key` on `"bootinfo"`. Only scheduled via `after_commit` on default-affecting changes (`validate()` demotes others only when newly promoted). `_active_theme()` checks revision `(name, str(modified))` via a light `name`/`modified` query first and loads `PRESENTATION_FIELDS` only on cache miss. `extend_bootinfo` guards `is_system_user()` and on any exception from `_active_theme()` logs a guarded warning and serves `compile_theme({})`. `after_commit` callbacks run after real commit and are discarded on rollback (verified in `frappe` source, not yet run on a live DB here). | 6 `test_workspace_theme_offline.py` tests pass offline (stubbed `frappe`); `test_workspace_theme.py` written for real bench but **unexecuted here**. |
| V16-012 | `tests/desk` has 8 `.cjs` files, **41 tests**: 32 non-Chromium tests (run in all runs, no `$` needed for LJS tests) and 9 Playwright Chromium tests (`skip: !process.env.CHROMIUM_PATH` in `browser-layout` (2), `cross-app-design` (1), `design-system` (1), `sections-scrollbars` (3), `surfaces` (2)). Fixtures embed native CSS verbatim in-file (no `/tmp` reads); `esbuild` bundling (`^0.25.12`) and `linkedom` (`0.18.15`, bumped from `0.18.12` to clear npm audit advisories) are in `tests/desk/package.json`/`package-lock.json` (`npm ci` works; `npm audit` = 0 vulnerabilities). | Measured 2026-12-21: **41 pass / 0 fail / 0 skipped** with `CHROMIUM_PATH` set; **32 pass / 9 skipped** without `CHROMIUM_PATH`. |
| V16-016 | `business_theme/translations/ar.csv` now has **52** entries (was **47** at both tag `v2.0.0` and tag `v2.0.1`; unique msgids, 2 non-empty columns, codepoint-sorted, LF only with trailing LF, no header — 6 added msgids including the 2 new CSS errors, 3 `user_settings` validation messages and `Status`; 1 removed `Scrollable list results`), covering every literal `_()`/`__()` string in non-test Python/JS plus DocType name/module/field labels & descriptions/select options and app title — including new messages (`Custom CSS has unbalanced braces or an unclosed comment (line {0}).`, `Custom CSS is too deeply nested (line {0}).`, `Sign in to switch interface language.`, `Language code must be a non-empty string.`, `The selected language is not enabled or does not exist.`, `Status`); `Scrollable list results` removed (unreferenced after removing `role="region"` on `.result`). **Workspace Theme field descriptions in `workspace_theme.json` were left untouched** even where English phrasing could otherwise have been edited for conciseness. | 52-row script audit matched referenced keys; bench `get_translations_from_csv("ar", "business_theme")` check is written into `test_workspace_theme.py` (unexecuted in sandbox). |
| V16-018 | `business_theme/patches.txt` still has empty `[pre_model_sync]` / `[post_model_sync]` sections (comments only) and `Workspace Theme` DocType JSON schema is unchanged (`default_slot` etc. as before). App-specific list settings hook removal requires no migration patch because it only ever no-op'd on v16 and never touched DB there. | `check-yaml`/`check-toml`/pre-commit pass; file content checked. |
| CI / lint (V16-010 / V16-011 post-hardening) | `ci.yml`: push to `main` & `develop`, `pull_request`, `permissions: contents: read`, concurrency group `ci-business_theme-${{ github.ref }}`; `Run offline Python unit tests` does `pip install "tinycss2>=1.4,<2"` then `python -m unittest discover -s tests/unit -v` (`tests/unit` is outside the installed `business_theme` package so bench's `run-tests --app business_theme` wouldn't run it — CI runs it explicitly offline before bench init); `Test Desk interactions` runs `npm ci` in `tests/desk`, finds Chrome/Chromium binary into `CHROMIUM_PATH` (hard error if missing so Chromium tests can't silently skip in CI) and runs `npm test`. Bench job (`Python 3.14`, Node `24`, `mariadb:11.8`, `bench init --frappe-branch v16.62.2`, `install-app business_theme`, `bench build`, `run-tests --app business_theme` on `test_site`) kept — **note its `bench get-app` step** is `bench get-app business_theme $GITHUB_WORKSPACE` (pre-existing CI style), unexecuted here because CI was never run from this workspace. `linter.yml`: removed `if: github.event_name == 'pull_request'` so `workflow_dispatch` runs the linter job too; `actions/cache@v4` for `deps-vulnerable-check`; `permissions: contents: read` kept. | `check-yaml` in pre-commit passed on both YAML files; workflows were **not** executed on GitHub (no commits or pushes made per task rules). |
| Insights hook (added in tag `v2.0.1` (`2026-12-13`), hardened post-tag-`v2.0.1` (`2026-12-21`)) | `business_theme/insights_theme.py` `attach_insights_theme(request=None, response=None)` wraps everything in `try/except Exception` with guarded `frappe.logger("business_theme").warning(...)` fallback (logging failure itself swallowed) so it **never raises**. Honors `conf.business_theme_insights` (`conf.get("business_theme_insights", True)` — default `True`, falsy/`false` disables) and `conf.insights_path` (`raw_path = conf.get("insights_path") or "insights"` → falsy config values fall back to `"insights"`; truthy non-string `raw_path` returns early; string `path = raw_path.strip().strip("/") or "insights"` — strips surrounding whitespace and `/`, empty result → `"insights"`; `insights_path: "/"` also falls back to `"insights"` because stripped path is empty!). Matches `GET` (`method == "GET"`) path exactly equal to `/{path}` or starting with `/{path}/` (e.g. default `/insights`, `/insights/` and `/insights/<anything>`, never `/insights-other`), `status_code == 200`, `mimetype == "text/html"`, falsy `is_streamed` and `direct_passthrough`, falsy `Content-Encoding` (checked as `"Content-Encoding"` or `"content-encoding"`), `response.get_data()` returning `bytes` containing all 3 markers `b"/assets/insights/frontend/"`, `b'id="app"'`, `b'id="modals"'`, **not** containing `b"bt-insights-theme"`, and matching both regexes `rb"<html(?=[\s>])"` and `rb"</head\s*>"` (both `re.IGNORECASE` — byte offsets not shifted). Replaces first `<html` match with `m.group(0) + b' data-bt-insights="1"'` (keeps original `<html`/`<HTML` casing and attributes like `lang="en"`) and inserts `<link id="bt-insights-theme" rel="stylesheet" href="/assets/business_theme/css/insights_theme.css?v=<sha256[:12] of public/css/insights_theme.css bytes at module import>">` right before first `</head\s*>` match (exact match text kept). Sets `Content-Length` to exact new byte length (`str(len(out))`), deletes `ETag` and `Content-MD5` if present, never touches CSP or `Set-Cookie`. | **9 `test_insights_theme.py` tests pass** (measured individually: `Ran 9 tests`; `test_insights_theme.py` grew from 4 tests at tag `v2.0.1` to 9 here — part of 27/27 in `tests/unit`; no `werkzeug` needed in unit tests — plain dict headers used). Live Insights server **not** tested here. |
| SIRAJ (post-`2.0.1`) | Label-based icons in `siraj_elevate.bundle.js` (patterns `"geograph"`/`"الجغراف"`, `"relationship"`/`"علاق"`, `"structure"`/`"هيكل"`/`"هياكل"` matched via `normalized.includes(pattern)` on lowercased collapsed-whitespace label text — **not** button index), gated on `on_siraj_page()` (`Array.isArray(frappe.get_route()) && route[0] === "siraj-explorer"` inside `try/catch`) AND `${SCOPE} .sx-tabs` (`SCOPE` = `.page-container[data-page-route="siraj-explorer"]`) `button` elements, `insertAdjacentHTML("afterbegin", svg)` (`aria-hidden="true"` decorative SVGs) + `data-bt-elevate-icon="1"`, labels never modified. `schedule()` runs at load and on `DOMContentLoaded` (`{ once: true }`), router `change` and `page-change` (`$(document).on` when `$` is function), and calls `try_decorate()` synchronously once then **one coalesced 150 ms `setTimeout`** follow-up (clears prior timer; `typeof setTimeout === "function"` guard; `schedule()` wrapped in `try/catch`; no `setInterval`). SIRAJ CSS stays last section to EOF. | 11 `siraj-elevate.test.cjs` tests pass (11 hand-written `.sx-tabs` fixtures — **live `siraj_research` markup NOT available or tested here**). |
