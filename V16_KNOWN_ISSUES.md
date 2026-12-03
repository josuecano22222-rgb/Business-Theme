# Business Theme — v16.62.2 Known Issues & Limitations

**Date:** 2026-12-03 · **Scope:** this branch, target Frappe v16.62.2.
Classifications: **CONFIRMED** (observed here or source-verified in v16.62.2) · **EXPECTED** (documented framework behavior) · **RISK** (not yet observed; plausible) · **OUT OF SCOPE**.

## 1. CONFIRMED

1. **CI on PR #3 validated the app on a fresh, empty v16.62.2 site** (install, `bench build`, `run-tests` — all green; see `V16_TEST_REPORT.md` §1.7). It has **not** been validated against a migrated v15 production clone, in a browser, or with real data. Calling this production-ready before the WP10 staging matrix passes would be fabrication. *(Discovery method: inspection + executed unit/static checks + GitHub Actions run 47212198828.)*
2. **`browser-layout.test.cjs` is skipped in this workspace** (`CHROMIUM_PATH` unset). The Chromium fixture asserts real flex/grid rendering of a hand-written v16 markup fixture once a binary is provided; until someone runs it, wide-list rendering is **not** validated even at fixture level.
3. **Frappe integration tests have not executed** anywhere (no v16 bench/site/DB in this environment). The rewritten `IntegrationTestCase` files are compile-checked only.
4. **`bench build` has not been executed.** esbuild bundle synthesis passed, but the v16 asset pipeline (hashing, manifest, CSP/`script-src`, RTL emission) is unverified.
5. **`frappe.cache` vs `frappe.cache()`**: v16.62.2 source shows `frappe.cache` is the supported property. The app uses it. The legacy call form is *deprecated*, not removed — see v15 path retention notes. **RISK (low):** if any downstream custom code calls `frappe.cache()` against v16, it still works today but will warn; not this app's concern, noted for operators.
6. **Native list column resize shares width state per DocType** (`List View Settings.fields[].width` in the site DB) and **removes the old `total_fields` cap knob**. Anyone previously relying on per-user browser-local widths loses them (they were localStorage keys; v16 ignores them). This is a **documented breaking change**, not a regression.
7. **Arabic strings were extended to 24 entries but are unrendered on v16** — `translations/ar.csv` correctness (plural forms, HTML in strings) is unverified in a real ar-RTL Desk.
8. **`.desk-sidebar`-era CSS contracts in downstream site customizations will silently stop matching.** The theme emits `body.bt-desk .body-sidebar` on v16; any external CSS/JS keyed on the old class names must be ported. Search your sites' custom CSS/JS and app code before deploying.

## 2. EXPECTED (framework behavior, not defects)

9. **Default sort for `modified` is gone; v16 orders by `creation`** when `sort_field` is unspecified. The app pins `sort_field: "modified"` in list settings, so list ordering for theme-related lists is unchanged. Other DocTypes' ordering changing after the framework upgrade is Frappe's migration of core, not this app.
10. **`/app` → `/desk` route redirect**: direct `/app/...` links now 301 to `/desk/...` in v16. Bookmarks in documentation or external integrations pointing at `/app` still work but should be updated.
11. **`FrappeTestCase` deprecation** — v15 code using it still runs but warns; this app uses `IntegrationTestCase`.
12. **`total_fields` Property Setter left in place** by this migration — it is inert on v16. Removing it requires an explicit `Property Setter` deletion + site approval; deliberately **not** automated. Deletion is safe before or after cutover, but is an operator decision.
13. **Theme realtime updates depend on socketio**: two sessions, theme change in one, other refreshes within seconds. If socketio is misconfigured (reverse proxy websocket headers), the second session only sees the change after reload. Not a bug; check `bench doctor` if reported.
14. **bootinfo is generated per session**; theme preview works per user. No cross-user leakage by design (boot carries the user's preview or null).

## 3. RISKS (watch items; validate on staging)

15. **`.body-sidebar` class is not extensible API either.** v16 renamed `.desk-sidebar`→`.body-sidebar` once already; a future v16 minor/major may churn it again. The compiler centralizes all targets in `theme.py::_TARGETS` — triage a future rename there rather than across files. Pin the Frappe minor in production and audit on every upgrade.
16. **User-menu injection is a DOM-level wrap** of `user_menu_options()` / `frappe.ui.Dropdown`. Any upstream redesign of the dock avatar menu (markup, roles, ordering) can break label injection or reorder items. The adapter is defensive (idempotent, existence-checked), but visual ordering can only be confirmed in a live Desk.
17. **Native resize handle behavior under `dir="rtl"`** is RTL-aware upstream, but **keyboard enhancement math** (arrow direction flips) is only unit-verified at fixture level, not in real Arabic Desk. Verify manually.
18. **`bench migrate` on v16 against a v15-cloned DB** performs real schema/metadata work owned by the framework; failures there are framework/data issues. The rollback path is restore-from-backup; there is no app-side fix. Staging must rehearse it.
19. **`tabSingles` restore edge**: if a site uses `single`-type DocTypes heavily, the DB restore must include `tabSingles` — it does in a full `bench backup --with-files`, but a partial restore (SQL dump only) can drop single settings. Follow `V16_ROLLBACK_GUIDE.md` exactly.
20. **Translation CSV drift**: new UI strings added to JS/Python after this migration must be appended to `translations/ar.csv` manually (there is no automated extraction gate in CI for ar). Low severity; Arabic UI remains usable with English fallbacks for missing keys.
21. **Redis restart visibility**: after restore, stale `bootinfo` hashes are revision-matched and self-heal; worst case is one extra cache rebuild. Flushing the wrong Redis logical DB on a shared instance can evict other apps' caches — coordinate or use `bench clear-cache` only.
22. **Chromium-layout fixture rot** (if enabled in CI): the fixture models v16 markup by hand; when upstream changes DOM structure, the fixture can pass while the real app breaks. Treat it as a smoke layer, never as the compatibility proof.

## 4. OUT OF SCOPE (unchanged / intentionally not done)

23. **ERPNext compatibility** — this app does not depend on ERPNext. v16 ERPNext migration is a separate project; do not co-mingle.
24. **Website/portal theming** — the theme targets the Desk only; `/www` routes, login page, and portal are untouched by design.
25. **Multi-site/shared-bench isolation testing** — not performed; assume standard Frappe single-bench topology.
26. **Performance benchmarking** — no load tests were run (no v16 environment). The theme adds negligible work (one bootinfo pass + one bundle), but there are no numbers to cite.
27. **Security scan of upstream** — Frappe's own security posture is inherited; no independent audit was performed. App-specific surfaces (custom CSS sandboxing, `url()` rejection, settings-key allowlist, `!important` ban) **are** enforced and unit-smoked; see `V16_COMPATIBILITY_REPORT.md` §security.
28. **Backward compatibility of the preview API** — internal `_apply_preview` is not a public API; no stability promise.

## 5. Deprecation / removal ledger (app code touched by this migration)

| Artifact | State |
|---|---|
| `frappe.cache()` call form | replaced by `frappe.cache` (v16 property) |
| `FrappeTestCase` | replaced by `IntegrationTestCase` |
| `.desk-sidebar` selector targets | replaced by `.body-sidebar` |
| `.selected` sidebar state class | replaced by `.active-sidebar` |
| `#toolbar-user` / legacy toolbar | replaced by dock avatar menu + `user_menu_options()` |
| `total_fields` field (List View Settings) | removed upstream; adapter no-ops on v16 |
| `localStorage` list widths | replaced by native `fields[].width` persistence |
| `Business Theme` v15 bundle paths | unchanged paths, v16 content |

## 6. Release-gate checklist derived from this list

- [ ] Staging bench on exactly v16.62.2, Python 3.14, Node 24.
- [ ] `bench migrate` ×2 (second run no-op) + `run-tests --app business_theme` green.
- [ ] `bench build --apps business_theme` clean; hashed assets served; no 404s.
- [ ] Desk smoke: LTR + RTL/Arabic, 4 sidebar styles × default/comfortable densities, language switch round-trip, list resize persistence + keyboard, realtime theme propagation.
- [ ] Downstream custom CSS/JS grep for `.desk-sidebar`, `#toolbar-user`, `.selected` — all ported.
- [ ] Backup verified by test-restore before production window; rollback rehearsed.
- [ ] Operator decision recorded on the inert `total_fields` Property Setter (keep vs delete).
- [ ] This document re-read at release sign-off; §3 risks all observed or explicitly waived in writing.
