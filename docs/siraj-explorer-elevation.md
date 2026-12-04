# SIRAJ Explorer — theme-level elevation

**Status:** implemented in the theme; **not yet validated on the bench** (no Frappe site available during this pass). Verified offline with `tests/desk` (Node, esbuild + linkedom). See §Verification.

The SIRAJ Explorer page (`/app/siraj-explorer`, Frappe v16 custom page
`siraj-explorer` shipped by the `siraj_research` app) gets a visual overhaul
**without touching `siraj_research`**. Every change lives in this theme:

| Piece | Where | What it does |
|---|---|---|
| Elevated design system CSS | `business_theme/public/css/business_theme.bundle.css` ("SIRAJ Explorer elevation" section) | Tokens, tabs, toolbar, map frame, records/inspector/structures cards, focus rings, reduced-motion, RTL logical properties |
| Tab icons enhancer | `business_theme/public/js/siraj_elevate.bundle.js` (imported by `business_theme.bundle.js`) | Injects inline SVG icons (globe / relationship nodes / layers) into the existing `.sx-tabs` buttons, only on the `siraj-explorer` route; idempotent; no-op elsewhere |
| Design reference | `docs/design/siraj-explorer-elevated-mock.png` | Approved visual mock (option 2) |

## Scope contract

- Every CSS rule in the section is scoped to
  `.page-container[data-page-route="siraj-explorer"]`. Frappe v16 renders each
  desk page inside such a container (see `frappe/views/container.js`), so no
  other desk page is affected.
- **Documented exceptions:** `.siraj-help-overlay*` rules are intentionally
  unscoped — that overlay is mounted in a Frappe dialog appended to
  `document.body`, outside the page container. It re-declares the palette
  locally with literal values because the `.siraj-explorer` token scope is not
  in effect there.
- The v15-era wrapper class `.sx-page-elevate` (an in-app JS hook used by the
  in-app build) is **not** used. Page-chrome title styling targets the v16
  desk head directly: the page title is the last breadcrumb crumb,
  `.page-head .es-breadcrumbs__item[aria-current="page"] .es-breadcrumbs__label`
  (verified against frappe v16.62.2 `page.html` + `breadcrumbs.js`), styled as
  a serif display label with a gold flourish.
- **The theme never removes, hides, clips or injects page content.** It has
  no `display: none`, no `visibility: hidden`, no `text-overflow: ellipsis`
  and no text-valued CSS `content`. (Rounded-frame `overflow: hidden` on the
  map canvas, sections and the inspector panel is corner-clipping of frames,
  not hiding; `:not(:empty)` scopes the legend's border/background so an
  empty legend renders as zero-height with no box, without any hiding rule.)
  Where `siraj_research`'s own stylesheet clips (ellipsis on titles, tags,
  labels, connection names, option rows, endpoint names), the elevation
  overrides with wrapping so the themed view shows *more*, never less. The
  app's own show/hide machinery (`.sx-panel-hidden`, `.sd-table[hidden]`,
  `.sd-legend:empty`, the native `<details>` marker, the 480px `.btn-link`
  rule) is the app's own code and is left entirely to the app.
- Direction is "elevate the existing teal/gold identity", not a rebrand:
  deep teal `#0c5e5b`, antique gold `#c69a21`, warm paper surfaces.
- RTL: the section uses logical properties (`inset-inline-start`, etc.) like
  the rest of the theme; the one `[dir="rtl"]` rule keeps `.siraj-chip` row
  order mirrored. Arabic layout was not visually inspected.
- Focus rings and `prefers-reduced-motion` are handled; contrast targets the
  existing token pairs (same family as the rest of the theme) — no formal
  contrast audit was performed.

## What the theme cannot do (and why)

- **Canvas-drawn map content.** Siraj renders the map with Leaflet in
  `preferCanvas` mode: ocean gradient and land polygon fill are
  canvas/JS-side. The deep-teal ocean and sage landmass of the mock are **not
  reproducible** from this app without modifying `siraj_research`. The theme
  instead elevates everything around the canvas: card frames, controls,
  attribution, records, inspector, structures deck.
- **Build string / cache busting.** No `SIRAJ_EXPLORER_BUILD` bump here — the
  asset version token lives in `siraj_research`. After deploying the theme,
  run `bench build` and `bench clear-cache` so the new bundle is picked up.
- **Data-dependent decoration.** No record labels, counts or structure are
  injected; the theme never fabricates content.
- Tab icons rely on `.sx-tabs button` order (Geographic, Relationship,
  Structures). If `siraj_research` changes that markup, icons silently
  no-op by design.

## Verification

Offline (run from `tests/desk`):

```bash
cd tests/desk && npm install && npm test
```

`siraj-elevate.test.cjs` pins: (1) the CSS section exists and every
SIRAJ-class rule is scoped to the page container (or a documented exception);
(2) the enhancer injects exactly one icon per tab only on the
`siraj-explorer` route, idempotently; (3) it no-ops on other routes and when
markup is missing; (4) the section contains **no** hiding, content-clipping
or CSS-injected text (no `display: none`, `visibility: hidden`,
`text-overflow: ellipsis`, non-empty `content`, `-webkit-details-marker`
suppression or rule-level `opacity: 0`). Rounded-frame `overflow: hidden`
is allowed. The other suites (25 passing, 1 skipped — the
Chromium-dependent browser-layout regression, skipped without
`CHROMIUM_PATH`) cover the v16 migration work.

**On the bench (not yet done):** `bench build --app business_theme` (or full
`bench build`), `bench clear-cache`, then open `/app/siraj-explorer` and
check all three tabs (Geographic / Relationship / Structures), the records
list and inspector, the help dialog ("Map tools & hotkeys" — the one
body-mounted overlay), keyboard focus rings, RTL (Arabic), and
`prefers-reduced-motion`. Record the result in `V16_TEST_REPORT.md` before
claiming bench parity.

## Rollback

Remove the "SIRAJ Explorer elevation" section from
`business_theme/public/css/business_theme.bundle.css`, remove the
`siraj_elevate.bundle.js` import from `business_theme.bundle.js` (and delete
the file), rebuild. No data, no DocTypes, no hooks change.
