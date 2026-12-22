// Browser regression for Frappe v16 native list layout + Business Theme keyboard handle adapter.
// Uses verbatim Frappe v16 rules below (no network, no live bench needed).
// Run with CHROMIUM_PATH=/path/to/chromium npm test (skipped only when CHROMIUM_PATH is unset;
// CI sets CHROMIUM_PATH on its runner so these execute there).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const esbuild = require("esbuild");
const { chromium } = require("playwright-core");

const app = path.resolve(__dirname, "../../business_theme");
const css = fs.readFileSync(
  path.join(app, "public/css/business_theme.bundle.css"),
  "utf8"
);
const built = esbuild.buildSync({
  entryPoints: [path.join(app, "public/js/business_theme.bundle.js")],
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
}).outputFiles[0].text;

// Extracted verbatim from Frappe v16.62.2 compiled desk.css (list.scss + global
// `.level` / `.ellipsis` / `.hidden-xs` / `.hide` rules; MIT, Frappe Technologies).
// Note real specificity and real selectors:
//   .layout-main-section-wrapper:not(.disable-scrolling) ... .result { min-width:100%; width:auto }
//   .list-view .frappe-list .result-container { overflow-x: auto }
//   @media (max-width: 767.98px) { .hidden-xs, .hidden-sm { display: none !important; } }
//   @media (max-width: 576px) { .layout-main-section .frappe-list .result-container { overflow-x: hidden } }
const nativeCSS =
  ':root { --padding-sm: 8px; --padding-xs: 4px; --gray-500: #8d99ae; --list-row-height: 44px; --subtle-fg: #f8f9fa; --border-color: #ededed; --text-base: 13px; --font-weight-regular: 400; }\n\n* { box-sizing: border-box; }\n\nbody { margin: 0; }\n\n.hide {\n\tdisplay: none;\n}\n\n.level {\n\tdisplay: flex;\n\tjustify-content: space-between;\n\talign-items: center;\n}\n\n.level-left, .level-right {\n\tdisplay: flex;\n\tflex-basis: auto;\n\tflex-grow: 0;\n\tflex-shrink: 0;\n\talign-items: center;\n}\n\n.level-left {\n\tjustify-content: flex-start;\n}\n\n.layout-main-section-wrapper:not(.disable-scrolling) .frappe-list .result-container .result {\n\tmin-width: 100%;\n\twidth: auto;\n}\n\n.layout-main-section-wrapper:not(.disable-scrolling) .frappe-list .result-container .result .list-row-container {\n\tmin-width: 100%;\n}\n\n.layout-main-section-wrapper:not(.disable-scrolling) .frappe-list .result-container .result .list-row-container .level-left .list-row-col {\n\tmin-width: 50px;\n\tmax-width: 400px;\n}\n\n.list-row-container {\n\tdisplay: flex;\n\tflex-direction: column;\n\tpadding-inline: var(--padding-sm);\n\tborder-radius: var(--radius);\n\t-webkit-tap-highlight-color: transparent;\n}\n\n.list-row-container:first-child {\n\tpadding: 0;\n\tposition: sticky;\n\ttop: 0;\n\tz-index: 2;\n}\n\n.list-row, .list-row-head {\n\tborder-bottom: 1px solid var(--border-color);\n\tcursor: pointer;\n\ttransition: color 0.2s;\n\t-webkit-transition: color 0.2s;\n\tfont-size: var(--text-base);\n\tfont-weight: var(--font-weight-regular);\n\tletter-spacing: 0.02em;\n}\n\n.list-row .level-left, .list-row-head .level-left {\n\tflex: 4;\n\tmin-width: 80%;\n\tpadding: var(--padding-xs) 0;\n}\n\n.list-row .tag-col, .list-row-head .tag-col {\n\tmargin-left: 10px;\n\tmin-width: 125px;\n\tjustify-content: start;\n}\n\n.list-col-resize-handle {\n\tposition: absolute;\n\tinset-inline-end: -8px;\n\ttop: 0;\n\tbottom: 0;\n\twidth: 16px;\n\tcursor: col-resize;\n\tuser-select: none;\n\tdisplay: flex;\n\talign-items: center;\n\tjustify-content: center;\n}\n\n.list-col-resize-handle::before {\n\tcontent: "";\n\twidth: 2px;\n\theight: 14px;\n\tborder-radius: 2px;\n\tbackground-color: var(--gray-500);\n\topacity: 0.25;\n}\n\n.list-row-head {\n\tcursor: default;\n\tbackground-color: var(--subtle-fg);\n\tborder-radius: var(--radius);\n\theight: var(--list-row-height);\n\tpadding-inline: var(--padding-sm);\n}\n\n.list-row-head .list-row-col {\n\tposition: relative;\n}\n\n.list-row-head .checkbox-actions {\n\tdisplay: none;\n}\n\n.list-row-col {\n\tflex: 1;\n\tmargin-right: 15px;\n}\n\n.list-subject {\n\tjustify-content: start;\n}\n\n.list-view .frappe-list .result-container {\n\toverflow-x: auto;\n}\n\n.list-view .frappe-list .result-container .result {\n\toverflow-y: hidden;\n\tdisplay: table;\n\twidth: 100%;\n}\n\n.disable-scrolling .frappe-list .list-row-container {\n\twidth: auto;\n}\n\n.disable-scrolling .frappe-list .list-row-container .level-left {\n\tflex: 0;\n}\n\n.disable-scrolling .frappe-list .list-row-container .level-left .list-row-col {\n\tmin-width: auto;\n}\n\n@media (max-width: 767.98px) {\n.hidden-xs, .hidden-sm {\n\t\tdisplay: none !important;\n}\n}\n\n@media (min-width: 577px) {\n.layout-main-section-wrapper:not(.disable-scrolling) .frappe-list .result-container .result {\n\t\tdisplay: table;\n}\n.layout-main-section-wrapper:not(.disable-scrolling) .frappe-list .result-container .result .list-row-container {\n\t\twidth: fit-content;\n}\n}\n\n@media (max-width: 576px) {\n.layout-main-section .frappe-list .result-container {\n\t\toverflow-x: hidden;\n}\n.layout-main-section .frappe-list .result-container .result {\n\t\toverflow: hidden;\n}\n.layout-main-section .frappe-list .result-container .list-row-head .level-left {\n\t\tmin-width: 0;\n}\n}\n';

// Mirrors Frappe v16 ListView's structure:
//   .layout-main-section-wrapper[.disable-scrolling?] > .layout-main-section.list-view
//     > .frappe-list > .result-container > .result (this.$result)
//         > .list-row-container:first-child > header.level.list-row-head > .level-left.list-header-subject
//         > .list-row-container > .list-row.level > .level-left.ellipsis
// Header & row cells use IDENTICAL classes/sequence (Subject not hidden-xs, others
// hidden-xs, Tag .tag-col.hide with NO native handle, Status {type:"Status"} with
// data-fieldname="status_field" and NO col.df). can_resize is a view flag, just as
// Frappe computes it from list_filter.can_edit_layout or System Manager role.
const nativeHarness = `
window.frappe = {
  views: {},
  model: { is_numeric_field: () => false },
  utils: { is_rtl: () => document.documentElement.dir === 'rtl' },
  user: { has_role: (role) => role === 'System Manager' },
  is_mobile: () => window.innerWidth <= 767.98,
  router: { on: () => {} },
  realtime: { on: () => {} },
  session: { user: 'reader@example.com' },
  boot: {},
};
window.__ = (text, args) => (args && args.length ? text.replace('{0}', args[0]) : text);
frappe.views.ListView = class {
  get view_name() { return 'List'; }
  constructor(canResize = true) {
    this.can_resize = canResize;
    this.doctype = 'Customer';
    this.tags_shown = false;
    this.column_max_widths = {};
    this.list_view_settings = {};
    this.savedWidths = [];
    this.$result = { 0: document.querySelector('.result') };
    this.setup_columns();
  }
  setup_columns() {
    this.columns = [
      { type: 'Subject', df: { fieldname: 'title', label: 'Subject' } },
      { type: 'Tag' },
      { type: 'Status' },
      ...Array.from({ length: 19 }, (_, i) => ({
        type: 'Field',
        df: { fieldname: 'field_' + i, label: 'Field ' + i },
      })),
    ];
    this.fields = this.columns.map((c) => c.df?.fieldname || c.type);
  }
  _cellClasses(col) {
    const tag = col.type === 'Tag' ? 'tag-col ' + (this.tags_shown ? '' : 'hide') : '';
    return [
      'list-row-col ellipsis',
      col.type === 'Subject' ? 'list-subject level' : 'hidden-xs',
      tag,
    ].filter(Boolean).join(' ');
  }
  _fieldname(col) {
    return col.type === 'Status' ? 'status_field' : col.df?.fieldname;
  }
  render_header() {
    const left = this.columns.map((col) => {
      const fn = this._fieldname(col);
      // Verbatim Frappe condition: can_resize && headerFieldname && col.type !== 'Tag'
      const handle =
        this.can_resize && fn && col.type !== 'Tag'
          ? '<div class="list-col-resize-handle"></div>'
          : '';
      return '<div class="' + this._cellClasses(col) + '" data-fieldname="' + fn + '"><span>' +
        (col.df?.label || col.type) + '</span>' + handle + '</div>';
    }).join('');
    this.$result[0].innerHTML =
      '<div class="list-row-container"><header class="level list-row-head text-muted">' +
      '<div class="level-left list-header-subject">' + left + '</div>' +
      '<div class="level-left checkbox-actions"></div><div class="level-right">3 of 3</div>' +
      '</header></div>';
    this.render_rows();
  }
  render_rows() {
    const rowCells = this.columns.map((col) => {
      const fn = this._fieldname(col);
      return '<div class="' + this._cellClasses(col) + '" data-fieldname="' + fn + '"><span>' +
        (col.df?.label || col.type) + '</span></div>';
    }).join('');
    this.$result[0].insertAdjacentHTML(
      'beforeend',
      '<div class="list-row-container"><div class="level list-row">' +
        '<div class="level-left ellipsis">' + rowCells + '</div>' +
        '<div class="level-right">now</div></div></div>'
    );
  }
  refresh_columns() { this.render_header(); }
  save_column_width(fn, width) { this.savedWidths.push([fn, width]); }
  apply_column_widths() {
    throw new Error('adapter must not call apply_column_widths()');
  }
  toggle_right_border() {}
};
window.makeView = (canResize = true, disableScrolling = false) => {
  const rootEl = document.querySelector('.result');
  rootEl.innerHTML = '';
  document
    .querySelector('.layout-main-section-wrapper')
    .classList.toggle('disable-scrolling', !!disableScrolling);
  const view = new frappe.views.ListView(canResize);
  view.list_view_settings = { disable_scrolling: !!disableScrolling };
  view.render_header();
  window.cur_list = view;
  return true;
};
`;

async function metrics(page) {
  return page.evaluate(() => {
    const root = document.querySelector(".result");
    const scrollPort = document.querySelector(".result-container");
    const h = root.querySelector(".list-header-subject");
    const row = root.querySelector(".list-row > .level-left");
    const rect = (el) => {
      const r = el.getBoundingClientRect();
      return {
        left: r.left,
        width: r.width,
        display: getComputedStyle(el).display,
        inlineWidth: el.style.width,
        inlineFlex: el.style.flex,
      };
    };
    return {
      clientWidth: root.clientWidth,
      scrollWidth: root.scrollWidth,
      containerClientWidth: scrollPort.clientWidth,
      containerScrollWidth: scrollPort.scrollWidth,
      containerOverflowX: getComputedStyle(scrollPort).overflowX,
      minWidthVar: root.style.getPropertyValue("--bt-list-min-width"),
      resultClasses: root.className,
      resultRole: root.getAttribute("role"),
      resultTabIndex: root.getAttribute("tabindex"),
      levelLeftFlexGrow: getComputedStyle(row).flexGrow,
      fieldnames: [...h.children].map((el) =>
        el.getAttribute("data-fieldname")
      ),
      h: rect(h),
      row: rect(row),
      headerCells: [...h.children].map(rect),
      rowCells: [...row.children].map(rect),
      handles: root.querySelectorAll(".list-col-resize-handle").length,
      enhanced: root.querySelectorAll(
        '.list-col-resize-handle[data-bt-enhanced="1"]'
      ).length,
    };
  });
}

function aligned(m) {
  assert.equal(m.headerCells.length, m.rowCells.length);
  m.headerCells.forEach((cell, i) => {
    // Hidden cells (tag col when tags_shown is false) share identical classes in
    // header and row, so their boxes (0x0) still line up 1-to-1.
    assert.ok(
      Math.abs(cell.left - m.rowCells[i].left) < 1,
      `column ${i} left edge (${cell.left} vs ${m.rowCells[i].left})`
    );
    assert.ok(
      Math.abs(cell.width - m.rowCells[i].width) < 1,
      `column ${i} width (${cell.width} vs ${m.rowCells[i].width})`
    );
  });
}

function launch() {
  return chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ["--no-sandbox"],
  });
}

async function pageWithHarness(
  browser,
  viewport = { width: 900, height: 600 }
) {
  const page = await browser.newPage({ viewport });
  await page.route("http://desk.example/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html><head><style>${nativeCSS}</style><style>${css}</style></head><body><div class="layout-main-section-wrapper"><div class="layout-main-section list-view"><div class="frappe-list"><div class="result-container"><div class="result"></div></div></div></div></div></body></html>`,
    })
  );
  await page.goto("http://desk.example/");
  await page.addScriptTag({ content: nativeHarness });
  // Note: body.bt-desk is deliberately NOT added by default — LJS is native-first.
  await page.addScriptTag({ content: built });
  return page;
}

test(
  "without bt-desk: native handles enhance, wide list scrolls natively, keyboard resize/reset works",
  { skip: !process.env.CHROMIUM_PATH },
  async () => {
    const browser = await launch();
    const page = await pageWithHarness(browser, { width: 900, height: 600 });
    try {
      await page.evaluate(() => window.makeView(true, false));
      let m = await metrics(page);
      // Subject (1) + Status (1) + 19 fields = 21 handles; Tag col has NO native handle.
      assert.equal(m.handles, 21);
      assert.equal(m.enhanced, 21);
      assert.equal(
        m.minWidthVar,
        "",
        "adapter never injects --bt-list-min-width"
      );
      assert.ok(!m.resultClasses.includes("bt-scrollable-list"));
      assert.equal(m.resultRole, null);
      assert.equal(m.resultTabIndex, null);
      assert.equal(
        m.containerOverflowX,
        "auto",
        "native .result-container owns overflow-x"
      );
      assert.ok(
        m.containerScrollWidth > m.containerClientWidth,
        `wide list overflows native scroll container (${m.containerScrollWidth} > ${m.containerClientWidth})`
      );
      aligned(m);

      const diag = await page.evaluate(() =>
        frappe.business_theme_list.diagnostics()
      );
      assert.equal(diag.version, "4");
      assert.equal(diag.patched, true);
      assert.equal(diag.active, true);
      assert.equal(diag.doctype, "Customer");
      assert.equal(diag.view, "List");
      assert.equal(diag.handles, 21);
      assert.equal(diag.enhanced, 21);

      // Also verify body.bt-desk class is not required for keyboard handling.
      assert.equal(
        await page.evaluate(() => document.body.classList.contains("bt-desk")),
        false
      );

      // ArrowRight on field_3 (after title, Tag, Status, field_0..field_2) from 150px.
      const fi = m.fieldnames.indexOf("field_3");
      assert.ok(fi > 0, "field_3 must exist in rendered columns");
      await page.evaluate(() => {
        cur_list.column_max_widths.field_3 = 150;
      });
      const handleSel =
        '.list-row-head [data-fieldname="field_3"] .list-col-resize-handle';
      await page.focus(handleSel);
      await page.keyboard.press("ArrowRight");
      let m2 = await metrics(page);
      assert.equal(m2.headerCells[fi].width, 160);
      assert.equal(m2.rowCells[fi].width, 160);
      assert.equal(m2.headerCells[fi].inlineFlex, "0 0 160px");
      assert.equal(m2.rowCells[fi].inlineFlex, "0 0 160px");
      const saved1 = await page.evaluate(() => cur_list.savedWidths);
      assert.deepEqual(saved1[saved1.length - 1], ["field_3", 160]);
      aligned(m2);

      // Tag visibility toggle via native tags_shown stays aligned.
      await page.evaluate(() => {
        cur_list.tags_shown = true;
        cur_list.render_header();
      });
      aligned(await metrics(page));
      await page.evaluate(() => {
        cur_list.tags_shown = false;
        cur_list.render_header();
      });

      // Home resets width/flex and delegates save_column_width(fn, undefined).
      await page.focus(handleSel);
      await page.evaluate(() => {
        // Simulate a persisted col.df.width coming from List View Settings.
        cur_list.columns.find((c) => c.df?.fieldname === "field_3").df.width =
          160;
      });
      await page.keyboard.press("Home");
      const resetInfo = await page.evaluate(() => {
        const col = cur_list.columns.find((c) => c.df?.fieldname === "field_3");
        const last = cur_list.savedWidths[cur_list.savedWidths.length - 1];
        return {
          inCmW: "field_3" in cur_list.column_max_widths,
          hasDfW: "width" in col.df,
          lastFn: last[0],
          lastLen: last.length,
          lastIsUndef: last[1] === undefined,
        };
      });
      assert.deepEqual(resetInfo, {
        inCmW: false,
        hasDfW: false,
        lastFn: "field_3",
        lastLen: 2,
        lastIsUndef: true,
      });
      m = await metrics(page);
      assert.equal(m.headerCells[fi].inlineWidth, "");
      assert.equal(m.headerCells[fi].inlineFlex, "");
      assert.equal(m.rowCells[fi].inlineWidth, "");
      assert.equal(m.rowCells[fi].inlineFlex, "");
      aligned(m);

      // RTL: from tracked 150px, ArrowRight shrinks to 140px and keeps alignment.
      await page.evaluate(() => {
        document.documentElement.dir = "rtl";
        window.makeView(true, false);
        cur_list.column_max_widths.field_3 = 150;
      });
      await page.focus(handleSel);
      await page.keyboard.press("ArrowRight");
      const rtlM = await metrics(page);
      assert.equal(rtlM.headerCells[fi].width, 140);
      assert.equal(rtlM.rowCells[fi].width, 140);
      aligned(rtlM);
    } finally {
      await browser.close();
    }
  }
);

test(
  "mobile 500px keeps .hidden-xs hidden; disable_scrolling and can_resize=false respected",
  { skip: !process.env.CHROMIUM_PATH },
  async () => {
    const browser = await launch();
    const page = await pageWithHarness(browser, { width: 500, height: 700 });
    try {
      await page.evaluate(() => window.makeView(true, false));
      const mobile = await page.evaluate(() => {
        const el = document.querySelector(
          '.list-row-head .list-row-col[data-fieldname="field_0"]'
        );
        return {
          display: getComputedStyle(el).display,
          minWVar: document
            .querySelector(".result")
            .style.getPropertyValue("--bt-list-min-width"),
        };
      });
      assert.equal(
        mobile.display,
        "none",
        "Frappe's @media (max-width: 767.98px) hidden-xs rule stays in effect"
      );
      assert.equal(mobile.minWVar, "");

      // Narrow <=576px keeps Frappe's native card overflow rule (no adapter override).
      await page.setViewportSize({ width: 480, height: 700 });
      {
        const m = await metrics(page);
        assert.equal(m.containerOverflowX, "hidden");
      }

      // Desktop width with disable_scrolling: CSS flex:0 applies and keyboard blocked.
      await page.setViewportSize({ width: 900, height: 600 });
      await page.evaluate(() => window.makeView(true, true));
      const beforeM = await metrics(page);
      const di = beforeM.fieldnames.indexOf("field_3");
      const before = beforeM.headerCells[di];
      await page.focus(
        '.list-row-head [data-fieldname="field_3"] .list-col-resize-handle'
      );
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("Home");
      const afterM = await metrics(page);
      assert.equal(afterM.headerCells[di].inlineWidth, before.inlineWidth);
      assert.equal(afterM.headerCells[di].width, before.width);
      assert.equal(afterM.rowCells[di].width, before.width);
      assert.equal(
        afterM.levelLeftFlexGrow,
        "0",
        "native .disable-scrolling .level-left flex: 0 stays active"
      );
      assert.equal(
        await page.evaluate(() => cur_list.savedWidths.length),
        0,
        "no save RPC when keyboard resize is blocked"
      );
      aligned(afterM);

      // Simulate native can_resize=false -> Frappe renders zero handles; adapter still active and adds none.
      await page.evaluate(() => window.makeView(false, false));
      const d = await page.evaluate(() =>
        frappe.business_theme_list.diagnostics()
      );
      assert.equal(d.active, true);
      assert.equal(d.handles, 0);
      assert.equal(d.enhanced, 0);
    } finally {
      await browser.close();
    }
  }
);
