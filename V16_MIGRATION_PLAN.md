# Business Theme — Frappe v16.62.2 Migration Plan

**Date:** 2026-12-03
**Target:** Frappe `v16.62.2` (commit `5cd95b920cbf849abe4064a8f83b882d2f9f4ff2`), Python `>=3.14,<3.15`, Node 24
**Companion docs:** `MIGRATION_DISCOVERY.md` (inventory), `V16_COMPATIBILITY_REPORT.md` (evidence + classification)
**Rule set:** preserve business logic; refactor onto supported v16 APIs; no Frappe/ERPNext core edits; no destructive DB operations without backup + explicit authorization; keep every change git-traceable.

> **Historical plan (written 2026-12-03 for the `v2.0.0` migration) — partially superseded post-tag-`v2.0.1` (`2026-12-21` updates).**
> This plan is dated **2026-12-03**, the date PR #3 branch (`arena/cfa78a3e-business-theme`) work and `site1.local` validation ran. Annotated tag **`v2.0.0`** (`3c1e289` → merge commit **`42b60fe`**) was published **`2026-12-04` UTC** (`2026-12-04T01:18:40Z`), and tag **`v2.0.1`** (lightweight tag on **`03f26a8`**) was published **`2026-12-13` UTC** (`03f26a8` is this branch's `HEAD`). Today's unreleased working-tree hardening is **uncommitted** on `arena/07c98123-business-theme` (`__version__` still `"2.0.1"`). Wherever this plan below says `post-2.0.1` it means **after tag `v2.0.1` (`2026-12-13`)**, not `2026-12-03`.
> WP1–WP9 below were the plan that produced the `v2.0.0` code (see `V16_MIGRATION_CHANGELOG.md`). WP10 staging items were **not all completed** on 2026-12-03 (`V16_TEST_REPORT.md` §2, historical), and nothing on WP10 has been run on today's post-tag-`v2.0.1` tree in this sandbox (see `V16_KNOWN_ISSUES.md`). Some WP4–WP7 tasks and file lists described here were **superseded** by tag `v2.0.1` and/or the unreleased post-tag-`v2.0.1` hardening:
> - WP3 kept `frappe.client.set_value` in the 2026-12-03 plan; on the current tree language switching calls `business_theme.user_settings.set_user_language` (POST-only narrow RPC in `business_theme/user_settings.py`) via `frappe.xcall`, and **keeps `user_menu_options()` menu injection behavior unchanged** (item before Logout, dirty-form guard).
> - WP4 kept `business_theme/list_settings.py` as a guarded no-op; on the current tree `business_theme/list_settings.py`, `test_list_settings.py` and the `after_install`/`after_migrate` hooks (`extend_list_field_options`) are **deleted**. Frappe's v16 native 50-column cap applies directly. `Workspace Manager` is Frappe's role, never seeded by Business Theme.
> - WP5 kept `bt-scrollable-list` and min-width math; on the current tree **only `ListView.prototype.render_header`** is wrapped (LJS v4), `bt-scrollable-list` and `--bt-list-min-width` are **gone**, `view.fields`/`view.columns`/`tags_shown` are never touched, only native handles Frappe rendered (`can_resize` permissions) are keyboard-enhanced, and resets delegate `save_column_width(fn, undefined)` after clearing inline width/flex, `column_max_widths` and `col.df.width` (no forced `apply_column_widths()`).
> - Bench permission semantics (`List View Settings` writable by `System Manager` only; default-layout handles for `System Manager`; non-default layout handles per `list_filter.can_edit_layout(layout)`; `user_type == "System User"` for `is_system_user()`) are documented in [README — Current unreleased hardening](README.md#current-unreleased-hardening-2026-12-21-after-201).
> - Definition-of-done item 4 ("nothing unpushed") was a 2026-12-03 branch-merging goal, **not** a rule for the current hardening task: on 2026-12-21 the working tree is intentionally left uncommitted and unpushed (`git commit`/`git push` were forbidden in that task).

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
| **Tasks** *(2026-12-03 plan — language-save step superseded post-`2.0.1`)* | Remove `#toolbar-user`/`toolbar_setup` logic; add guarded wrap of `frappe.ui.Sidebar.prototype.user_menu_options` that inserts `{name:"bt-language-switch", label:"Switch to Arabic|English", icon:"languages", onclick:…}` before `Logout` (or in a fallback section); install on script load, `DOMContentLoaded`, `app_ready`, `router change`; aria-safe. **Current code (2026-12-21):** keeps dirty-form guard and uses `frappe.xcall("business_theme.user_settings.set_user_language", { language })` (POST `business_theme/user_settings.py`) followed by **one** reload on success, instead of `frappe.client.set_value`. |
| **Dependencies** | WP1 |
| **Risks** | sidebar class defined lazily — mitigated by retry+guards; menu duplication if double-installed — guarded by marker property; icon name must exist in Lucide set ("languages" is a Lucide icon) |
| **Verify** | Node tests with mocked Sidebar prototype; staging: open user menu (LTR+RTL), switch language, dirty-form guard |
| **Rollback** | git revert |

### WP4 — `total_fields` retirement + list adapter cleanup (Medium)

| | |
|---|---|
| **Files** *(2026-12-03 plan — superseded post-tag-`v2.0.1`)* | Planned: `business_theme/list_settings.py`, `business_theme/public/js/business_theme_list.bundle.js`, `business_theme/business_theme/doctype/workspace_theme/test_list_settings.py`, `tests/desk/list-settings.test.cjs`, `hooks.py`. **Current tree (2026-12-21):** `business_theme/list_settings.py`, `test_list_settings.py` and `hooks.py`'s `after_install`/`after_migrate` entries are **deleted**; only LJS, `LCSS` and `tests/desk/list-settings.test.cjs` remain relevant. |
| **Tasks** *(2026-12-03 plan, with current-tree delta)* | **Historical 2026-12-03 plan:** `extend_list_field_options()` kept as v15/v16 branch (missing `total_fields` DocField → info-log + return without Property Setter write; keep v15 path for transition sites); list adapter delete `total_fields` read/+1 logic and `toggle_tags` wrapper (note `toggle_tags` wrap had already gone in WP4 — kept `setup_columns`/`render_header`/`refresh_columns` wraps in this plan). **Superseding current tree:** `list_settings.py`/`test_list_settings.py`/`hooks.py` install-migrate hooks **removed completely** (app now targets v16 only); LJS is **v4** wrapping **only** `render_header` (`setup_columns` and `refresh_columns` wraps also gone — see WP5). |
| **Dependencies** | WP1 |
| **Risks** | Historical plan said v15 transition sites keep working; **current tree drops in-app v15 list-settings bridge** (only v15 `total_fields` Property Setters left in DB are inert on v16, untouched) |
| **Verify** | **Current tree (not historical `total_fields` select ≥20 — `total_fields` does not exist on v16):** verify `list_settings.py` & hooks are absent and `grep -rn total_fields business_theme --include='*.py' --include='*.js' --include='*.json'` finds **0 matches** inside `business_theme` package `.py`/`.js`/`.json` files (measured 2026-12-21), `List Settings` dialog / field selector allows choosing up to native `max_number_of_fields = 50` (`list_settings.js:15`), native column cap 50 applies, and Node `tests/desk/list-settings.test.cjs` (6 tests) + `browser-layout.test.cjs` pass. Python integration on staging: run-tests on `test_workspace_theme.py` (`test_list_settings.py` deleted) — **unexecuted here**. |
| **Rollback** | git revert; Property Setters untouched (no DB change) |
| **Note** | **Decision recorded:** native v16 cap (50) supersedes the 4–40 extension; user-facing capability is preserved with headroom. Existing v15 Property Setters on `total_fields` are **left in place** (inert in v16; deletion requires explicit approval) |

### WP5 — List column resize → native v16 handles + keyboard enhancement (Medium)

| | |
|---|---|
| **Files** | `business_theme/public/js/business_theme_list.bundle.js`, `business_theme/public/css/business_theme.bundle.css`, `tests/desk/list-settings.test.cjs`, `tests/desk/browser-layout.test.cjs` (all inside `tests/desk/` — Node run from `tests/desk`) |
| **Tasks** *(2026-12-03 plan — `bt-scrollable-list` and `apply_column_widths()` parts superseded post-`2.0.1`)* | Remove custom `.bt-column-resize` creation/localStorage/width CSS-vars. After native `render_header`, enhance native `.list-col-resize-handle` elements: `tabindex=0`, `role="separator"`, `aria-orientation="vertical"`, `aria-label` (`__("Resize {0} column", [label])`), `aria-valuemin/max` (50/400), live `aria-valuenow`; `ArrowLeft/Right` = 10px (40 with Shift) RTL-aware; `Home` or double-click = reset (delete `column_max_widths[f]`, clear inline width/flex on the field's `.list-row-col` cells, clear `col.df.width` and delegate `save_column_width(f, undefined)`); keep `.bt-column-resize` styles **deleted**. **Current code (2026-12-21) also removes `bt-scrollable-list` wrapper/min-width styles and does not call `apply_column_widths()` or wrap `setup_columns`/`refresh_columns`.** |
| **Dependencies** | WP4 |
| **Risks** | native handle markup selector changes upstream later — scoped to one `enhance` function, fully guarded; persistence semantics change (localStorage → shared `List View Settings.fields[].width`) — documented |
| **Verify** | Node tests; staging: drag/keyboard/Home/dblclick, reload persistence, RTL |
| **Rollback** | git revert |

### WP6 — Python deprecations (Low)

| | |
|---|---|
| **Files** *(2026-12-03 plan paths; current-tree paths noted)* | `business_theme/business_theme/doctype/workspace_theme/workspace_theme.py`, `business_theme/business_theme/doctype/workspace_theme/test_workspace_theme.py`, `test_list_settings.py` *(the latter two live in the same `doctype/workspace_theme/` folder; `test_list_settings.py` is **deleted** on current tree)* |
| **Tasks** *(2026-12-03 baseline tasks — later passes changed `workspace_theme.py` cache invalidation and rewrote `test_workspace_theme.py`)* | **Historical 2026-12-03 WP6 plan:** `from frappe.tests import IntegrationTestCase`; class bases; `frappe.cache()` → `frappe.cache` property; comment refresh (`bootinfo` wording). **Current tree (post-tag-`v2.0.1` hardening 2026-12-21):** `frappe.cache` property & `IntegrationTestCase` kept, `invalidate_theme` deletes `CACHE_KEY` only (never `"bootinfo"` hash) and runs via `after_commit` on default changes, `extend_bootinfo` has fallback `compile_theme({})` on error; `test_workspace_theme.py` was rewritten (now **10** `test_` methods vs 7 at tag `v2.0.1` — AST-verified) to assert after-commit cache invalidation, draft non-invalidation/no-broadcast, `bootinfo` `bt-test-<hash>` sentinel preservation, `compile_theme_preview`/`save` compiler parity, `is_system_user` boot/RPC gate, `set_user_language` RPC contract and `ar.csv` shape (tests unexecuted on bench here). |
| **Dependencies** | WP1 |
| **Verify** | staging `run-tests --app business_theme`; `ruff check` here |
| **Rollback** | git revert |

### WP7 — Node test fixtures & translations (Low)

| | |
|---|---|
| **Files** *(2026-12-03 plan — updated file counts/deps)* | `tests/desk/*.test.cjs` (**8** `.test.cjs` files now, **41** tests total), **`tests/desk/package.json`** and lockfile *(not repo root `package.json` — there is no root `package.json`)*: **deps changed later** — `linkedom` pinned **`0.18.15`** (bumped from `0.18.12` to clear `npm audit` advisories; `npm audit` now 0 vulnerabilities), `esbuild` `^0.25.12` (`0.25.12` measured in sandbox); `business_theme/translations/ar.csv` (**52** rows now vs **47** at tag `v2.0.0` and tag `v2.0.1`, verified) |
| **Tasks** *(2026-12-03 baseline plan — partially updated)* | Rewrite fixtures to v16 contract; Chromium browser tests opt-in locally via `CHROMIUM_PATH` (**in CI `ci.yml` explicitly requires `CHROMIUM_PATH` to resolve** and fails if none is found so browser tests do not silently skip in CI — local `npm test` without `CHROMIUM_PATH` skips 9 Playwright tests, giving 32 pass / 9 skip out of 41 today). Arabic strings kept aligned for non-test Python/JS literals (52 msgids including `Resize {0} column`, `"Status"` and new CSS/RPC validation messages; verified offline by script scan and in bench `test_workspace_theme.py` `get_translations_from_csv`, latter unexecuted here). SIRAJ icon tests added later (`siraj-elevate.test.cjs` 11 tests). |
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
| 2 | Fresh bench: `bench get-app <git-url> --branch <branch>` (or `--branch <tag>` for a tag — `bench get-app` has `--branch`, not `--tag`, and does **not** run site `install-app`); then `bench --site <staging-site> install-app business_theme`. Existing `apps/business_theme` checkout: `git -C apps/business_theme fetch upstream <ref> && git -C apps/business_theme checkout <ref>` (not `bench get-app`, which fails with `OSError: [Errno 39] Directory not empty` when `apps/business_theme` already exists) | clean install, no migration errors |
| 3 | `bench build` | app bundle builds; no esbuild errors |
| 4 | `bench --site staging.example.com set-config allow_tests true` then `bench --site staging.example.com run-tests --app business_theme` (gate at `testing.py:374–380` checks `allow_tests` or `CI` env — no `test_` site-name requirement; `staging.example.com` is only an example placeholder — **never run tests on a site holding real production data**) | all tests green — current `TestWorkspaceTheme` has **10** `test_` methods on disk (`test_list_settings.py` deleted, so no `skipped=3` from that file — record actual output; **0 runs on bench here**) |
| 5 | Desk smoke: theme applies; all **4 sidebar styles** (`Minimal`, `Glassmorphism`, `Floating`, `Expanded` — `theme.py` `SIDEBARS`) with **each style's 2 allowed densities** (`SIDEBARS` in `theme.py:11–16`: `Minimal` → `Comfortable`/`Compact`, `Glassmorphism` → `Comfortable`/`Compact`, `Floating` → `Comfortable`/`Spacious`, `Expanded` → `Comfortable`/`Spacious` — not 2 densities shared by all 4!) × LTR/RTL | visual + no console errors |
| 6 | Language switch (English→Arabic→English) | menu flips, reload, dirty-form guard works |
| 7 | List view: ≥20 columns, resize (drag/keys), Home reset, persistence | widths survive reload; no doubled handles |
| 8 | `Workspace Theme` CRUD + default promotion + preview bar + realtime refresh | default uniqueness enforced; preview isolated |
| 9 | Permissions: **System Manager** can open CRUD `Workspace Theme`, preview and save defaults. A **non-System-Manager Desk user** (note: Frappe's `Workspace Manager` role is a workspace/dock-curation role — it is **not** in `Workspace Theme` `permissions` (`workspace_theme.json` grants only `System Manager`) and is **not** `System Manager` in `List View Settings` permissions either): receives theme presentation (`boot.business_theme` and `get_active_theme` work iff `is_system_user()` is true, i.e. `User.user_type == "System User"`), **cannot** read/edit `Workspace Theme` documents, **cannot** call `compile_theme_preview` (`has_permission("Workspace Theme", "write")`), and cannot write default-layout `List View Settings` widths (and native `can_resize` renders no default-layout handles for them). Also test **Guest / Website User** (`user_type != "System User"`): no theme in `bootinfo` (and `extend_bootinfo` guard `is_system_user()` skips them); `set_user_language` rejects Guest with `PermissionError`. | matches current v16 permission contract (verify on staging) |
| 10 | `bench migrate` idempotency (run twice on staging) | second run completes cleanly (Frappe re-syncs DocType metadata; "no-op" means no errors/no new data changes); no `List View Settings.total_fields` Property Setter is created or touched by Business Theme (app has no list-settings hook; any leftover v15 `total_fields` Property Setter is inert — deletion is an operator decision) |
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
| Users on v15 with the app installed | **Blocked intentionally** | App pins `frappe = ">=16.62.2,<17.0.0"` and `requires-python = ">=3.14,<3.15"` (v16-only); the post-`2.0.1` tree also deleted the v15 transition code in `list_settings.py` — `pyproject.toml` forbids installation on v15 |
| Arabic strings missed | Low | grep-driven ar.csv check in WP7 |
| Tests pass here but fail on 3.14/live DB | Medium | staging WP10 is the authority for release claims |

## Definition of done for this migration change set

1. WP1–WP9 merged on the branch; CI green (or explicitly documented failures).
2. WP10 executed and signed off, or honestly marked not-run in `V16_TEST_REPORT.md`.
3. All 8 root deliverables present and mutually consistent.
4. `git status` clean; history linear on the branch; nothing unpushed.
