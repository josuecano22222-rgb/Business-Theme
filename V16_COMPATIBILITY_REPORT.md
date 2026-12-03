# Business Theme — Frappe v16.62.2 Compatibility Report

**Date:** 2026-12-03
**Baseline:** Frappe `v16.62.2` (tag `v16.62.2`, commit `5cd95b920cbf849abe4064a8f83b882d2f9f4ff2`) + `version-16` branch head for cross-checking.
**Scope:** every Python, JS, CSS, JSON, hook, CI and packaging file in this repository (see `MIGRATION_DISCOVERY.md` §4).
**Method:** static inspection of this repo + source-verified reading of Frappe v16.62.2. Nothing here was executed against a live v16 site — see `V16_TEST_REPORT.md` for what was actually run.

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
