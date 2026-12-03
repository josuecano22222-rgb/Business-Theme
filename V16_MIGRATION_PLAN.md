# Business Theme — Frappe v16.62.2 Migration Plan

**Date:** 2026-12-03
**Target:** Frappe `v16.62.2` (commit `5cd95b920cbf849abe4064a8f83b882d2f9f4ff2`), Python `>=3.14,<3.15`, Node 24
**Companion docs:** `MIGRATION_DISCOVERY.md` (inventory), `V16_COMPATIBILITY_REPORT.md` (evidence + classification)
**Rule set:** preserve business logic; refactor onto supported v16 APIs; no Frappe/ERPNext core edits; no destructive DB operations without backup + explicit authorization; keep every change git-traceable.

## Risk legend

- **Low** — mechanical, reversible, covered by Node/lint here.
- **Medium** — behavior changes, needs staging verification.
- **High** — could break the app on site install/migrate; gated on staging success, never first applied in production.
- **Destructive** — would drop/overwrite data. **None planned.** (Emergency rollback uses backups only; see `V16_ROLLBACK_GUIDE.md`.)

## Scope guard

No architectural redesign. No removal of user-facing features; two features are
re-implemented on native v16 mechanisms (resize, column cap) with behavior deltas
documented in `V16_MIGRATION_CHANGELOG.md`.

---

## Work packages

### WP1 — Runtime & dependency re-pin (Low)

| | |
|---|---|
| **Files** | `pyproject.toml` |
| **Tasks** | `requires-python` → `>=3.14,<3.15`; `[tool.bench.frappe-dependencies] frappe` → `>=16.62.2,<17.0.0`; ruff `target-version` → `py314`; comment refresh (tinycss2 rationale). **No** changes to `tinycss2` or build-system. |
| **Dependencies** | none |
| **Risks** | contributors need Python 3.14 locally |
| **Verify** | `pip install -e .` dry-run resolution on staging bench; `ruff check`; package metadata parse (`python -m build` not required) |
| **Rollback** | git revert (pin only, no runtime state) |

### WP2 — Sidebar theme selectors (Medium)

| | |
|---|---|
| **Files** | `business_theme/public/css/business_theme.bundle.css`, `business_theme/theme.py` (`_TARGETS`, comment) |
| **Tasks** | All `.desk-sidebar` selectors → `.body-sidebar`; `.standard-sidebar-item.selected` → `.active-sidebar`; sanitizer `_TARGETS` maps editor selector `.desk-sidebar` → `.body-sidebar` (editor contract unchanged — saved themes keep validating); update "v15 components" comment. |
| **Dependencies** | WP1 |
| **Risks** | visual regressions if v16 marks active item differently than expected — covered by staging smoke (LTR/RTL, all 4 styles) |
| **Verify** | Node CSS checks; staging Desk smoke LTR+RTL |
| **Rollback** | git revert |

### WP3 — User-menu language switch (Medium)

| | |
|---|---|
| **Files** | `business_theme/public/js/business_theme.bundle.js`, `tests/desk/desk.test.cjs`, `ar.csv` (strings exist) |
| **Tasks** | Remove `#toolbar-user`/`toolbar_setup` logic; add guarded wrap of `frappe.ui.Sidebar.prototype.user_menu_options` that appends `{name:"bt-language-switch", label:"Switch to Arabic|English", icon:"languages", onclick:…}`; install on script load, `DOMContentLoaded`, `app_ready`, `router change` (retry pattern mirrors list adapter); aria-safe; keep `frappe.client.set_value` + `location.reload()` flow; keep dirty-form guard. |
| **Dependencies** | WP1 |
| **Risks** | sidebar class defined lazily — mitigated by retry+guards; menu duplication if double-installed — guarded by marker property; icon name must exist in Lucide set ("languages" is a Lucide icon) |
| **Verify** | Node tests with mocked Sidebar prototype; staging: open user menu (LTR+RTL), switch language, dirty-form guard |
| **Rollback** | git revert |

### WP4 — `total_fields` retirement + list adapter cleanup (Medium)

| | |
|---|---|
| **Files** | `business_theme/list_settings.py`, `business_theme/public/js/business_theme_list.bundle.js`, `business_theme/business_theme/doctype/workspace_theme/test_list_settings.py`, `tests/desk/list-settings.test.cjs`, `hooks.py` (no change — call site stays) |
| **Tasks** | `extend_list_field_options()`: detect missing `total_fields` DocField → info-log + return (no Property Setter write); keep v15 code path for transition sites; list adapter: delete `total_fields` read/+1 logic; delete `toggle_tags` wrapper; keep `setup_columns`/`render_header`/`refresh_columns` wraps; Node tests rewritten to v16 contract; Python tests assert no-op semantics and **no Property Setter is created**. |
| **Dependencies** | WP1 |
| **Risks** | none for v16 (function already early-returned); v15 transition sites keep working |
| **Verify** | Python integration tests (staging), Node tests, staging: List Settings select ≥20 fields |
| **Rollback** | git revert; Property Setters untouched (no DB change) |
| **Note** | **Decision recorded:** native v16 cap (50) supersedes the 4–40 extension; user-facing capability is preserved with headroom. Existing v15 Property Setters on `total_fields` are **left in place** (inert in v16; deletion requires explicit approval) |

### WP5 — List column resize → native v16 handles + keyboard enhancement (Medium)

| | |
|---|---|
| **Files** | `business_theme/public/js/business_theme_list.bundle.js`, `business_theme/public/css/business_theme.bundle.css`, `tests/desk/list-settings.test.cjs`, `browser-layout.test.cjs` |
| **Tasks** | Remove custom `.bt-column-resize` creation/localStorage/width CSS-vars; keep `bt-scrollable-list` scroll wrapper and its min-width rule (computed from `column_max_widths` with 240/150 fallbacks); after native `render_header`, enhance native `.list-col-resize-handle` elements: `tabindex=0`, `role="separator"`, `aria-orientation="vertical"`, `aria-label` ("Resize {label} column"), `aria-valuemin/max` (50/400), live `aria-valuenow`; `ArrowLeft/Right` = 10px (40 with Shift) RTL-aware; `Home` or double-click = reset (delete `column_max_widths[f]`, clear inline width/flex on the field's cells, `save_column_width` persistence, `apply_column_widths`); keep `.bt-column-resize` styles **deleted**; keep `.bt-scrollable-list` styles. |
| **Dependencies** | WP4 |
| **Risks** | native handle markup selector changes upstream later — scoped to one `enhance` function, fully guarded; persistence semantics change (localStorage → shared `List View Settings.fields[].width`) — documented |
| **Verify** | Node tests; staging: drag/keyboard/Home/dblclick, reload persistence, RTL |
| **Rollback** | git revert |

### WP6 — Python deprecations (Low)

| | |
|---|---|
| **Files** | `workspace_theme.py`, `test_workspace_theme.py`, `test_list_settings.py` |
| **Tasks** | `from frappe.tests import IntegrationTestCase`; class bases; `frappe.cache()` → `frappe.cache`; comment refresh (`bootinfo` wording); **no assertion edits** beyond base class and cache syntax. |
| **Dependencies** | WP1 |
| **Verify** | staging `run-tests --app business_theme`; `ruff check` here |
| **Rollback** | git revert |

### WP7 — Node test fixtures & translations (Low)

| | |
|---|---|
| **Files** | `tests/desk/*.test.cjs`, `package.json` (unchanged deps), `ar.csv` |
| **Tasks** | Rewrite fixtures to v16 contract; keep Chromium test opt-in; add/verify Arabic strings for every user-visible string the bundles emit (grep-driven); keep `Resize {0} column` (still used). |
| **Dependencies** | WP3–WP5 |
| **Verify** | `npm ci && npm test` (runs in this workspace) |
| **Rollback** | git revert |

### WP8 — CI/workflows (Low)

| | |
|---|---|
| **Files** | `.github/workflows/ci.yml`, `.github/workflows/linter.yml` |
| **Tasks** | `bench init --frappe-branch v16.62.2`; `python-version: '3.14'`; `node-version: 24`; `mariadb:11.8` with `healthcheck.sh --connect --innodb_initialized`; `MARIADB_ROOT_PASSWORD`; actions/checkout@v4 (or newer), setup-python@v5, setup-node@v4; bench build step retained; linter Python 3.14. |
| **Dependencies** | WP1 |
| **Verify** | workflow run on the branch |
| **Rollback** | git revert |

### WP9 — Documentation (Low)

| | |
|---|---|
| **Files** | `README.md`, `docs/workspace-theme.md`, new root docs |
| **Tasks** | v16 install/runtime sections; support matrix; honest verification status; feature docs updated for native resize + 50-cap; troubleshooting; links to the 8 deliverables. |
| **Dependencies** | WP1–WP8 |
| **Rollback** | git revert |

### WP10 — Staging validation matrix (High, rehearsal gate for production)

| # | Check | Pass condition |
|---|---|---|
| 1 | Backup: `bench backup --with-files` on staging clone | restore succeeds into scratch site |
| 2 | `bench get-app business_theme <branch>`; `bench install-app` | clean install, no migration errors |
| 3 | `bench build` | app bundle builds; no esbuild errors |
| 4 | `bench --site staging run-tests --app business_theme` | all tests green |
| 5 | Desk smoke: theme applies; 4 sidebar styles × 2 densities × LTR/RTL | visual + no console errors |
| 6 | Language switch (English→Arabic→English) | menu flips, reload, dirty-form guard works |
| 7 | List view: ≥20 columns, resize (drag/keys), Home reset, persistence | widths survive reload; no doubled handles |
| 8 | `Workspace Theme` CRUD + default promotion + preview bar + realtime refresh | default uniqueness enforced; preview isolated |
| 9 | Permissions: Workspace Manager role reads theme but cannot preview/save; Guest sees login only | matches v15 behavior contract |
| 10 | `bench migrate` idempotency (run twice) | second run no-ops; Property Setter untouched |
| 11 | Arabic smoke incl. `ar.csv` strings | no untranslated new strings visible |

**Production gate:** production migration proceeds only after WP10 passes on staging **and**
the user explicitly authorizes the production deploy window with verified backups. The
agent does not run production migrations or deployments without that authorization.

---

## Approval note (per engagement rules)

High-risk **production** operations (WP10 row 1 backup restore rehearsal against
production-like data, `bench migrate` on production, deploy, rollback execution) require
explicit user authorization at execution time and are not performed by this plan.
All code changes in WP1–WP9 are non-destructive, git-traceable, and reversible —
they are executed in this branch.

## Sequencing

```
WP1 ─┬─ WP2 ─ WP3 ─ WP4 ─ WP5 ─┬─ WP7 ─ WP8 ─ WP9
     └─ WP6 ───────────────────┘
                                      WP10 (staging; approval required for prod)
```

## Global risks & mitigations

| Risk | Likelihood | Mitigation |
|---|---|---|
| v16 Desk markup drift vs source snapshot (asset build differences) | Medium | staging smoke catches; selectors centralized (WP2/WP5) |
| Frappe v16.62.x patch changes APIs | Low | pin floor 16.62.2; CI rebuild on patches |
| Shared vs per-user width persistence surprises users | Medium | changelog + known issues; migration note in README |
| Users on v15 with the app installed | Low | extension still works there during transition; CI matrix is v16-only by design |
| Arabic strings missed | Low | grep-driven ar.csv check in WP7 |
| Tests pass here but fail on 3.14/live DB | Medium | staging WP10 is the authority for release claims |

## Definition of done for this migration change set

1. WP1–WP9 merged on the branch; CI green (or explicitly documented failures).
2. WP10 executed and signed off, or honestly marked not-run in `V16_TEST_REPORT.md`.
3. All 8 root deliverables present and mutually consistent.
4. `git status` clean; history linear on the branch; nothing unpushed.
