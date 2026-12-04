// The SIRAJ Explorer elevation lives in the theme and must never affect other
// desk pages or any other app. These tests pin the scope contract:
//   1. CSS: every SIRAJ-class rule in business_theme.bundle.css is scoped to
//      .page-container[data-page-route="siraj-explorer"] (or is one of the
//      documented body-mounted exceptions).
//   2. Desk enhancer: icons are injected only on the siraj-explorer page,
//      only into .sx-tabs buttons, and are idempotent.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { parseHTML } = require("linkedom");

const app = path.resolve(__dirname, "../../business_theme");
const css = fs.readFileSync(
  path.join(app, "public/css/business_theme.bundle.css"),
  "utf8"
);
const enhancer = fs.readFileSync(
  path.join(app, "public/js/siraj_elevate.bundle.js"),
  "utf8"
);

const SCOPE = '.page-container[data-page-route="siraj-explorer"]';
const UNSCOPED_ALLOW = [
  /^\.siraj-help-overlay/,
  /^\.siraj-help-glyph/,
  /^\.siraj-help-label/,
];
const SIRAJ_MARKER = /SIRAJ Explorer elevation/;
// Class prefixes the elevation styles (see the bundle section).
const SIRAJ_CLASS = /\.(sx|sd|siraj)[A-Za-z0-9_-]/;

function topLevelBlocks(source) {
  const blocks = [];
  let current = "";
  let depth = 0;
  for (const ch of source) {
    current += ch;
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        blocks.push(current);
        current = "";
      }
    }
  }
  return blocks;
}

function ruleBlocks(source) {
  const out = [];
  for (const block of topLevelBlocks(source)) {
    const match = /^([^{]*)\{(.*)\}\s*$/s.exec(block.trim());
    if (!match) continue;
    const prelude = match[1].trim();
    if (prelude.startsWith("@media") || prelude.startsWith("@supports")) {
      out.push(...ruleBlocks(match[2]));
    } else if (!prelude.startsWith("@")) {
      out.push({ prelude, body: match[2] });
    }
    // @keyframes bodies use from/to/% selectors — never class selectors.
  }
  return out;
}

test("bundle CSS contains the SIRAJ elevation section", () => {
  assert.match(css, SIRAJ_MARKER);
});

test("every SIRAJ-class rule is scoped to the siraj-explorer page container", () => {
  // The marker sits inside the section's banner comment; back up to the
  // comment's opening delimiter so comment-stripping sees a balanced banner.
  const markerIndex = css.search(SIRAJ_MARKER);
  const bannerStart = css.lastIndexOf("/*", markerIndex);
  const sirajSection = css.slice(bannerStart).replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = ruleBlocks(sirajSection);
  assert.ok(
    rules.length > 100,
    `expected the full section, got ${rules.length} rules`
  );
  const offenders = [];
  for (const { prelude } of rules) {
    if (!SIRAJ_CLASS.test(prelude)) continue;
    const selectors = prelude.split(",").map((part) => part.trim());
    for (const selector of selectors) {
      if (UNSCOPED_ALLOW.some((pattern) => pattern.test(selector))) continue;
      if (selector.includes(SCOPE)) continue;
      offenders.push(selector);
    }
  }
  assert.deepEqual(offenders, []);
});

test("the bundle JS imports the SIRAJ enhancer", () => {
  const bundle = fs.readFileSync(
    path.join(app, "public/js/business_theme.bundle.js"),
    "utf8"
  );
  assert.match(bundle, /import "\.\/siraj_elevate\.bundle\.js";/);
});

function desk(route, pageHtml) {
  const { document } = parseHTML(
    `<html><head></head><body>${pageHtml}</body></html>`
  );
  const events = {};
  const emitter = {
    on: (name, fn) => {
      events[name] = fn;
    },
  };
  const frappe = { router: emitter, get_route: () => route };
  const window = {};
  const context = vm.createContext({
    document,
    window,
    frappe,
    $: () => emitter,
    setInterval,
    clearInterval,
    __: (s) => s,
  });
  vm.runInContext(enhancer, context);
  return { document, events, frappe };
}

const TABS =
  '<div class="page-container" data-page-route="siraj-explorer"><div class="siraj-explorer"><div class="sx-tabs"><button>Geographic map</button><button>Relationship map</button><button>Structures</button></div></div></div>';

test("enhancer injects one icon per tab on the siraj-explorer page, idempotently", async () => {
  const { document } = desk(["siraj-explorer"], TABS);
  await new Promise((resolve) => setTimeout(resolve, 300));
  const buttons = [...document.querySelectorAll(".sx-tabs button")];
  assert.equal(buttons.length, 3);
  for (const button of buttons) {
    assert.equal(button.dataset.btElevateIcon, "1");
    assert.equal(button.querySelectorAll("svg").length, 1);
    assert.equal(button.firstElementChild.tagName.toLowerCase(), "svg");
  }
  // Idempotent: a second schedule pass must not duplicate icons.
  const frappeReload = document.querySelector(".sx-tabs");
  assert.equal(frappeReload.querySelectorAll("svg").length, 3);
});

test("enhancer is a no-op outside the siraj-explorer page", async () => {
  const { document } = desk(
    ["Workspaces"],
    '<div class="page-container" data-page-route="Workspaces"><div class="sx-tabs"><button>Geographic map</button></div></div>'
  );
  await new Promise((resolve) => setTimeout(resolve, 250));
  assert.equal(document.querySelectorAll(".sx-tabs button svg").length, 0);
  assert.equal(document.querySelectorAll("[data-bt-elevate-icon]").length, 0);
});

test("enhancer leaves page markup untouched when tabs are missing", async () => {
  const { document } = desk(
    ["siraj-explorer"],
    '<div class="page-container" data-page-route="siraj-explorer"><div class="siraj-explorer"><p>No tabs here</p></div></div>'
  );
  await new Promise((resolve) => setTimeout(resolve, 250));
  assert.equal(document.querySelectorAll("svg").length, 0);
  assert.match(document.body.textContent, /No tabs here/);
});

test("elevation never hides, clips, or injects text into page content", () => {
  // Contract added 2026-12-03: the theme may style, lay out, organize, color and
  // typeset — it must not remove or hide interface elements, must not ellipsise
  // text, and must not inject text glyphs via CSS `content`. Rounded-frame
  // `overflow: hidden` (map canvas, sections, aside) is layout, not hiding, and
  // is allowed. Decorative empty-string `content` is allowed.
  const markerIndex = css.search(SIRAJ_MARKER);
  const bannerStart = css.lastIndexOf("/*", markerIndex);
  const sirajSection = css.slice(bannerStart).replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = ruleBlocks(sirajSection);
  assert.ok(rules.length > 50, "elevation section should contain many rules");
  const forbidden = [
    { pattern: /display\s*:\s*none/, what: "display: none" },
    { pattern: /visibility\s*:\s*hidden/, what: "visibility: hidden" },
    { pattern: /text-overflow\s*:\s*ellipsis/, what: "ellipsis clipping" },
    { pattern: /content\s*:\s*"[^"]+"/, what: "injected CSS text" },
    { pattern: /content\s*:\s*'[^']+'/, what: "injected CSS text" },
    {
      pattern: /-webkit-details-marker/,
      what: "suppressed native disclosure marker",
    },
    {
      pattern: /opacity\s*:\s*0(?![\d.])/,
      what: "opacity: 0 (rule-level, not keyframes)",
    },
  ];
  const offenders = [];
  for (const rule of rules) {
    for (const { pattern, what } of forbidden) {
      if (pattern.test(rule.prelude) || pattern.test(rule.body)) {
        offenders.push(`${what} in rule: ${rule.prelude.slice(0, 120)}`);
      }
    }
  }
  assert.deepEqual(offenders, [], "theme must not hide or clip page content");
});
