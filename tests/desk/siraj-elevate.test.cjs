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
  const { document, window } = parseHTML(
    `<html><head></head><body>${pageHtml}</body></html>`
  );
  let currentRoute = route;
  const events = {};
  const emitter = {
    on: (name, fn) => {
      events[name] = fn;
    },
  };
  const frappe = { router: emitter, get_route: () => currentRoute };
  const context = vm.createContext({
    document,
    window,
    frappe,
    $: () => emitter,
    setTimeout,
    clearTimeout,
    __: (s) => s,
  });
  vm.runInContext(enhancer, context);
  return {
    document,
    events,
    frappe,
    setRoute: (next) => {
      currentRoute = next;
    },
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function tabHtml(labels, extraAttrs = "") {
  const buttons = labels
    .map((label) => `<button type="button" ${extraAttrs}>${label}</button>`)
    .join("");
  return `<div class="page-container" data-page-route="siraj-explorer"><div class="siraj-explorer"><div class="sx-tabs">${buttons}</div></div></div>`;
}

// Signatures unique to each of the 3 SVG icons in siraj_elevate.bundle.js.
const GEO_SIG = 'r="9"'; // globe outline circle
const REL_SIG = 'cx="18" cy="18"'; // relationship third node
const STR_SIG = "m12 3 8.5 4.5L12 12 3.5 7.5 12 3z"; // layers top diamond

test("enhancer injects one icon per label on the siraj-explorer page, preserves labels and stays idempotent", async () => {
  const { document, events } = desk(
    ["siraj-explorer"],
    tabHtml(["Geographic map", "Relationship map", "Structures"])
  );
  await sleep(250);
  const buttons = [...document.querySelectorAll(`${SCOPE} .sx-tabs button`)];
  assert.equal(buttons.length, 3);
  const expectedLabels = ["Geographic map", "Relationship map", "Structures"];
  const expectedSigs = [GEO_SIG, REL_SIG, STR_SIG];
  for (let i = 0; i < 3; i++) {
    assert.equal(buttons[i].getAttribute("data-bt-elevate-icon"), "1");
    assert.equal(buttons[i].querySelectorAll("svg").length, 1);
    assert.ok(
      buttons[i].querySelector("svg").outerHTML.includes(expectedSigs[i]),
      `button ${i} should carry its label's icon`
    );
    assert.equal(buttons[i].firstElementChild.tagName.toLowerCase(), "svg");
    assert.equal(
      buttons[i].textContent,
      expectedLabels[i],
      "label text must be untouched"
    );
  }

  // Burst of router and page-change events must not duplicate icons.
  for (let i = 0; i < 15; i++) {
    events.change();
    events["page-change"]();
  }
  await sleep(250);
  for (const b of document.querySelectorAll(`${SCOPE} .sx-tabs button`)) {
    assert.equal(b.querySelectorAll("svg").length, 1);
  }
  assert.equal(document.querySelectorAll("svg").length, 3);
});

test("icons follow labels, not positions: reversed and shuffled tab orders", async () => {
  const { document } = desk(
    ["siraj-explorer"],
    tabHtml(["Structures", "Relationship map", "Geographic map"])
  );
  await sleep(200);
  let buttons = [...document.querySelectorAll(`${SCOPE} .sx-tabs button`)];
  assert.ok(buttons[0].querySelector("svg").outerHTML.includes(STR_SIG));
  assert.ok(buttons[1].querySelector("svg").outerHTML.includes(REL_SIG));
  assert.ok(buttons[2].querySelector("svg").outerHTML.includes(GEO_SIG));

  const shuffled = desk(
    ["siraj-explorer"],
    tabHtml([
      "Geographic overview",
      "Relationship network",
      "Organizational structure",
    ])
  );
  await sleep(200);
  buttons = [...shuffled.document.querySelectorAll(`${SCOPE} .sx-tabs button`)];
  assert.ok(buttons[0].querySelector("svg").outerHTML.includes(GEO_SIG));
  assert.ok(buttons[1].querySelector("svg").outerHTML.includes(REL_SIG));
  assert.ok(buttons[2].querySelector("svg").outerHTML.includes(STR_SIG));
});

test("Arabic labels get matching icons with exact Arabic text intact", async () => {
  const labels = ["الجغرافيا", "خريطة العلاقات", "الهياكل"];
  const { document } = desk(["siraj-explorer"], tabHtml(labels));
  await sleep(200);
  const buttons = [...document.querySelectorAll(`${SCOPE} .sx-tabs button`)];
  assert.ok(buttons[0].querySelector("svg").outerHTML.includes(GEO_SIG));
  assert.ok(buttons[1].querySelector("svg").outerHTML.includes(REL_SIG));
  assert.ok(buttons[2].querySelector("svg").outerHTML.includes(STR_SIG));
  for (let i = 0; i < 3; i++) {
    assert.equal(buttons[i].textContent, labels[i]);
    assert.equal(buttons[i].querySelectorAll("svg").length, 1);
  }

  // Singular 'هيكل' variant also matches structure icon.
  const singular = desk(["siraj-explorer"], tabHtml(["الهيكل"]));
  await sleep(200);
  assert.ok(
    singular.document
      .querySelector(`${SCOPE} .sx-tabs button svg`)
      .outerHTML.includes(STR_SIG)
  );
});

test("unknown labels and mixed known/unknown tabs only decorate the known labels", async () => {
  const { document } = desk(["siraj-explorer"], tabHtml(["Overview"]));
  await sleep(250);
  assert.equal(document.querySelectorAll("svg").length, 0);
  assert.equal(document.querySelectorAll("[data-bt-elevate-icon]").length, 0);

  const mixed = desk(
    ["siraj-explorer"],
    tabHtml(["Geographic map", "Overview", "Reports"])
  );
  await sleep(250);
  const buttons = [
    ...mixed.document.querySelectorAll(`${SCOPE} .sx-tabs button`),
  ];
  assert.equal(buttons[0].querySelectorAll("svg").length, 1);
  assert.equal(buttons[1].querySelectorAll("svg").length, 0);
  assert.equal(buttons[1].getAttribute("data-bt-elevate-icon"), null);
  assert.equal(buttons[2].querySelectorAll("svg").length, 0);
});

test("enhancer is a no-op on other routes OR outside data-page-route=siraj-explorer containers", async () => {
  // 1. Other route + other page-container.
  const a = desk(
    ["Workspaces"],
    '<div class="page-container" data-page-route="Workspaces"><div class="sx-tabs"><button>Geographic map</button></div></div>'
  );
  // 2. Correct route name, but markup is outside .page-container[data-page-route="siraj-explorer"].
  const b = desk(
    ["siraj-explorer"],
    '<div class="page-container" data-page-route="Other"><div class="sx-tabs"><button>Geographic map</button></div></div>' +
      '<div class="modal"><div class="sx-tabs"><button>Relationship map</button></div></div>'
  );
  // 3. Correct route, missing .sx-tabs at load, SIRAJ injects tabs asynchronously later.
  const c = desk(
    ["siraj-explorer"],
    '<div class="page-container" data-page-route="siraj-explorer"><div class="siraj-explorer"><p>No tabs yet</p></div></div>'
  );
  // 4. Correct route, tabs exist immediately + a decoy container outside scope on the SAME page.
  const d = desk(
    ["siraj-explorer"],
    tabHtml(["Geographic map"]) +
      '<div id="outside"><div class="sx-tabs"><button>Geographic map</button></div></div>'
  );

  for (const env of [a, b]) {
    await sleep(220);
    assert.equal(env.document.querySelectorAll("svg").length, 0);
  }

  await sleep(30);
  c.document.querySelector('[data-page-route="siraj-explorer"]').innerHTML =
    '<div class="sx-tabs"><button>Structures</button></div>';
  c.events.change();
  await sleep(220);
  assert.equal(
    c.document.querySelectorAll(`${SCOPE} .sx-tabs button svg`).length,
    1,
    "coalesced retry picks up SIRAJ tabs mounted slightly after initial run"
  );

  await sleep(220);
  assert.equal(d.document.querySelectorAll(`${SCOPE} svg`).length, 1);
  assert.equal(d.document.querySelectorAll("#outside svg").length, 0);
});

test("route changes gate decoration and pending retries do nothing after navigating away", async () => {
  const env = desk(
    ["Workspaces"],
    tabHtml(["Geographic map", "Relationship map", "Structures"])
  );
  await sleep(200);
  assert.equal(env.document.querySelectorAll("svg").length, 0);

  // Navigate to siraj-explorer -> router "change" event triggers decoration.
  env.setRoute(["siraj-explorer"]);
  env.events.change();
  await sleep(200);
  assert.equal(env.document.querySelectorAll("svg").length, 3);

  // Fresh buttons injected while navigating away immediately after an event burst.
  const fresh = desk(
    ["siraj-explorer"],
    '<div class="page-container" data-page-route="siraj-explorer"></div>'
  );
  fresh.events.change(); // immediate pass finds nothing; schedules +150ms retry
  fresh.setRoute(["Workspaces"]); // navigate away BEFORE retry fires
  fresh.document
    .querySelector('[data-page-route="siraj-explorer"]')
    .insertAdjacentHTML(
      "afterbegin",
      '<div class="sx-tabs"><button>Geographic map</button></div>'
    );
  await sleep(220);
  assert.equal(fresh.document.querySelectorAll("svg").length, 0);
});

test("enhancer is a no-op when siraj-explorer markup has no tabs at all", async () => {
  const { document } = desk(
    ["siraj-explorer"],
    '<div class="page-container" data-page-route="siraj-explorer"><div class="siraj-explorer"><p>No tabs here</p></div></div>'
  );
  await sleep(250);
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
