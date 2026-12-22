// Frappe 16.65 Desk visual contract. Browser coverage uses the same optional
// CHROMIUM_PATH convention as browser-layout.test.cjs; no live bench required.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const esbuild = require("esbuild");
const { chromium } = require("playwright-core");

const css = fs.readFileSync(
  path.resolve(
    __dirname,
    "../../business_theme/public/css/business_theme.bundle.css"
  ),
  "utf8"
);
const section = css.slice(
  css.lastIndexOf("/*", css.indexOf("   Business Theme / Desk design system")),
  css.lastIndexOf("/*", css.indexOf("   SIRAJ Explorer elevation"))
);

test("Desk design layer parses and targets both Frappe tab generations and mobile navigation", () => {
  const result = esbuild.transformSync(css, { loader: "css" });
  assert.equal(result.warnings.length, 0);
  for (const selector of [
    ".page-head",
    ".search-bar input",
    ".comment-input-container .ql-editor",
    ".form-tabs",
    ".es-tabs__tab",
    ".es-tab-buttons",
    ".es-menu",
    'frappe-mobile-nav.desk-mobile-nav [data-slot="mobile-nav"]',
    ".frappe-control.has-error",
    "prefers-reduced-motion",
  ])
    assert.ok(section.includes(selector), `missing ${selector}`);
  // The design layer must not leak onto website pages or bypass theme boot.
  const withoutComments = section.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [...withoutComments.matchAll(/(?:^|\})\s*([^{}]+)\s*\{/gm)];
  for (const [, raw] of rules) {
    const selector = raw.trim();
    if (!selector || selector.startsWith("@")) continue;
    assert.ok(
      selector.split(",\n").every((part) => {
        part = part.trim();
        return (
          part.startsWith(".bt-desk") ||
          part.startsWith("body.bt-desk") ||
          part.startsWith(":where(body.bt-desk)") ||
          part.startsWith(
            ":where(html:has(body.bt-desk), body.bt-desk, body.bt-desk *)"
          )
        );
      }),
      selector
    );
  }
});

test(
  "theme styling respects Desk scope, focus, validation, mobile and dark tokens",
  { skip: !process.env.CHROMIUM_PATH },
  async () => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH,
      args: ["--no-sandbox"],
    });
    const page = await browser.newPage({
      viewport: { width: 375, height: 700 },
    });
    try {
      // Avoid sampling the middle of the input's border-color transition.
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setContent(`<!doctype html><html><head><style>
      :root { --fg-color: #fff; --card-bg: #fff; --bg-color: #f4f5f6; --subtle-fg: #eee;
        --border-color: #d9d9d9; --control-bg: #f2f2f2; --text-color: #222;
        --text-muted: #666; --error-border: #c00; --error-bg: #fee; }
      [data-theme=dark] { --fg-color: #202428; --card-bg: #202428; --bg-color: #111;
        --subtle-fg: #303438; --border-color: #555; --control-bg: #303438; --text-color: #eee; }
      .form-control { border: 0; } .widget { border: 0; }
      frappe-mobile-nav [data-slot=mobile-nav] { padding-bottom: 17px; }
      ${css}
    </style></head><body style="--bt-primary:#176b68;--bt-on-primary:#fff;--bt-widget-padding:12px;--bt-widget-radius:12px">
      <div class="page-head">Title</div><div class="widget">Widget</div>
      <input class="form-control" id="field"><div class="frappe-control has-error"><input class="form-control" id="error"></div>
      <div class="form-tabs-list"><div class="form-tabs nav-tabs"><div class="nav-item"><a class="nav-link active" href="#">Details</a></div></div></div>
      <div class="es-tabs"><div class="es-tabs__list"><button class="es-tabs__tab" aria-selected="true">Activity</button><span class="es-tabs__indicator"></span></div></div>
      <frappe-mobile-nav class="desk-mobile-nav"><nav data-slot="mobile-nav"><button data-slot="mobile-nav-item" data-state="active">Home</button></nav></frappe-mobile-nav>
    </body></html>`);
      const read = (selector, property) =>
        page.$eval(
          selector,
          (el, prop) => getComputedStyle(el)[prop],
          property
        );
      assert.equal(await read(".widget", "borderTopWidth"), "0px");
      await page.evaluate(() => document.body.classList.add("bt-desk"));
      assert.equal(await read(".widget", "borderTopWidth"), "1px");
      assert.equal(await read(".nav-link.active", "borderBottomWidth"), "2px");
      assert.equal(
        await read(".es-tabs__indicator", "backgroundColor"),
        "rgb(23, 107, 104)"
      );
      assert.equal(
        await read('[data-slot="mobile-nav"]', "paddingBottom"),
        "17px"
      );
      await page.focus("#error");
      assert.equal(await read("#error", "borderTopColor"), "rgb(204, 0, 0)");
      await page.evaluate(() => {
        document.documentElement.dataset.theme = "dark";
        document.documentElement.dir = "rtl";
      });
      assert.equal(await read(".widget", "backgroundColor"), "rgb(32, 36, 40)");
      assert.equal(
        await read(".nav-link.active", "borderBottomColor"),
        "rgb(23, 107, 104)"
      );
      // Saved component CSS is appended by Desk and must remain authoritative.
      await page.addStyleTag({
        content: "body.bt-desk .widget { border-radius: 21px; }",
      });
      assert.equal(await read(".widget", "borderTopLeftRadius"), "21px");
    } finally {
      await browser.close();
    }
  }
);
