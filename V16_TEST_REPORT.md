# Business Theme — Frappe v16.62.2 Test Report

> **How to read this document (2026-12-21 update):**
> - **[§0. Current test report — 2026-12-21 post-`2.0.1` hardening](#0-current-test-report--2026-12-21-post-201-hardening)** immediately below is the **current** status, measured today on the working tree.
> - **§§1–7 further down are the historical `v2.0.0` test report from `2026-12-03`** (PR #3 migration branch `arena/cfa78a3e-business-theme` and operator's live bench `site1.local` on **2026-12-03**; annotated tag **`v2.0.0`** on `42b60fe` was cut later, published `2026-12-04` UTC). They are preserved verbatim except for inline `[2026-12-21 note: …]` markers on outdated items so historical figures (25/26, 26/27, `12 tests, OK (skipped=3)` with 3 `test_list_settings.py` skips, `V15` fixtures, old `setup_columns`/`refresh_columns` wraps, `PASSED twice` rows in §2) are never mistaken for measurements of today's code.

## 0. Current test report — 2026-12-21 post-`2.0.1` hardening

**Date:** 2026-12-21 (UTC)
**Working tree:** branch `arena/07c98123-business-theme` at `HEAD` commit **`03f26a8aad4922628faac685df9797dbb43e0641`** — which **is lightweight tag `v2.0.1`** (merge of PR #4 into `main`, published **`2026-12-13` UTC** per GitHub API — not `2026-12-03`) — plus **uncommitted working-tree hardening changes measured 2026-12-21**. `business_theme/__init__.py` still has `__version__ = "2.0.1"` because this hardening is **unreleased**. Historical tag **`v2.0.0`** is commit `42b60fe` (annotated tag `3c1e289`), published **`2026-12-04` UTC** after its **2026-12-03** validation runs (`site1.local`, PR #3 CI run `47212198828`).
**Target pins (unchanged, verified in `pyproject.toml` and `.github/workflows/`):** Frappe `>=16.62.2,<17.0.0` (CI `v16.62.2`), Python `>=3.14,<3.15` (CI `3.14`), Node `24` (`check-latest: true` in CI), MariaDB `11.8` in CI bench job. Ruff `target-version = "py314"`, tabs, line-length 110.
**Sandbox toolchain actually used on 2026-12-21:** Python `3.11.2` (`python3`), Node `v22.22.3` (`npm` `10.9.8`), real `tinycss2` (`1.4.0`), `esbuild` `0.25.12` (from lockfile `^0.25.12`), `linkedom` `0.18.15`, Chromium executable via `CHROMIUM_PATH=/tmp/chromium` with `LD_LIBRARY_PATH=/tmp/al2023-libs`.
**Absent from this sandbox (why some checks are UNEXECUTED):** no `bench` CLI, no installed Frappe Python app environment for site runtime, no MariaDB server, no Redis server, no Python `3.14` interpreter, no live Insights server, and **no live `siraj_research` app/source/markup**.

### 0.1 Suites actually executed on 2026-12-21 (all measured on current files)

| Suite / check | Exact command run here | Measured result |
|---|---|---|
| Offline Python `unittest` (`tests/unit`: **4 files, 27 tests total** — per-file counts measured individually via `PYTHONPATH=/tmp/only_tinycss2 python3 -m unittest tests.unit.<mod>`: `test_theme.py` **8**, `test_insights_theme.py` **9**, `test_user_settings.py` **4**, `test_workspace_theme_offline.py` **6** = 8+9+4+6 = 27) | `PYTHONPATH=/tmp/bt-pydeps python3 -m unittest discover -s tests/unit` (`tinycss2` provided on `PYTHONPATH` — bare `python3` here has **no** `tinycss2` in site-packages and raises `ModuleNotFoundError` without it; on any env with `pip install "tinycss2>=1.4,<2"` use plain `python3 -m unittest discover -s tests/unit -v`) | **27 tests run, 27 pass, 0 fail, 0 skipped** (`OK`, re-measured 2026-12-21 `Ran 27 tests in 0.012s`). Stubs `frappe` in unit test modules — **never** claimed as Frappe runtime tests. |
| Same offline tests with site-packages disabled (`-S`), only `tinycss2` and its dependency `webencodings` importable — reproduces CI's minimal `pip install "tinycss2>=1.4,<2"` | `PYTHONPATH=/tmp/only_tinycss2 python3 -S -m unittest discover -s tests/unit` | **27 tests, OK** (0 skipped). Confirms `tests/unit` does not need `werkzeug`, `frappe` or bench. |
| Desk Node tests (`tests/desk`) with Chromium available (`npm ci` from `package-lock.json` run first) | `cd tests/desk && CHROMIUM_PATH=/tmp/chromium LD_LIBRARY_PATH=/tmp/al2023-libs npm test` (`npm test` runs `node --test *.test.cjs`) | **41 tests, 41 pass, 0 fail, 0 skipped** (re-run on 2026-12-21: TAP `# duration_ms 9303.7044`, ≈ 9.3s) |
| Desk Node tests (`tests/desk`) without `CHROMIUM_PATH` | `cd tests/desk && env -u CHROMIUM_PATH npm test` | **41 tests, 32 pass, 0 fail, 9 skipped** (re-run on 2026-12-21 with `env -u CHROMIUM_PATH npm test`: TAP `# duration_ms 6212.185583`, ≈ 6.2s). The 9 skipped tests are the `{ skip: !process.env.CHROMIUM_PATH }` Playwright tests in `browser-layout` (2), `cross-app-design` (1), `design-system` (1), `sections-scrollbars` (3) and `surfaces` (2). CI's `ci.yml` explicitly resolves Chrome/Chromium into `CHROMIUM_PATH` and exits with an error if none exists, so CI does not silently skip them. |
| JS dependency audit | `cd tests/desk && npm audit` | **0 vulnerabilities** (lockfile generated via real `npm install` of `linkedom@0.18.15` + `esbuild` in a `/tmp` working copy and `package-lock.json` copied back; `package.json` `linkedom` bumped from `0.18.12` to `0.18.15` to clear the `css-select`/`css-what` advisories reported by `npm audit` against `linkedom 0.18.12`). |
| Full pre-commit suite (`pre-commit-hooks` v5.0.0 `check-merge-conflict`/`check-ast`/`check-json`/`check-toml`/`check-yaml`/`debug-statements` + `trailing-whitespace`, ruff-pre-commit `0.17.6` import-sort / lint / format, Prettier `2.7.1` on `javascript, vue, scss`, ESLint `8.44.0 --quiet` on `javascript`) | `PYTHONPATH=/tmp/pc-py PRE_COMMIT_HOME=/tmp/pc-home python3 -m pre_commit run --all-files` (standard user command: `pre-commit run --all-files`) | **All hooks Passed.** Fixes made during the pass included auto-formatting/import-sorting on `.py`/`.js` files, Prettier formatting on `.cjs` files, `check_data` as a `def` instead of lambda (`E731`), removing unused import/variable leftovers, and `window.` prefixes inside `page.evaluate` (`ESLint no-undef`). |
| Standalone Ruff (`pyproject.toml` config: `target-version = "py314"`, tabs, line-length 110, rules `F,E,W,I,UP,B,RUF` with configured ignores) | `/tmp/bt-pydeps/bin/ruff check .` and `/tmp/bt-pydeps/bin/ruff format --check .` (ruff `0.14.14`; pre-commit runs `0.17.6` which also passed) | `All checks passed!`; `18 files already formatted` |
| Python AST check (`pre-commit` `check-ast`, Python 3.11 AST) | inside `pre_commit run --all-files` (and `python3` `ast.parse` of modified files) | Passed — no Python syntax requiring Python > 3.11 in our `.py` files (package runtime pin is still `3.14`). |
| `ar.csv` structure & reference match (offline Python script inspecting non-test `.py`/`.js` `_()`/`__()` literals, `workspace_theme.json` name/module/labels/descriptions/Select options and `app_title`) | Python `csv` + AST/token scan script (sandbox-only script; not committed) | **52 rows**, 2 non-empty columns each, unique col 0, codepoint-sorted, LF only (0 CR bytes, trailing LF present), no header, **52 rows** (up from **47** at both tag `v2.0.0` and tag `v2.0.1` — net +6 added msgids, −1 removed `Scrollable list results`), **all 52 msgids present in non-test code/JSON/pyproject** and **all 19 Python `_()` string literals and all 9 JS `__("...")` string literals present in `ar.csv`** (re-verified with AST/regex scan on 2026-12-21); `Scrollable list results` removed (no longer emitted since `.result` `role="region"` was removed). `workspace_theme.json` byte-untouched by this pass (`git diff -- business_theme/business_theme/doctype/workspace_theme/workspace_theme.json` empty). |

### 0.2 What was verified ONLY as fixtures/contracts (not live apps)

- **`test_workspace_theme.py` (`IntegrationTestCase` at `business_theme/business_theme/doctype/workspace_theme/test_workspace_theme.py`):** rewritten for the post-`v2.0.1` contract — AST-verified **10** `test_` methods on `TestWorkspaceTheme` (up from **7** at tag `v2.0.1` commit `03f26a8`): savepoint `UniqueValidationError` test on `default_slot` (`rollback(save_point=...)`), `addCleanup(frappe.db.rollback)` cleanup with no `db.commit()` inside tests, `frappe.db.after_commit.run()` (`CallbackManager.run`, `frappe/utils/__init__.py:1235`) to flush queued callbacks while `rollback` resets them, `CACHE_KEY` retained on draft writes and cleared on default changes only after commit, `bootinfo` hash `hset` sentinel on one test field preserved with `addCleanup(frappe.cache.hdel, "bootinfo", field)` cleanup only (never deleting the `"bootinfo"` hash), no `business_theme_changed` broadcast on drafts, `extend_bootinfo` non-System-User and fallback paths, `set_user_language` Guest/disabled/bad-language/user-only cache cases, `ar.csv` shape (>40 rows, 2 non-empty columns, unique msgids, no CRLF/header, Arabic script in each value) loaded via `get_translations_from_csv("ar", "business_theme")` (imported from `frappe.translate`, reads CSV directly and bypasses Redis `merged_translations` cache) plus 14 specific required msgids. **NOT EXECUTED HERE** (0 runs in sandbox — no bench/MariaDB/Redis/Python 3.14). It is **targeted by CI's bench job** (`bench --site test_site set-config allow_tests true` and `bench --site test_site run-tests --app business_theme` on a fresh Frappe `v16.62.2` site with MariaDB `11.8` and Python `3.14`, inside `business_theme/business_theme/doctype/workspace_theme/` so `run-tests --app` finds it — while root `tests/unit` is run by CI's offline step because `run-tests --app business_theme` does not look in root `tests/unit`). **CI itself has NOT been run on these changes** — running CI requires pushing commits to GitHub, which this task explicitly forbade (`no git commit`, `no git push`).
- **List resize/layout (`browser-layout.test.cjs`, 2 Chromium tests):** runs the real `business_theme.bundle.js` (esbuild IIFE bundle, which imports LJS v4 and SIRAJ enhancer) in Playwright Chromium against a mocked `frappe.views.ListView` and embedded verbatim Frappe v16.62.2 `desk.bundle.css` rules for the relevant selectors (embedded inside the committed `.cjs` file — committed tests never read `/tmp`). Verifies LJS v4 without `body.bt-desk`, native `.list-col-resize-handle` keyboard resize/reset on both header and row `.list-row-col` cells (`<1px` alignment error — measured aligned), `tags_shown` toggles, RTL arrow flip, mobile `.hidden-xs` hidden at 500px and `.result-container` `overflow-x: hidden` at 480px (native `@media (max-width: 576px)`), `disable_scrolling` and `can_resize = false` (0 native handles rendered, `active: true, handles: 0, enhanced: 0`). It is a **DOM/CSS fixture with a mock ListView**, not a live Frappe site; native mouse-drag resizing is Frappe's own code and not replaced by Business Theme.
- **`desk.test.cjs` (11 tests) and `list-settings.test.cjs` (6 tests):** pass in linkedom/Node `vm` (mock `frappe` APIs; `list-settings.test.cjs` runs with no jQuery `$` and no timers) — fixtures, not a live Desk.
- **Insights (`tests/unit/test_insights_theme.py`, 9 tests, plus static CSS test in `cross-app-design.test.cjs` and 1 Chromium Insights fixture test in `cross-app-design.test.cjs`):** pass against synthetic HTML shell bytes (`<html>`, `<div id="app">`, `<div id="modals">`, `/assets/insights/frontend/` markers) and `html[data-bt-insights]` CSS fixtures. **Live Insights server (`insights` app) was NOT installed or tested here.** Marker `/assets/insights/frontend/` is unchanged.
- **SIRAJ (`tests/desk/siraj-elevate.test.cjs`, 11 tests):** all 11 pass — using **hand-written fixture markup** (`.page-container[data-page-route="siraj-explorer"] .sx-tabs` `<button>` elements with English/Arabic labels). **Live `siraj_research` markup was not available and not tested here; SIRAJ live visual rendering, canvas map, `isolated` help overlay in a live Frappe dialog, RTL rendering and focus rings remain UNVERIFIED on a real bench.**
- **`bench init`, `bench install-app` / `bench get-app`, `bench migrate`, `bench build` (asset hashing/manifest/RTL-CSS emission), `pre-commit` `pip-audit` (network PyPI advisories via `pip-audit` in `linter.yml` — we ran `npm audit` here, not `pip-audit` because `pip-audit` is not installed in this sandbox; `tinycss2` `>=1.4,<2` is the only direct Python dep and is unchanged), Semgrep (`semgrep` not installed in sandbox):** **NOT EXECUTED in the 2026-12-21 sandbox.**

---

## Historical record below — dated 2026-12-03 (`v2.0.0` PR #3 branch era — tag `v2.0.0` on `42b60fe` published 2026-12-04 UTC; all superseded by §0)

**Historical date of §§1–7:** 2026-12-03
**Branch:** `arena/cfa78a3e-business-theme` (base `edf6182`)
**Target:** Frappe v16.62.2 (commit `5cd95b920cbf849abe4064a8f83b882d2f9f4ff2`), Python 3.14, Node 24
**Historical workspace toolchain (2026-12-03 environment, NOT 2026-12-21):** Python 3.11.2, Node v22.22.3, npm 10.9.8, no `bench`, no v16 framework installed, no MariaDB/PostgreSQL/Redis, no Chromium on 2026-12-03 *(note: on 2026-12-21 Chromium IS available via `CHROMIUM_PATH` — see §0)*.

> **Reader's guide to §§1–7 (reconciliation notes added 2026-12-21 so the 2026-12-03 snapshot is not misread as today's state or mis-cited):**
> 1. **Tag vs validation dates:** §§1–7 were recorded on **2026-12-03** on PR #3 branch `arena/cfa78a3e-business-theme` (from pre-v16 baseline `edf6182` = tag `v1.0.0`). Annotated tag **`v2.0.0`** (`3c1e289` → merge commit **`42b60fe`**) was created/published **`2026-12-04` UTC** (`2026-12-04T01:18:40Z`), after these runs. GitHub `CI` run **`47212198828`** ran on branch commit **`756123a`** (an ancestor of `42b60fe`, **7 commits behind** it per GitHub compare API), not on tag commit `42b60fe` itself; the `v2.0.0` release body also names functional tree `8dac825` as CI-green and `7d0d98a` (docs/version) as not triggering CI. Tag **`v2.0.1`** (`03f26a8` = `HEAD` of today's branch) followed on **`2026-12-13` UTC** — for `v2.0.1` (historical, not this tree) release notes reported 38 Node tests w/ Chromium fixtures + 4 local Python integration tests, `CI` run `49144732815` succeeded on Frappe `16.62.2` and `Linters`/`Frappe Linter` run `49144732931` failed at pre-commit. Today's working tree after `03f26a8` has **10** `test_` methods in `test_workspace_theme.py` (7 at tag `v2.0.1`) and **no `test_list_settings.py` at all** — **unexecuted on bench here**.
> 2. **Where `12 tests ... (skipped=3)` belongs:** the explicit **`Ran 12 tests in 5.279s — OK (skipped=3)`** line in §1.8 is from the operator's **`site1.local` run on 2026-12-03** — **12 tests total in runner, 3 skipped** (3 v15 `total_fields` methods in `test_list_settings.py`), not 12 passed + 3 skipped. For **CI** (`47212198828`), §1.7 explicitly says its `Run Tests` step exited `0` while *"exact `run-tests` stdout (test counts) is not available here"* — so never attribute the `12`/`skipped=3` numbers to CI stdout.
> 3. **Socket.IO on `site1.local` — timeline:** §§1.8/2/5/7 below correctly describe socketio as broken/unresolved **during the recorded 2026-12-03 run**. Per the published **`v2.0.0` GitHub release body** (published `2026-12-04`), its operator later fixed socketio on that bench *"after the original validation run"* by linking `node` into supervisor's PATH, while stating **realtime still was not exercised end-to-end**. Current status on `site1.local` has not been re-checked on 2026-12-21.
> 4. **Offline Desk counts:** §1.1's 26 pass / 1 skip (27 total) was 2026-12-03's local suite without Chromium; **current tree (measured 2026-12-21, §0)** has **41 tests total** — **41 pass / 0 skip** with `CHROMIUM_PATH` and **32 pass / 9 skip** without `CHROMIUM_PATH`. Also note `bench run-tests` on `site1.local` skipped tests via `frappe.db.savepoint` etc. (historical 3 skips in `test_list_settings.py`), and testing on any site requires `allow_tests` or env `CI` (`frappe/commands/testing.py:374–380` — not a `test_` site-name check).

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

[2026-12-21 note — historical §1.1 below:] On 2026-12-03 `tests/desk` had **4** `.cjs` files and 27 tests total (26 pass, 1 skip at that point). Today (`2026-12-21`) there are **8** `.cjs` files and 41 tests (41 pass, 0 skip with `CHROMIUM_PATH`). The coverage paragraph below is **2026-12-03** coverage (it mentions `min-width tracking`, `refresh_columns` rebuild and `apply_column_widths` behavior that were **removed** post-`2.0.1`).

Files (2026-12-03 — historical 4 files): `tests/desk/{desk.test.cjs, list-settings.test.cjs, browser-layout.test.cjs, siraj-elevate.test.cjs}`.
Historical 2026-12-03 coverage: boot/SPA locale sync (LTR+RTL), tab-local preview + realtime refresh + end-preview, dirty-form guard for language switching, success/failure language-save paths, user-menu injection (idempotent, inserted before Logout, icon/label, works when the sidebar class loads after the bundle), scroll-container activation, min-width tracking (tag visibility, resized columns), native-handle keyboard enhancement (arrows, Shift-steps, clamping at 50/400px, Home/double-click reset, `aria-*` attributes, RTL direction), `refresh_columns` field rebuild, late ListView-class installation and idempotent double-wrap.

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

## 2. What was NOT executed — historical table as recorded 2026-12-03 (statuses are 2026-12-03, NOT current)

[2026-12-21 note:] In the "Status" column below, **"PASSED twice"** refers **only** to the two 2026-12-03 runs (`CI` on PR #3 run 47212198828 and operator's live bench `site1.local` on `v2.0.0`). None of those bench runs re-tested the post-`2.0.1` hardening. For the current tree's bench status (`test_workspace_theme.py` rewritten and **unexecuted** on bench, `test_list_settings.py` **deleted**), use **[§0](#0-current-test-report--2026-12-21-post-201-hardening)**. The 3 skips in `12 tests, OK (skipped=3)` were the 3 old v15 `total_fields` tests in `test_list_settings.py` (`test_list_settings.py` no longer exists — deleted post-`2.0.1`).

| Item | Command (staging bench) | Historical status on 2026-12-03 |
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
- **List adapter rewrite (2026-12-03 state)** — in `v2.0.0` wraps touched `setup_columns`/`render_header`/`refresh_columns` and kept `bt-scrollable-list`. *[Superseded 2026-12-21: v4 wraps only `render_header`, removes `bt-scrollable-list`/`--bt-list-min-width`, and never calls `apply_column_widths()`; see §0.]* Native drag remains upstream's code in both.
- **`total_fields` no-op (2026-12-03 state)** — in `v2.0.0` `list_settings.py` was a guarded no-op on v16. *[Superseded 2026-12-21: `business_theme/list_settings.py`, `test_list_settings.py` and the `after_install`/`after_migrate` hooks are deleted completely.]*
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
- [x] Integration tests pass on v16 — **historically verified on 2026-12-03 only** (CI §1.7 and live bench §1.8: 12 tests, OK, 3 v15-only skips). **Not verified for the current post-`2.0.1` `test_workspace_theme.py` on a bench — unexecuted in the 2026-12-21 sandbox (§0).**
- [ ] All critical DocTypes function on v16 — **unverified with production data** (model sync verified on empty site).
- [ ] Regression tests pass on v16 — verified on CI fresh site and live local bench (§1.8); production-clone staging still pending.
- [ ] Browser smoke (RTL/Arabic, language switch, resize persistence, sidebar styles) — **not run yet**; blocked partly by the socketio spawn error for the realtime path.
- [ ] SIRAJ Explorer elevation on a v16.62.2 bench (render, RTL, focus rings, help dialog overlay) — **not run**; offline contract tests pass (§1.9).

Per the engagement rules, this app is **not** claimed production-ready from this workspace alone; staging validation is the release gate.
