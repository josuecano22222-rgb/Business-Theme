# Business Theme — Frappe v16.62.2 Test Report

**Date:** 2026-12-03
**Branch:** `arena/cfa78a3e-business-theme` (base `edf6182`)
**Target:** Frappe v16.62.2 (commit `5cd95b920cbf849abe4064a8f83b882d2f9f4ff2`), Python 3.14, Node 24
**Workspace toolchain:** Python 3.11.2, Node v22.22.3, npm 10.9.8, no `bench`, no v16 framework installed, no MariaDB/PostgreSQL/Redis, no Chromium.

> **Honest status up front:** the JavaScript adapter tests and the CSS/Python static checks below were **actually executed** and are reported verbatim. The Frappe integration tests were **not executed** — no Frappe v16 runtime exists in this workspace, and local Python (3.11.2) is older than the v16 minimum (3.14). Nothing on this page is a claim of runtime validation on v16. The staging matrix in `V16_MIGRATION_PLAN.md` (WP10) is required before any production claim.

## 1. What was executed (this workspace)

### 1.1 Node Desk-adapter tests — PASS (with 1 skip)

```
$ cd tests/desk && npm ci && npm test
...
# tests 20
# pass 19
# fail 0
# skipped 1
```

Files: `tests/desk/{desk.test.cjs, list-settings.test.cjs, browser-layout.test.cjs}`.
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

## 2. What was NOT executed

| Item | Command (staging bench) | Status |
|---|---|---|
| App install on v16.62.2 | `bench get-app business_theme <repo>` + `bench install-app business_theme` | **Not run** — no v16 bench in workspace |
| DB migrate on v16 | `bench --site <site> migrate` | **Not run** (no DB); nothing in the app requires patches |
| Python integration tests | `bench --site <site> set-config allow_tests true && bench --site <site> run-tests --app business_theme` | **Not run** — rewritten to `IntegrationTestCase`; must pass on staging before release |
| Full asset build | `bench build --apps business_theme` | **Not run** (esbuild fixture only, §1.2) |
| `bench migrate` idempotency (2nd run) | WP10 row 10 | Not run |
| Desk visual smoke LTR/RTL, 4 sidebar styles × densities | Manual browser on staging | Not run |
| Language switch end-to-end (user menu, save, reload) | Manual + Node fixture (logic covered) | Logic covered here; rendering **not verified** |
| Permissions smoke (System Manager vs Workspace Manager vs Guest) | Manual on staging | Not run; unchanged code path |
| Arabic string rendering on v16 Desk | Manual on staging | `ar.csv` updated; rendering **not verified** |
| CI workflow on GitHub | Push/PR | Not yet observed (pending on this branch's push) |

## 3. Results summary

| Suite | Result | Evidence |
|---|---|---|
| Node Desk adapters | **PASS** (19/20 pass, 1 conditional skip) | §1.1 |
| Chromium layout fixture | **SKIPPED** (no runtime) | §1.1 |
| esbuild IIFE bundle | **PASS** | §1.2 |
| ESLint (3 JS files) | **PASS** | §1.3 |
| ruff check + format | **PASS** | §1.4 |
| Python compile (3.11) | **PASS** | §1.5 |
| Theme compiler/sanitizer smoke (stubbed frappe) | **PASS** | §1.6 |
| Frappe/v16 integration tests | **NOT RUN** | §2 |

## 4. Changed-area regression reasoning

- **Sidebar CSS rewrite** — selectors renamed only; property/value set unchanged. Risk confined to visual output; validated structurally (esbuild/css file inspection) but **not rendered**.
- **Language switch rewrite** — behavioral delta contained in the user menu; Node tests cover the injection/guard logic. The v16 dock avatar menu shares `create_user_menu`, so both surfaces get the toggle; not rendered/verified here.
- **List adapter rewrite** — only `setup_columns`/`render_header`/`refresh_columns` wraps touched; native v16 resize is invoked, not replaced. Node tests cover adapter logic; native drag remains upstream's code.
- **`total_fields` no-op** — code path provably inert on v16 (field absent); v15 path untouched.
- **Python deprecations** — mechanical (`cache` property, test base class); no logic changes.

## 5. Known limitations

1. **No runtime truth.** All v16 compatibility claims rest on source-verified reading of Frappe v16.62.2 plus this workspace's static/unit checks. The app has not yet booted under v16 anywhere.
2. Node fixtures **model** v16 markup (from source); they do not prove the shipped v16 desk bundle renders bytes identically.
3. The Chromium regression is stale-tolerant (hand-written fixture) and opt-in; it validates flex alignment, not Frappe's real SCSS.
4. `bench build`, asset manifest, CSP/hash interactions and RTL asset emission on v16 are untested here.
5. Permissions/boot/Redis/realtime behavior unchanged by design but untested on v16.

## 6. Remaining risks & required next steps

1. Execute the WP10 staging matrix (see `V16_MIGRATION_PLAN.md`) on a v16.62.2 bench: install, migrate ×2, run-tests, desk smoke (LTR/RTL, 4 styles), language switch, list resize persistence, permissions, Arabic rendering.
2. Require green staging tests before scheduling the production window; keep the rollback rehearsed (`V16_ROLLBACK_GUIDE.md`).
3. Observe the first CI run of this branch; archive the logs into this report (append) once available.
4. Re-check `.desk-sidebar`-era custom CSS in any downstream site customizations (outside this repo).

## 7. Acceptance criteria snapshot (this document's scope)

- [x] App passes static analysis applicable in this workspace (ruff, eslint, compileall).
- [x] Node adapter tests pass.
- [ ] `bench build` succeeds on v16 — **unverified**.
- [ ] `bench migrate` succeeds on v16 — **unverified**.
- [ ] Integration tests pass on v16 — **unverified**.
- [ ] All critical DocTypes function on v16 — **unverified on live site** (code unchanged + compile-clean).
- [ ] Regression tests pass on v16 — **unverified on live site**.

Per the engagement rules, this app is **not** claimed production-ready from this workspace alone; staging validation is the release gate.
