# SIRAJ Explorer — theme-level elevation

**Status:** implemented in the theme's CSS and bundled JavaScript; **not validated on a live Frappe bench or against live `siraj_research` markup** (this hardening sandbox has no Frappe site, no MariaDB/Redis, no `bench` CLI and no `siraj_research` app source or DOM). Verified offline on **2026-12-21** with Node (`vm`/linkedom CSS contract checks in `tests/desk/siraj-elevate.test.cjs` and the other `tests/desk/*.test.cjs` suites). The `siraj-elevate.test.cjs` fixtures use **hand-written `.sx-tabs` markup fixtures** modelling the expected tab buttons, **not** captured live DOM from a running `siraj_research` page. See §Verification for exact measured numbers.

The SIRAJ Explorer page (`/desk/siraj-explorer` (or `/app/siraj-explorer` — Frappe v16.62.2's `hooks.py` redirect rule `/app/(.*)` → `/desk/\1` redirects `/app/...` to `/desk/...`); custom page route `siraj-explorer` shipped by the external `siraj_research` app) receives a visual elevation layer **without touching `siraj_research`**. Every change lives in this theme:

| Piece | Where | What it does |
|---|---|---|
| Elevated design system CSS | `business_theme/public/css/business_theme.bundle.css` ("SIRAJ Explorer elevation" section — placed **last** in the stylesheet so cross-app sections come earlier and nothing is appended after it) | Tokens, tabs, toolbar, map frame, records/inspector/structures cards, focus rings, reduced-motion, RTL logical properties |
| Tab icons enhancer | `business_theme/public/js/siraj_elevate.bundle.js` (imported by `business_theme.bundle.js`) | Injects inline SVG icons (globe / relationship nodes / layers) at the start of matching `.sx-tabs button` elements **matched by label text (not button position)**, only on route `siraj-explorer` **and** inside `.page-container[data-page-route="siraj-explorer"]`; idempotent; no-op elsewhere |
| Design reference | `docs/design/siraj-explorer-elevated-mock.png` | Approved visual mock (option 2) — reference image only, not a screenshot of a live render |

## Scope contract

- **Route gate + DOM scope gate (both required by the JS enhancer):**
  - `on_siraj_page()` calls `frappe.get_route()` inside `try/catch` and returns `true` only when the result is an array whose first element (`route[0]`) is `"siraj-explorer"`. Missing `frappe`, missing `get_route` or a thrown route error → returns `false` (no-op).
  - `try_decorate()` also queries only `${SCOPE} .sx-tabs` where `SCOPE = '.page-container[data-page-route="siraj-explorer"]'` and decorates `button` children of `.sx-tabs`. Buttons outside that container or while `frappe.get_route()[0] !== "siraj-explorer"` are never touched.
  - CSS in the "SIRAJ Explorer elevation" section is likewise scoped to `.page-container[data-page-route="siraj-explorer"]` (with the documented `.siraj-help-*` exception below), so no other Desk page receives SIRAJ tab styling.
- **Documented CSS exceptions:** the help overlay and its parts mounted in a Frappe dialog appended to `document.body` (outside the page container) are intentionally unscoped by page route and re-declare the palette locally with literal values because the `.siraj-explorer` token scope is not in effect there. In `siraj-elevate.test.cjs` (`UNSCOPED_ALLOW`), the **only** unscoped selectors allowed for classes matching `\.(sx|sd|siraj)[A-Za-z0-9_-]` in the SIRAJ slice (from the last `/*` before the `SIRAJ Explorer elevation` banner to EOF — so SIRAJ **is** the last section in the stylesheet) are selectors matching `/^\.siraj-help-overlay/`, `/^\.siraj-help-glyph/` and `/^\.siraj-help-label/`; all other SIRAJ-class selectors must contain `SCOPE` (`.page-container[data-page-route="siraj-explorer"]`).
- **Label-based tab icons (post-`2.0.1` hardening — no longer positional):**
  - Labels come from `button.textContent`, normalized by collapsing all whitespace runs (`\s+` → single space), `.trim()` and `.toLowerCase()`. Empty normalized labels get no icon.
  - A button receives an icon when its normalized label **includes** (substring match, case-insensitive) one of:
    1. Geographic icon (`ICONS[0]`, globe SVG): `"geograph"` or Arabic stem `"الجغراف"` (matches Arabic `"الجغرافية"` etc.);
    2. Relationship icon (`ICONS[1]`, three connected nodes SVG): `"relationship"` or Arabic stem `"علاق"` (covers `"العلاقات"`/`"علاقات"` variants);
    3. Structure icon (`ICONS[2]`, stacked layers SVG): `"structure"`, `"هيكل"` or `"هياكل"` (covers plural variations of structure/structures).
  - Because matching is by **label text, not position**, buttons with extra leading counters, reordered tabs or extra unrelated tabs do not receive the wrong icon. Buttons whose labels match none of these patterns are left untouched.
  - **Labels are never changed or hidden:** icons are inserted via `button.insertAdjacentHTML("afterbegin", svg)` — prepended once as the first child; no text nodes are rewritten, removed, or wrapped. Marked buttons carry `data-bt-elevate-icon="1"`, which also makes decoration **idempotent** (re-running checks `data-bt-elevate-icon` / `dataset.btElevateIcon` and skips already-decorated buttons).
  - Icons are inline SVG with `viewBox="0 0 24 24"`, `stroke="currentColor"`, `aria-hidden="true"` and `focusable="false"`, so screen readers do not announce decorative graphics twice.
- **Execution / retry lifecycle (no `setInterval` polling):**
  - `schedule()` runs:
    1. immediately on module evaluation (safe on partial DOM — nothing found means nothing done);
    2. on `DOMContentLoaded` (`{ once: true }` via `document.addEventListener` when `document` is available);
    3. on `frappe.router.on("change", schedule)` when `frappe.router` exists;
    4. on jQuery `$(document).on("page-change", schedule)` when global `$` is a function.
  - `schedule()` clears any pending `retryTimer` (`clearTimeout` guarded by `typeof clearTimeout === "function"`), returns early if no longer on `siraj-explorer`, calls `try_decorate()` immediately, and then schedules **one coalesced** `setTimeout(..., 150)` retry (150 ms `RETRY_MS`) for SIRAJ's async render — guarded by `typeof setTimeout === "function"`. Bursts of events reset the same timer rather than stacking timers. **No `setInterval` is used anywhere.** All scheduling and decoration run inside `try/catch` so visual enhancement never breaks Desk navigation.

## Styling-only rules enforced in CSS tests

- **The theme never removes, hides, clips or injects page text in the SIRAJ section.** `siraj-elevate.test.cjs` asserts **no** `display: none` (note: `cross-app-design.test.cjs` only slices `/* Camera Archive 2.0:` up to the SIRAJ banner, so it checks the Camera Archive cross-app section, **not** the SIRAJ section — SIRAJ rules are checked by `siraj-elevate.test.cjs`) (non-comment rule body), **no** `visibility: hidden`, **no** `text-overflow: ellipsis` in SIRAJ rules (we *override* upstream ellipsis with wrapping so the themed view shows *more* text, never less), **no** non-empty CSS `content` strings, **no** `opacity: 0` hiding rules and **no** `-webkit-details-marker` suppression in the SIRAJ section. Rounded-frame `overflow: hidden` (corner-clipping on map/section/inspector frames) is allowed and present. The app's own show/hide machinery (`.sx-panel-hidden`, `.sd-table[hidden]`, `.sd-legend:empty`, native `<details>` marker, narrow-width `.btn-link` rules) belongs to `siraj_research` and is left entirely to the app.
- Direction is "elevate the existing teal/gold identity", not a rebrand: deep teal `#0c5e5b`, antique gold `#c69a21`, warm paper surfaces.
- RTL uses logical properties (`inset-inline-start`, etc.) and `[dir="rtl"]` handling in the section; **Arabic layout has not been visually inspected on a live Desk.**
- Focus rings and `prefers-reduced-motion` are included in CSS; **no formal contrast audit or live keyboard-focus test** has been performed on a running SIRAJ page.
- Cross-app design guard: never write the Camera Archive banner text into the SIRAJ slice and never add rules/comments after the SIRAJ section (cross-app tests slice from Camera Archive banner to SIRAJ banner and from SIRAJ banner to EOF).

## What the theme cannot do (and why)

- **Canvas-drawn map content.** Siraj renders the map with Leaflet in `preferCanvas` mode: ocean gradient and land polygon fill are canvas/JS-side. The deep-teal ocean and sage landmass of the mock are **not reproducible** from theme CSS without modifying `siraj_research`. The theme instead elevates card frames, controls, toolbars, tabs, records, inspector and structures panels around the map.
- **Build string / cache busting.** No `SIRAJ_EXPLORER_BUILD` bump here — the asset version token belongs to `siraj_research`. After deploying the theme on a bench, run `bench build --app business_theme` (or `bench build`), `bench --site <site> clear-cache` and restart production services (`bench restart` or `sudo supervisorctl restart frappe-bench-web:* frappe-bench-workers:*`) so browsers load the new hashed bundle.
- **Data-dependent decoration.** No record labels, counts, KPIs or structure data are fabricated or injected by the theme.
- Tab icons rely on `siraj_research` rendering `<button>` elements inside `${SCOPE} .sx-tabs` with human-readable English or Arabic labels matching the patterns above. If `siraj_research` renames those labels (or uses icon-only buttons with empty text), this enhancer **silently no-ops** by design — zero errors, zero unintended icons. Live `siraj_research` markup could not be inspected in this sandbox, so confirm on a staging bench.

## Verification

### What was actually run offline here (2026-12-21)

From `tests/desk` (after `npm ci` from `package-lock.json`, `esbuild ^0.28.2`):

```bash
cd tests/desk
npm ci
# Full run including Chromium fixtures (9 Playwright tests require CHROMIUM_PATH):
CHROMIUM_PATH=/path/to/chromium npm test
```

Measured on **2026-12-21** in this sandbox (`CHROMIUM_PATH=/tmp/chromium LD_LIBRARY_PATH=/tmp/al2023-libs npm test`): **41 tests, 41 pass, 0 fail, 0 skipped** (which includes `siraj-elevate.test.cjs` = **11 tests**). With `CHROMIUM_PATH` unset, the same command measures **41 tests, 32 pass, 0 fail, 9 skipped**. (For historical comparison only: on **2026-12-03**, an earlier pass reported 25 pass / 1 skipped at 26 tests and 26 pass / 1 skipped at 27 tests — superseded and unrelated to the 2026-12-21 measurements.)

`siraj-elevate.test.cjs` (**11 tests** — four CSS/JS file-source tests (#1–#3 and #11) plus seven `vm` enhancer test cases (#4–#10) executing `siraj_elevate.bundle.js` via `vm.runInContext` inside a Node `vm` context with linkedom `document`/`window`, stub `frappe` (`get_route`, `router.on`) and `$` emitter, `setTimeout`/`clearTimeout` timers, and parsed blocks from the SIRAJ section of `business_theme.bundle.css`) pins the following **11 tests, listed below in their exact on-disk order and with their exact `test("...")` names**:

1. Bundle CSS contains the SIRAJ elevation banner: `css` matches `/SIRAJ Explorer elevation/` (`bundle CSS contains the SIRAJ elevation section`).
2. Every selector in that banner section's rule preludes (from the banner comment's opening `/*` to end of CSS, `/* ... */` comments stripped; asserts `rules.length > 100` rule blocks) whose prelude matches class regex `/\.(sx|sd|siraj)[A-Za-z0-9_-]/` must either contain `SCOPE` (`.page-container[data-page-route="siraj-explorer"]`) or match one of `UNSCOPED_ALLOW` (`/^\.siraj-help-overlay/`, `/^\.siraj-help-glyph/`, `/^\.siraj-help-label/` — help-overlay classes allowed unscoped); `offenders` must deep-equal `[]` (`every SIRAJ-class rule is scoped to the siraj-explorer page container`).
3. Bundle JS source `business_theme/public/js/business_theme.bundle.js` matches `/import "\.\/siraj_elevate\.bundle\.js";/` (`the bundle JS imports the SIRAJ enhancer`).
4. Enhancer injects one icon per known label on route `siraj-explorer` inside `SCOPE`, keeps label text intact (`textContent` equal to original label strings, `svg` as first child) and stays idempotent across a burst of 15 router `change` + 15 `page-change` events with a 150 ms timer (`querySelectorAll('svg').length` stays 3) (`enhancer injects one icon per label on the siraj-explorer page, preserves labels and stays idempotent`).
5. Icons follow label text, not button position — verified on reversed and shuffled tab orders (`icons follow labels, not positions: reversed and shuffled tab orders`).
6. Arabic labels get matching icons with the exact Arabic text intact (`Arabic labels get matching icons with exact Arabic text intact`).
7. Unknown labels and mixed known/unknown tab sets decorate only the known labels (`unknown labels and mixed known/unknown tabs only decorate the known labels`).
8. Enhancer is a no-op on other routes OR outside `data-page-route="siraj-explorer"` containers (`enhancer is a no-op on other routes OR outside data-page-route=siraj-explorer containers`).
9. Route changes gate decoration and pending retries do nothing after navigating away checks both route-change triggers decoration and that a pending 150 ms timer firing after `setRoute(['Workspaces'])` does not inject even when buttons are inserted into a matching container, because `try_decorate()` re-checks `on_siraj_page()` at execution time (`route changes gate decoration and pending retries do nothing after navigating away`).
10. Enhancer is a no-op when `siraj-explorer` markup has no tabs at all (`enhancer is a no-op when siraj-explorer markup has no tabs at all`).
11. Elevation section never hides, ellipsises or injects text into page content: on the parsed rules (asserts `rules.length > 50`) no rule prelude/body matches `display: none`, `visibility: hidden`, `text-overflow: ellipsis`, non-empty double- or single-quoted `content` (`/content\s*:\s*"[^"]+"/` and its single-quote equivalent — decorative empty `content: ""` is allowed), `-webkit-details-marker`, or bare `opacity: 0` (`/opacity\s*:\s*0(?![\d.])/`, so `opacity: 0.5` passes); rounded-frame `overflow: hidden` on map canvas/sections/aside is explicitly allowed as layout (`elevation never hides, clips, or injects text into page content`).

All 11 of those are **fixture/contract tests only** — they do not prove how live `siraj_research` renders.

### On a real bench (NOT yet done — required before claiming bench/live parity)

On a staging bench on Frappe v16.62.2 with `siraj_research` installed:

```bash
bench build --app business_theme
bench --site <staging-site> clear-cache
# Restart production workers/web with bench restart or supervisorctl; hard-refresh browser.
```

Then open `/desk/siraj-explorer` (or `/app/siraj-explorer`, which redirects to `/desk/siraj-explorer` in v16; navigate away and back via SPA links to test `change` / `page-change` + 150 ms retry) and check:

- All three tabs (Geographic / الجغرافية, Relationship / العلاقات, Structures / الهيكل or actual labels — inspect the real button labels in DevTools to confirm which stems match).
- Records list, inspector, structures deck and toolbar layout in LTR and Arabic RTL (`dir="rtl"`).
- The help dialog ("Map tools & hotkeys" — the body-mounted `.siraj-help-overlay` outside the page container): confirm it is styled and readable while scoped rules don't bleed into other dialogs.
- Keyboard focus rings, `prefers-reduced-motion` emulation, and that buttons' label text and click handlers behave natively.
- `frappe.get_route()` values when navigating to `/app/siraj-explorer` vs `/desk/siraj-explorer` (Frappe v16 route array should start with `"siraj-explorer"` — confirm on the installed version).

Only after recording those results in `V16_TEST_REPORT.md` may anyone claim SIRAJ Explorer live/bench parity. **This report currently states: NOT rendered on a live bench.**

## Rollback

For an ordinary rollback to a previous app release, check out the prior `business_theme` ref as in `V16_ROLLBACK_GUIDE.md` §4 and run `bench build --app business_theme`. Only if you want to strip SIRAJ elevation permanently in a code change: remove the "SIRAJ Explorer elevation" section from `business_theme/public/css/business_theme.bundle.css`, remove the `siraj_elevate.bundle.js` import from `business_theme.bundle.js` (and delete `business_theme/public/js/siraj_elevate.bundle.js` and its tests), run `bench build --app business_theme` on the target bench. No database schema, DocType or migration state changes. Note: cross-app CSS tests in `tests/desk` assert the SIRAJ section's presence and position, so update those tests in the same commit if removing the section permanently.
