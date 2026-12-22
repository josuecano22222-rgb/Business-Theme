const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const esbuild = require("esbuild");

const root = path.resolve(__dirname, "../..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const desk = read("business_theme/public/css/business_theme.bundle.css");
const insights = read("business_theme/public/css/insights_theme.css");

test("camera and Siraj integrations are Desk scoped and retain native map geometry", () => {
  const section = desk.slice(
    desk.indexOf("/* Camera Archive 2.0:"),
    desk.indexOf(
      "/* ============================================================================\n   SIRAJ Explorer elevation"
    )
  );
  for (const name of [
    ".cam-map-toolbar",
    ".cam-map-toolbox",
    ".cam-map-time",
    ".cam-ne-panel",
    ".cam-overview-kpi",
    ".siraj-catalogue",
    ".siraj-hierarchy",
  ]) {
    assert.ok(section.includes(name), name);
  }
  assert.doesNotMatch(
    section,
    /\.leaflet|pointer-events|z-index|grid-template/
  );
  assert.match(section, /\.bt-desk \.cam-overview-link:focus-visible/);
});

test("Insights shell stylesheet parses and is isolated from unrelated sites", () => {
  assert.equal(
    esbuild.transformSync(insights, { loader: "css" }).warnings.length,
    0
  );
  assert.match(insights, /html\[data-bt-insights\]/);
  for (const name of [
    '[data-slot="control"]',
    '[data-slot="tab-list"]',
    '[data-slot="tab-button"]',
    '[data-slot="content-body"]',
    ".border-b-gray-800",
    "prefers-reduced-motion",
  ]) {
    assert.ok(insights.includes(name), name);
  }
  assert.match(insights, /:not\(\[aria-invalid="true"\]\)/);
  assert.match(insights, /html\[data-bt-insights\] body/); // body portals as well as the app root
  assert.doesNotMatch(insights, /pointer-events\s*:|display\s*:\s*none/);
});

test(
  "Insights controls and body portals use the isolated light/dark accent",
  { skip: !process.env.CHROMIUM_PATH },
  async () => {
    const { chromium } = require("playwright-core");
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH,
      args: ["--no-sandbox"],
    });
    const page = await browser.newPage();
    try {
      await page.setContent(`<!doctype html><html data-bt-insights="1"><head><style>${insights}</style></head><body>
      <div id="app"><div data-slot="tab-list" data-variant="underline"><span data-slot="tab-indicator"><div id="indicator"></div></span></div></div>
      <div role="dialog"><input data-slot="control" id="portal-input"><input data-slot="control" id="invalid" aria-invalid="true" style="border: 1px solid red"></div>
    </body></html>`);
      const read = (sel, prop) =>
        page.$eval(sel, (el, p) => getComputedStyle(el)[p], prop);
      assert.equal(
        await read("#indicator", "backgroundColor"),
        "rgb(23, 107, 104)"
      );
      await page.focus("#portal-input");
      assert.equal(await read("#portal-input", "outlineStyle"), "solid");
      await page.focus("#invalid");
      assert.equal(await read("#invalid", "borderTopColor"), "rgb(255, 0, 0)");
      await page.evaluate(() => {
        document.documentElement.dataset.theme = "dark";
      });
      assert.equal(
        await read("#indicator", "backgroundColor"),
        "rgb(104, 201, 191)"
      );
      await page.evaluate(() => {
        delete document.documentElement.dataset.btInsights;
      });
      assert.equal(
        await read("#indicator", "backgroundColor"),
        "rgba(0, 0, 0, 0)"
      );
    } finally {
      await browser.close();
    }
  }
);
