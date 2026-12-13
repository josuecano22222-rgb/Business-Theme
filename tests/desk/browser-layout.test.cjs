// Browser regression for the Frappe v16 list-row/header structure and flex rules.
// Run with CHROMIUM_PATH=/path/to/chromium npm test (requires a Chromium runtime).
// Skipped otherwise; the Node integration tests in list-settings.test.cjs cover
// the adapter logic without a browser.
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

// Relevant Frappe v16 flex, list and responsive rules (Frappe is MIT licensed).
const nativeCSS = `
*{box-sizing:border-box} body{margin:0} .frappe-list{width:100%}
.level{display:flex;justify-content:space-between;align-items:center}
.level-left,.level-right{display:flex;flex-basis:auto;flex-grow:0;flex-shrink:0;align-items:center}
.level-left{justify-content:flex-start}.level-right{justify-content:flex-end}
.ellipsis{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.hide{display:none!important} .list-row-container{display:flex;flex-direction:column;padding:0 8px}
.list-row{padding:0;height:40px}.list-row-container:first-child{padding:0}
.list-row .level-left,.list-row-head .level-left{flex:4;min-width:80%}
.list-row .level-right,.list-row-head .level-right{flex:0 0 180px;overflow:visible;align-items:center}
.list-row .tag-col,.list-row-head .tag-col{margin-left:10px;min-width:125px}
.list-row-head{height:30px;padding:0 8px}.list-row-head .checkbox-actions{display:none}
.list-row-col{flex:1;margin-right:15px;position:relative}.list-subject{flex:2;justify-content:start}
.list-col-resize-handle{position:absolute;top:0;bottom:0;inset-inline-end:-8px;width:16px;cursor:col-resize}
@media(max-width:767px){.hidden-xs{display:none!important}.visible-xs{display:block!important}}
html[dir="rtl"] .list-row-col{margin-right:0;margin-left:15px}
html[dir="rtl"] .list-row .tag-col,html[dir="rtl"] .list-row-head .tag-col{margin-left:0;margin-right:10px}

`;

const nativeHarness = `
window.frappe={views:{},session:{user:'reader'},boot:{}};
window.__=(s,args)=>args?s.replace('{0}',args[0]):s;
frappe.views.ListView=class {
  get view_name(){return 'List'}
  constructor(){this.column_max_widths={};this.tags_shown=false}
  setup_columns(){
    this.columns=[{type:'Subject',df:{fieldname:'title',label:'Title'}}, {type:'Tag'},
      ...Array.from({length:20},(_,i)=>({type:'Field',df:{fieldname:'f'+i,label:'Field '+i}}))];
  }
  render_header(){
    const cells=this.columns.map(c=>{
      const f=c.df?.fieldname;
      const handle=f&&c.type!=='Tag'?'<div class="list-col-resize-handle"></div>':'';
      return \`<div class="list-row-col ellipsis \${c.type==='Subject'?'list-subject level':'hidden-xs'} \${c.type==='Tag'?'tag-col hide':''}" data-fieldname="\${f||''}"><span>\${c.df?.label||c.type}</span>\${handle}</div>\`;
    }).join('');
    const rowCells=cells.replaceAll('<div class="list-col-resize-handle"></div>','');
    this.$result[0].innerHTML=\`<div class="list-row-container"><header class="level list-row-head text-muted"><div class="level-left list-header-subject">\${cells}</div><div class="level-left checkbox-actions"><div class="level list-subject">Selected</div></div><div class="level-right">3 of 3</div></header></div><div class="list-row-container"><div class="level list-row"><div class="level-left ellipsis">\${rowCells}</div><div class="level-right">now</div></div><div class="list-row-border"></div></div>\`;
  }
  refresh_columns(){}
  apply_column_widths(){Object.entries(this.column_max_widths).forEach(([f,w])=>{this.$result[0].querySelectorAll('.list-row-col[data-fieldname="'+f+'"]').forEach(c=>{c.style.width=w+'px';c.style.flex='0 0 '+w+'px';})})}
  save_column_width(f,w){(this.savedWidths=this.savedWidths||{})[f]=w}
  toggle_right_border(){}
};
window.makeView=()=>{
  const el=document.querySelector('.result');
  const view=new frappe.views.ListView();
  view.doctype='Example'; view.list_view_settings={};
  view.$result={0:el,toggleClass:(n,b)=>el.classList.toggle(n,b),attr:o=>Object.entries(o).forEach(([k,v])=>el.setAttribute(k,v))};
  view.setup_columns();view.render_header();window.cur_list=view;
};
`;

async function metrics(page) {
  return page.evaluate(() => {
    const root = document.querySelector(".result");
    const h = root.querySelector(".list-header-subject");
    const row = root.querySelector(".list-row > .level-left");
    const rect = (el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, width: r.width };
    };
    return {
      clientWidth: root.clientWidth,
      scrollWidth: root.scrollWidth,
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
  m.headerCells.forEach((cell, i) => {
    assert.ok(
      Math.abs(cell.left - m.rowCells[i].left) < 1,
      `column ${i} left edge`
    );
    assert.ok(
      Math.abs(cell.width - m.rowCells[i].width) < 1,
      `column ${i} width`
    );
  });
}

test(
  "built Desk bundle renders and enhances wide Frappe v16 lists in Chromium",
  { skip: !process.env.CHROMIUM_PATH },
  async () => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH,
      args: ["--no-sandbox"],
    });
    const page = await browser.newPage({
      viewport: { width: 900, height: 600 },
    });
    try {
      await page.route("http://desk.example/**", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: `<!doctype html><html><head><style>${nativeCSS}</style><style>${css}</style></head><body><div class="frappe-list"><div class="result"></div></div></body></html>`,
        })
      );
      await page.goto("http://desk.example/");
      await page.addScriptTag({ content: nativeHarness });
      // boot.business_theme and body.bt-desk are deliberately absent. The existing
      // Desk bundle must still activate the list feature independently.
      await page.addScriptTag({ content: built });
      await page.evaluate(() => window.makeView());
      let m = await metrics(page);
      // Native render: one handle per resizable column (subject + 20 fields).
      assert.equal(m.handles, 21);
      assert.equal(m.enhanced, 21);
      assert.ok(
        m.scrollWidth > m.clientWidth * 2,
        "wide list must overflow rather than squeeze"
      );
      aligned(m);
      assert.equal(
        await page.evaluate(
          () => frappe.business_theme_list.diagnostics().active
        ),
        true
      );

      // Keyboard: focus the first native handle, grow the subject column.
      await page
        .locator(
          '.list-header-subject .list-col-resize-handle[data-bt-enhanced="1"]'
        )
        .first()
        .focus();
      const before = (await metrics(page)).headerCells[0].width;
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      m = await metrics(page);
      assert.equal(m.headerCells[0].width, Math.round(before) + 20);
      aligned(m);
      // Home resets the column to its natural (flex) width.
      await page.keyboard.press("Home");
      m = await metrics(page);
      assert.equal(m.headerCells[0].width, before);
      aligned(m);

      await page.evaluate(() => {
        cur_list.tags_shown = true;
        cur_list.render_header();
      });
      m = await metrics(page);
      aligned(m);

      await page.setViewportSize({ width: 360, height: 600 });
      m = await metrics(page);
      assert.ok(m.scrollWidth > m.clientWidth);
      aligned(m);

      await page.setViewportSize({ width: 900, height: 600 });
      await page.evaluate(() => {
        document.documentElement.dir = "rtl";
        window.makeView();
      });
      m = await metrics(page);
      aligned(m);
      assert.ok(m.scrollWidth > m.clientWidth);
      // RTL: ArrowRight shrinks, ArrowLeft grows.
      await page
        .locator(
          '.list-header-subject .list-col-resize-handle[data-bt-enhanced="1"]'
        )
        .first()
        .focus();
      const rtlBefore = (await metrics(page)).headerCells[0].width;
      await page.keyboard.press("ArrowRight");
      m = await metrics(page);
      assert.equal(m.headerCells[0].width, Math.round(rtlBefore) - 10);
      aligned(m);
    } finally {
      await browser.close();
    }
  }
);
