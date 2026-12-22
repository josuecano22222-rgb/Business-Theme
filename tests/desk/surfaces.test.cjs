// Browser fixture models Frappe's form rows and SIRAJ's relocated controls.
// It checks layout and interaction, not map rendering or a live bench.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { chromium } = require("playwright-core");

const root = path.resolve(__dirname, "../..");
const desk = fs.readFileSync(
  path.join(root, "business_theme/public/css/business_theme.bundle.css"),
  "utf8"
);
const insights = fs.readFileSync(
  path.join(root, "business_theme/public/css/insights_theme.css"),
  "utf8"
);

const fixture = `<!doctype html><html lang="en"><head><style>
  * { box-sizing: border-box }
  :root { --fg-color:#fff; --card-bg:#fff; --bg-color:#f6f8f7; --subtle-fg:#eef1f0;
    --border-color:#d8dfdd; --control-bg:#f2f4f3; --text-color:#1b2927; --text-muted:#687775;
    --error-border:#c00; --error-bg:#fee; }
  [data-theme="dark"] { --fg-color:#202824; --card-bg:#202824; --bg-color:#141916;
    --subtle-fg:#303b35; --border-color:#48544d; --control-bg:#303b35; --text-color:#eee; --text-muted:#aaa; }
  * { scrollbar-width:thin; scrollbar-color:var(--scrollbar-thumb-color) var(--scrollbar-track-color) }
  .row {display:flex; flex-wrap:wrap; margin:0 -15px}
  .frappe-control { width:180px }
  .siraj-coord-group {width:100%} .hide-control {display:none}
  .siraj-coord-canvas {height:150px; width:100%} .leaflet-control {position:absolute; right:10px}
  .form-control {width:100%; border:0} .intentionally-hidden-scrollbar {scrollbar-width:none}
  ${desk}
</style></head><body style="--bt-primary:#176b68; --bt-on-primary:#fff; --bt-widget-radius:12px; --bt-widget-padding:12px">
  <div class="form-section siraj-location-section" data-siraj-location-arranged="1">
    <div class="section-head">Location</div><div class="section-body"><div class="row" id="location">
      <div class="frappe-control input-max-width" data-fieldname="latitude"><label class="control-label">Latitude</label><input class="form-control"><div class="help-box">WGS84 latitude in decimal degrees.</div></div>
      <div class="frappe-control input-max-width" data-fieldname="longitude"><label class="control-label">Longitude</label><input class="form-control"><div class="help-box">WGS84 longitude in decimal degrees.</div></div>
      <div class="frappe-control siraj-coord-group"><div class="siraj-coordinate-map"><div class="siraj-coord-canvas"><button type="button" class="leaflet-control" id="tool">Map tool</button></div></div></div>
      <div class="frappe-control hide-control" id="hidden">Hidden</div>
    </div></div>
  </div>
  <div class="form-section"><div class="section-body"><div class="row" id="ordinary"><div class="frappe-control" id="ordinary-field"></div></div></div></div>
  <div class="intentionally-hidden-scrollbar" id="hidden-scroll"></div>
  <div class="frappe-control"><input id="readonly" class="form-control" readonly></div>
</body></html>`;

test("shared scroll and form rules retain scoped and native behaviors", () => {
  assert.match(desk, /html:has\(body\.bt-desk\)/);
  assert.match(desk, /--scrollbar-thumb-color:/);
  assert.match(desk, /data-siraj-location-arranged="1"/);
  assert.match(insights, /--bt-insights-scroll-thumb/);
  assert.doesNotMatch(insights, /scrollbar-width\s*:\s*none/);
});

test(
  "relocated controls, scrollbars and map tools remain usable in LTR, RTL and mobile",
  { skip: !process.env.CHROMIUM_PATH },
  async () => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH,
      args: ["--no-sandbox"],
    });
    const page = await browser.newPage({
      viewport: { width: 1100, height: 700 },
    });
    try {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setContent(fixture);
      const metrics = () =>
        page.evaluate(() => {
          const rect = (selector) => {
            const r = document.querySelector(selector).getBoundingClientRect();
            return { left: r.left, right: r.right, top: r.top, width: r.width };
          };
          return {
            lat: rect('[data-fieldname="latitude"]'),
            lon: rect('[data-fieldname="longitude"]'),
            map: rect(".siraj-coord-group"),
            row: rect("#location"),
            ordinary: rect("#ordinary-field"),
            hidden: getComputedStyle(document.querySelector("#hidden")).display,
            scroll: getComputedStyle(document.querySelector("#hidden-scroll"))
              .scrollbarWidth,
            thumb: getComputedStyle(document.body)
              .getPropertyValue("--scrollbar-thumb-color")
              .trim(),
            readonly: getComputedStyle(document.querySelector("#readonly"))
              .color,
          };
        });
      const original = await metrics();
      await page.evaluate(() => document.body.classList.add("bt-desk"));
      let m = await metrics();
      assert.ok(
        m.lon.left - m.lat.right >= 15,
        "desktop fields have breathing room"
      );
      assert.ok(m.map.width >= m.row.width - 1, "map uses the available row");
      assert.equal(
        m.ordinary.width,
        original.ordinary.width,
        "ordinary DocType layout is not rearranged"
      );
      assert.equal(m.hidden, "none");
      assert.equal(
        m.scroll,
        "none",
        "intentionally hidden scrollbars stay hidden"
      );
      assert.notEqual(m.thumb, "");
      assert.equal(m.readonly, "rgb(104, 119, 117)");
      await page.evaluate(() => {
        document.querySelector("#tool").addEventListener("click", () => {
          window.toolClicked = true;
        });
      });
      await page.click("#tool");
      assert.equal(await page.evaluate(() => window.toolClicked), true);
      await page.evaluate(() => {
        document.documentElement.dir = "rtl";
        document.documentElement.dataset.theme = "dark";
      });
      m = await metrics();
      assert.ok(
        m.lat.left - m.lon.right >= 15,
        "RTL fields have the same logical spacing"
      );
      await page.setViewportSize({ width: 320, height: 700 });
      m = await metrics();
      assert.ok(m.lon.top > m.lat.top, "fields wrap on a phone");
      assert.ok(
        m.map.width <= m.row.width + 1,
        "map does not force horizontal overflow"
      );
    } finally {
      await browser.close();
    }
  }
);

test(
  "Insights scrollbar styling preserves explicitly hidden component scrollbars",
  { skip: !process.env.CHROMIUM_PATH },
  async () => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH,
      args: ["--no-sandbox"],
    });
    const page = await browser.newPage();
    try {
      await page.setContent(`<!doctype html><html data-bt-insights="1"><head><style>
      :root {--surface-gray-5:#aaa;--surface-gray-2:#eee} *{scrollbar-color:#aaa #eee;scrollbar-width:thin}
      .hidden-scroll {scrollbar-width:none} ${insights}
    </style></head><body><div id="app"><div id="normal"></div><div class="hidden-scroll"></div></div></body></html>`);
      const result = await page.evaluate(() => ({
        normal: getComputedStyle(document.querySelector("#normal"))
          .scrollbarColor,
        hidden: getComputedStyle(document.querySelector(".hidden-scroll"))
          .scrollbarWidth,
      }));
      assert.notEqual(result.normal, "rgb(170, 170, 170) rgb(238, 238, 238)");
      assert.equal(result.hidden, "none");
    } finally {
      await browser.close();
    }
  }
);
