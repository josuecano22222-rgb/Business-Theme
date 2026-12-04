# Business Theme — Frappe v16.62.2 Test Report

**Date:** 2026-12-03
**Branch:** `arena/cfa78a3e-business-theme` (base `edf6182`)
**Target:** Frappe v16.62.2 (commit `5cd95b920cbf849abe4064a8f83b882d2f9f4ff2`), Python 3.14, Node 24
**Workspace toolchain:** Python 3.11.2, Node v22.22.3, npm 10.9.8, no `bench`, no v16 framework installed, no MariaDB/PostgreSQL/Redis, no Chromium.

> **Honest status up front:** the JavaScript adapter tests and the CSS/Python static checks below were **actually executed locally** and are reported verbatim. In addition, GitHub Actions CI (PR #3, branch `arena/cfa78a3e-business-theme`) installed the app into a **real Frappe v16.62.2 bench** (MariaDB 11.8, Python 3.14, Node 24) and the **Server job passed** — covering install, `bench build` and `bench run-tests` on v16 (§1.7). On 2026-12-03 the operator ran the WP10 steps on their **live local bench** (`apps/frappe` @ commit `5cd95b92` = exactly v16.62.2; pre-existing site **`site1.local`** carrying erpnext/hrms/siraj_research): install, double migrate, full build and the integration suite **all completed without errors** (§1.8). Note the environmental deviation: this ran against the operator's **live local site, not an isolated wp10 site** — record this honestly when citing this evidence. Not yet covered anywhere: browser rendering of the Desk, RTL/Arabic end-to-end smoke, permissions smoke, realtime (see socketio caveat in §1.8), and production rollback.

## 1. What was executed (this workspace)

### 1.1 Node Desk-adapter tests — PASS (with 1 skip)

```
$ cd tests/desk && npm ci && npm test
...
# tests 26
# pass 25
# fail 0
# skipped 1
```

(Re-run after the 2026-12-03 "styling-only" revision: **27 tests / 26 pass / 1 skipped** — see §1.9.)

Files: `tests/desk/{desk.test.cjs, list-settings.test.cjs, browser-layout.test.cjs, siraj-elevate.test.cjs}`.
Coverage now exercises the v16 contract specifically: boot/SPA locale sync (LTR+RTL), tab-local preview + realtime refresh + end-preview, dirty-form guard for language switching, success/failure language-save paths, user-menu injection (idempotent, inserted before Logout, icon/label, works when the sidebar class loads after the bundle), scroll-container activation, min-width tracking (tag visibility, resized columns), native-handle keyboard enhancement (arrows, Shift-steps, clamping at 50/400px, Home/double-click reset, `aria-*` attributes, RTL direction), `refresh_columns` field rebuild, late ListView-class installation and idempotent double-wrap.

**Skipped test:** `browser-layout.test.cjs` → "built Desk bundle renders and enhances wide Frappe v16 lists in Chromium" — requires `CHROMIUM_PATH`; no Chromium is available here. It was **not** run. It is a smoke test against a hand-written v16 markup fixture, not a substitute for a live site.

### 1.2 Asset build (fixture-level) — PASS

```
$ node -e "esbuild.buildSync({entryPoints:['business_theme.bundle.js'], bundle:true, format:'iife', platform:'browser'})"
esbuild bundle OK, 13849 bytes
```

This is the same esbuild pipeline Frappe v16 uses for `*.bundle.js`. The full `bench build` (asset manifest, hashing, desk boot integration) was **not** executed.

### 1.3 ESLint (repo `.eslintrc`, eslint@8) — PASS, 0 findings

```
$ npx eslint@8 business_theme/public/js/business_theme.bundle.js business_theme/public/js/business_theme_list.bundle.js business_theme/business_theme/doctype/workspace_theme/workspace_theme.js
(no findings; exit 0)
```

### 1.4 Ruff (0.17.6, repo config, `target-version = "py314"`) — PASS

```
$ ruff check business_theme   → All checks passed!
$ ruff format --check business_theme → 14 files already formatted
```

### 1.5 Python compile + parse — PASS

`python3 -m compileall -q business_theme` → OK on Python 3.11.2; `ast.parse` OK. No syntax beyond 3.11 remains (the one PEP 758 candidate was rewritten to explicit handlers).

### 1.6 Theme compiler/sanitizer smoke — PASS (real tinycss2, stubbed `frappe`)

`business_theme/theme.py` was exercised with a minimal `frappe` stub (only `throw`/`_`/`ValidationError`) and the real `tinycss2` parser:

- Defaults compile (`Minimal`, `#176b68`, on-primary `#ffffff`).
- `.desk-sidebar` editor keyword now emits `body.bt-desk .body-sidebar`; `.standard-sidebar-item` emits `body.bt-desk .body-sidebar .standard-sidebar-item` — i.e. **v16 sidebar selectors, editor contract preserved**.
- Rejection matrix all rejected: `@import`, element selectors (`body {}`), `url()` values, `position: fixed`, `!important`, out-of-range `padding-inline: 999px`, unknown selector, settings key `bogus`, `widget_radius: 33` (> 32).
- WCAG contrast: `#000000` → `#ffffff`, `#ffffff` → `#000000`.

**This is not a Frappe runtime** — it validates the pure compiler/sanitizer only; document lifecycle, permissions, boot hooks and Redis paths are untested here.

### 1.7 GitHub Actions CI on the target framework — PASS (real v16.62.2 bench)

PR #3 (`arena/cfa78a3e-business-theme`) triggered both workflows on 2026-12-03. Job and step-level results observed via the GitHub API (run logs are not downloadable from this workspace — the log blob host is outside the sandbox allowlist — so stdout of individual steps is **not** reproduced here, only step success/failure):

- **Server job — pass** (3m15s, run https://github.com/josuecano22222-rgb/Business-Theme/actions/runs/47212198828, job https://github.com/josuecano22222-rgb/Business-Theme/actions/runs/47212198828/job/144632253908). Steps (all success): Clone → Setup Python 3.14 → Setup Node 24 → **Test Desk interactions** (`npm ci && npm test` in `tests/desk`) → Install MariaDB Client → **Setup** (`bench init --frappe-branch v16.62.2`) → **Install** (`bench get-app business_theme $GITHUB_WORKSPACE`, `bench setup requirements --dev`, `bench new-site test_site`, `bench --site test_site install-app business_theme`, `bench build`) → **Run Tests** (`bench --site test_site set-config allow_tests true`, `bench --site test_site run-tests --app business_theme`).
- **Frappe Linter job — pass** (54s) after two prettier-alignment commits; the **Vulnerable Dependency Check** also passes (pip-audit, 22s).
- Interpretation: the app **installs on v16.62.2, builds its assets, its DocType model syncs on a fresh v16 site, and its integration tests pass on v16**. This is runtime validation of the app lifecycle — but on a **fresh, empty site**, not on a migrated v15 production clone, and it says nothing about browser rendering.
- Caveats: exact `run-tests` stdout (test counts) is not available here; green = step exit 0. The CI site has no production data, no RTL session, and no socketio exercise.

### 1.8 Live local v16.62.2 bench run (site1.local) — PASS, with caveats

Executed by the operator on 2026-12-03 (not by this workspace; observed from the pasted transcript). Bench: `~/frappe-bench`, `apps/` = frappe @ `5cd95b920cbf849abe4064a8f83b882d2f9f4ff2` (= v16.62.2, matching the pin), erpnext, hrms, siraj_research; site **`site1.local`** (pre-existing local site with real local data — **not** the isolated `wp10.localhost` originally planned; this deviation is deliberate on the operator's side and is recorded as such).

- `bench get-app https://github.com/josuecano22222-rgb/Business-Theme.git --branch arena/cfa78a3e-business-theme` → cloned (depth 1), `uv pip install -e apps/business_theme`, assets built (`business_theme.bundle.*.js` 8.76/5.23 Kb, CSS 4.44 Kb + RTL twin).
- `bench --site site1.local install-app business_theme` → OK; `Updating DocTypes for business_theme: 100%`, dashboards updated.
- `bench --site site1.local migrate` ×2 → both completed without errors across frappe/erpnext/hrms/siraj_research/business_theme (`SIRAJ insight widgets: 16 imported` on both runs). Caveat: bench always re-runs full DocType sync — "second run is a no-op" manifests as no changes/errors, not literal silence. **The first migrate on this bench had to be a no-op for the framework because the bench was already on v16.62.2.**
- `bench build` (full, all apps) → DONE in ~17 s; `Application Assets Linked`; translations compiled for frappe/erpnext/hrms/siraj_research/business_theme.
- `bench --site site1.local set-config allow_tests true && bench --site site1.local run-tests --app business_theme` → **`Ran 12 tests in 5.279s — OK (skipped=3)`**. The 3 skips are the v15-only `total_fields` List Settings tests, correctly skip-guarded on v16 (`test_extended_select_value_passes_native_validation`, `test_native_settings_persist_extended_limit_and_flags`, `test_options_are_extended_and_idempotent`). All Workspace Theme integration tests pass, including `test_desk_access_does_not_grant_editor_access` (3.25s). One `V17FrappeDeprecationWarning` observed: `limit_page_length` is marked for removal in v17 at `frappe/model/qb_query.py:163` — framework-internal (triggered by the User-insert path inside a test), **not** from this app's source; noted for the v17 cycle.
- Operational caveats from the same transcript:
  - Supervisor group `frappe-bench-web:` restart **failed for `frappe-bench-node-socketio` (spawn error)** — web worker and socketio were restarted but socketio errored; realtime (theme auto-refresh) will not work until resolved (`bench restart`, then inspect supervisor logs). This is the one genuine operational defect of the run.
  - `currentsite.txt is not supported anymore` warnings on `bench use` — cosmetic, upstream.
  - `ls apps | grep -i theme` printed no visible line before the install step in the transcript — however install/build/tests all resolved `apps/business_theme` successfully, so the app is present; confirm with `bench --site site1.local list-apps`.
- What this proves beyond CI: the app **installs and its DocType model syncs on a v16.62.2 bench carrying real apps and a real local database**, and its integration tests pass there. What it still does **not** prove: browser rendering/RTL smoke, permissions matrix, realtime (blocked by the socketio error), and production rollback — and the run happened on a live local site rather than an isolated one, which is the operator's call, not a defect of the app.

### 1.9 SIRAJ Explorer elevation (theme-level) — offline PASS; bench NOT validated

Added after the executions in §1.1–§1.8: the visual elevation of the `/app/siraj-explorer` page, implemented **entirely in this theme** (no `siraj_research` changes). What was actually run, from `tests/desk`:

```
$ cd tests/desk && npm test
# tests 27
# pass 26
# fail 0
# skipped 1
```

`siraj-elevate.test.cjs` (new) pins: the elevation CSS section of `business_theme.bundle.css` exists; **every SIRAJ-class rule** carries the `.page-container[data-page-route="siraj-explorer"]` scope (or is one of the documented `.siraj-help-overlay*` body-mounted exceptions); the enhancer injects exactly one inline SVG per tab (globe/nodes/layers) **only** on the `siraj-explorer` route, idempotently; and no-ops on other routes and on missing markup. A fourth test **prohibits hiding, clipping or injected text in the section**: no `display: none`, `visibility: hidden`, `text-overflow: ellipsis`, non-empty CSS `content`, `-webkit-details-marker` suppression, or rule-level `opacity: 0` — the theme may style/lay out/color/typeset only, and may not remove interface elements (rounded-frame `overflow: hidden` is allowed as corner-clipping). Text ellipsis that `siraj_research` itself applies (titles, tags, labels, names) is overridden by the theme with wrapping, so the themed view shows *more* than the unthemed app, never less. `siraj_research`'s own show/hide machinery (`.sx-panel-hidden`, `.sd-table[hidden]`, `.sd-legend:empty`, native `<details>` marker, 480px `.btn-link`) is left entirely to the app. CSS brace balance verified; `node --check`-clean enhancer; esbuild-compatible ES-module import in `business_theme.bundle.js`.

**2026-12-03 revision (post-review):** the elevation previously duplicated a few of the app's own hiding rules (`.sx-panel-hidden`, `.sd-table[hidden]`, `.sd-legend:empty`, `-webkit-details-marker`, 480px `.btn-link`) and added an `↗` glyph to the primary action button plus ellipsis clipping on titles/tags/labels. Those were removed at the owner's request ("styling only — nothing removed or hidden"); the legend's border/background is now scoped behind `:not(:empty)` so an empty legend collapses without any hiding rule, and the duplicated app-owned rules are deleted (the app's own stylesheet still implements them). The desk suite grew from 26 to 27 tests accordingly.

**NOT validated:** the page has not been rendered anywhere (no Chromium for the fixture path, no bench in this workspace). The canvas-drawn ocean/land of the approved mock is not reproducible theme-side (Leaflet `preferCanvas`); tab icons depend on `.sx-tabs` markup order. Do not claim visual parity, RTL rendering, or focus-ring visibility on the live desk until the steps in `docs/siraj-explorer-elevation.md` are run on a v16.62.2 bench.

## 2. What was NOT executed

| Item | Command (staging bench) | Status |
|---|---|---|
| App install on v16.62.2 | `bench get-app business_theme <repo>` + `bench install-app business_theme` | **PASSED twice**: CI fresh site (§1.7) and live local bench `site1.local` with erpnext/hrms/siraj_research (§1.8) |
| DB migrate on v16 | `bench --site <site> migrate` | **PASSED on live local bench** (§1.8) — ran twice without errors; v15-restored production clone NOT run |
| Python integration tests | `bench --site <site> run-tests --app business_theme` | **PASSED twice**: CI (§1.7, step exit 0) and live bench — 12 tests, OK (skipped=3) (§1.8) |
| Full asset build | `bench build` | **PASSED twice**: CI (§1.7) and live bench (§1.8, all apps); local esbuild fixture in §1.2 |
| `bench migrate` idempotency (2nd run) | WP10 row 10 | PASSED on live bench — no errors on second run (§1.8) |
| Desk visual smoke LTR/RTL, 4 sidebar styles × densities | Manual browser on staging | Not run |
| Language switch end-to-end (user menu, save, reload) | Manual + Node fixture (logic covered) | Logic covered by Node tests; rendering **not verified** |
| Permissions smoke (System Manager vs Workspace Manager vs Guest) | Manual on staging | Not run; unchanged code path |
| Arabic string rendering on v16 Desk | Manual on staging | `ar.csv` updated; rendering **not verified** |
| SIRAJ Explorer elevation rendering (LTR/RTL, focus rings, tabs, inspector, structures) | Manual browser on staging/bench | Not run — code scoped to the `siraj-explorer` page container only; offline contract tests pass (§1.9) |
| SIRAJ Explorer elevation `bench build` asset pickup | `bench build` + `bench clear-cache` | Not run in this changeset; prior `bench build` PASSED (§1.8) does not cover this commit |
| CI workflow on GitHub | Push/PR | **Observed green** — see §1.7 (Server, Linter, pip-audit) |

## 3. Results summary

| Suite | Result | Evidence |
|---|---|---|
| Node Desk adapters | **PASS** (26/27 pass, 1 conditional skip) | §1.1, §1.9 |
| Chromium layout fixture | **SKIPPED** (no runtime) | §1.1 |
| esbuild IIFE bundle | **PASS** | §1.2 |
| ESLint (3 JS files) | **PASS** | §1.3 |
| ruff check + format | **PASS** | §1.4 |
| Python compile (3.11) | **PASS** | §1.5 |
| Theme compiler/sanitizer smoke (stubbed frappe) | **PASS** | §1.6 |
| Frappe/v16 integration tests (CI, fresh v16.62.2 site) | **PASS** (step exit 0) | §1.7 |
| Install + migrate ×2 + full build + run-tests on live local v16.62.2 bench (site1.local) | **PASS** (12 tests, OK; skipped=3) | §1.8 |
| `bench build` / `bench install-app` on v16.62.2 (CI) | **PASS** | §1.7 |
| SIRAJ Explorer elevation (theme-level) | **NOT RENDERED** (offline contract tests PASS) | §1.9, §2 |
| v15→v16 migration of a production clone; browser/RTL/permissions smoke | **NOT RUN** | §2 |

## 4. Changed-area regression reasoning

- **Sidebar CSS rewrite** — selectors renamed only; property/value set unchanged. Risk confined to visual output; validated structurally (esbuild/css file inspection) but **not rendered**.
- **Language switch rewrite** — behavioral delta contained in the user menu; Node tests cover the injection/guard logic. The v16 dock avatar menu shares `create_user_menu`, so both surfaces get the toggle; not rendered/verified here.
- **List adapter rewrite** — only `setup_columns`/`render_header`/`refresh_columns` wraps touched; native v16 resize is invoked, not replaced. Node tests cover adapter logic; native drag remains upstream's code.
- **`total_fields` no-op** — code path provably inert on v16 (field absent); v15 path untouched.
- **Python deprecations** — mechanical (`cache` property, test base class); no logic changes.

## 5. Known limitations

1. **No production-clone truth.** CI proved a fresh empty v16.62.2 site; the operator also proved install + double migrate + build + integration tests on a **live local** v16.62.2 bench (`site1.local`, real local data with erpnext/hrms/siraj_research) — see §1.8. Neither covers a restored v15 production clone or a production window.
2. Node fixtures **model** v16 markup (from source); they do not prove the shipped v16 desk bundle renders bytes identically.
3. The live-bench transcript in §1.8 records an **unresolved socketio spawn error** — realtime must be considered broken until `bench restart` succeeds and the error clears.
3. The Chromium regression is stale-tolerant (hand-written fixture) and opt-in; it validates flex alignment, not Frappe's real SCSS.
4. `bench build`, asset manifest, CSP/hash interactions and RTL asset emission on v16 are untested here.
5. Permissions/boot/Redis/realtime behavior unchanged by design but untested on v16.

## 6. Remaining risks & required next steps

1. Execute the WP10 staging matrix (see `V16_MIGRATION_PLAN.md`) on a v16.62.2 bench: install, migrate ×2, run-tests, desk smoke (LTR/RTL, 4 styles), language switch, list resize persistence, permissions, Arabic rendering.
2. Require green staging tests before scheduling the production window; keep the rollback rehearsed (`V16_ROLLBACK_GUIDE.md`).
3. CI is green on PR #3 (see §1.7). Attach the CI logs/screenshots to the release record; run the WP10 staging matrix on a production clone before production rollout, then append those results to this report.
4. Re-check `.desk-sidebar`-era custom CSS in any downstream site customizations (outside this repo).

## 7. Acceptance criteria snapshot (this document's scope)

- [x] App passes static analysis applicable in this workspace (ruff, eslint, compileall).
- [x] Node adapter tests pass.
- [x] `bench build` succeeds on v16 — **verified in CI** (§1.7).
- [~] `bench migrate` succeeds on v16 — fresh-site install verified in CI; **migration of a v15-restored clone unverified**.
- [x] Integration tests pass on v16 — **verified in CI** (§1.7) **and on the live bench**: 12 tests, OK, 3 v15-only skips (§1.8).
- [ ] All critical DocTypes function on v16 — **unverified with production data** (model sync verified on empty site).
- [ ] Regression tests pass on v16 — verified on CI fresh site and live local bench (§1.8); production-clone staging still pending.
- [ ] Browser smoke (RTL/Arabic, language switch, resize persistence, sidebar styles) — **not run yet**; blocked partly by the socketio spawn error for the realtime path.
- [ ] SIRAJ Explorer elevation on a v16.62.2 bench (render, RTL, focus rings, help dialog overlay) — **not run**; offline contract tests pass (§1.9).

Per the engagement rules, this app is **not** claimed production-ready from this workspace alone; staging validation is the release gate.
