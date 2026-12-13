// Frappe's unmodified v16.65 Section class is included as a fixture (MIT), so
// these checks exercise its real handlers/state rather than a theme substitute.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const desk = fs.readFileSync(path.join(__dirname, '../../business_theme/public/css/business_theme.bundle.css'), 'utf8');
const insights = fs.readFileSync(path.join(__dirname, '../../business_theme/public/css/insights_theme.css'), 'utf8');
const section = fs.readFileSync(path.join(__dirname, 'fixtures/frappe-16.65-section.js'), 'utf8').replace('export default class Section', 'class Section');
const jquery = require.resolve('jquery/dist/jquery.js');
const runBrowser = { skip: !process.env.CHROMIUM_PATH };

test('Frappe Section owns clicks, Enter, state and callbacks in themed forms', runBrowser, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  try {
    await page.route('https://fixture.test/', route => route.fulfill({contentType:'text/html', body:`<!doctype html><html><head><style>
      :root { --text-color:#1b2927; --text-muted:#687775; --fg-color:white; --card-bg:white; --subtle-fg:#eee; --border-color:#ccc; }
      [data-theme=dark] { --text-color:#eee; --text-muted:#aaa; --fg-color:#222; --card-bg:#222; --subtle-fg:#333; --border-color:#444; }
      .hide { display:none !important } .section-head {padding:10px} .collapse-indicator {color:#d1d8dd} .icon {stroke:var(--icon-stroke)}
      ${desk}
      </style></head><body class="bt-desk" style="--bt-primary:#176b68"><main id="form"></main></body></html>`}));
    await page.goto('https://fixture.test/');
    await page.addScriptTag({path:jquery});
    await page.addScriptTag({content:`window.__ = s => s; window.frappe = {ui:{form:{}}, utils:{icon: (name) => '<svg class="icon" data-icon="'+name+'"></svg>'}};
      $.fn.enterKey = function(fn) { return this.on('keydown', function(e) { if (e.key === 'Enter') fn.call(this, e); }); };
      ${section}
      localStorage.setItem('closed-section-closed','1');
      window.openSection = new frappe.ui.form.Section($('#form'), {fieldname:'open', label:'Open', collapsible:1, css_class:'open-section', description:'Description'}, false, {});
      window.closedSection = new frappe.ui.form.Section($('#form'), {fieldname:'closed', label:'Closed', collapsible:1, css_class:'closed-section'}, false, {});
      window.plainSection = new frappe.ui.form.Section($('#form'), {fieldname:'plain', label:'Plain'}, false, {});
      window.events = []; openSection.fields_list.push({on_section_collapse: hide => events.push(hide)});`});
    const state = () => page.evaluate(() => ({open:openSection.is_collapsed(), closed:closedSection.is_collapsed(), plain:plainSection.is_collapsed(), events, saved:localStorage.getItem('open-section-closed'), description:openSection.description_wrapper.hasClass('hide')}));
    assert.deepEqual(await state(), {open:false,closed:true,plain:false,events:[],saved:null,description:false});
    const head = page.locator('[data-fieldname=open] > .section-head');
    assert.equal(await head.locator('.collapse-indicator').evaluate(e => getComputedStyle(e).color), 'rgb(27, 41, 39)');
    assert.equal(await head.locator('svg').evaluate(e => getComputedStyle(e).stroke), 'rgb(27, 41, 39)');
    await head.click();
    assert.deepEqual(await state(), {open:true,closed:true,plain:false,events:[true],saved:'1',description:true});
    await head.focus(); await page.keyboard.press('Enter');
    assert.deepEqual(await state(), {open:false,closed:true,plain:false,events:[true,false],saved:'',description:false});
    await page.locator('[data-fieldname=closed] > .section-head').click();
    assert.equal((await state()).closed, false);
    await page.locator('[data-fieldname=plain] > .section-head').click();
    assert.equal((await state()).plain, false);
    assert.equal(await page.locator('[data-fieldname=plain] > .section-head').getAttribute('tabindex'), null);
    // Frappe's set_label() replaces the indicator; the fallback is visual only.
    await page.evaluate(() => { openSection.set_label('Renamed'); document.documentElement.dir='rtl'; document.documentElement.dataset.theme='dark'; });
    assert.equal(await head.evaluate(e => getComputedStyle(e, '::after').content), '""');
    await head.click();
    assert.equal((await state()).open, true);
  } finally { await browser.close(); }
});

test('transparent scrollbar defaults preserve nested, custom and hidden scrollers', runBrowser, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  try {
    for (const app of ['desk', 'insights']) {
      await page.setContent(`<!doctype html><html ${app === 'insights' ? 'data-bt-insights="1"' : ''}><style>
        :root {--text-color:#222;--text-muted:#666;--fg-color:#fff;--card-bg:#fff;--subtle-fg:#eee;--border-color:#ccc;--surface-gray-5:#aaa}
        * {scrollbar-width:thin;scrollbar-color:#aaa #eee} *::-webkit-scrollbar {width:6px;height:6px}
        .scroll {width:150px;height:100px;overflow:auto} .content {width:350px;height:250px} .hidden {scrollbar-width:none} .custom {scrollbar-color:red blue} .hidden-webkit::-webkit-scrollbar {display:none}
        ${app === 'desk' ? desk : insights}
      </style><body class="${app === 'desk' ? 'bt-desk' : ''}" style="--bt-primary:#176b68"><div class="scroll" id="outer"><div class="content"><div class="scroll" id="inner"><div class="content"></div></div></div></div><div class="hidden"></div><div class="custom"></div><div class="hidden-webkit"></div><div data-slot="scroll-area-scrollbar" style="pointer-events:none"><div data-slot="scroll-area-thumb" style="pointer-events:auto"></div></div></body></html>`);
      const details = await page.evaluate(() => { const e=document.querySelector('#inner'); e.scrollTop=30; e.scrollLeft=40; const thumb=getComputedStyle(e,'::-webkit-scrollbar-thumb'); return {top:e.scrollTop,left:e.scrollLeft,track:getComputedStyle(e,'::-webkit-scrollbar-track').backgroundColor,thumb:thumb.backgroundColor,radius:thumb.borderRadius,hidden:getComputedStyle(document.querySelector('.hidden')).scrollbarWidth,custom:getComputedStyle(document.querySelector('.custom')).scrollbarColor,webkitHidden:getComputedStyle(document.querySelector('.hidden-webkit'),'::-webkit-scrollbar').display, overlay:getComputedStyle(document.querySelector('[data-slot=scroll-area-thumb]')).backgroundColor, overlayPointer:getComputedStyle(document.querySelector('[data-slot=scroll-area-thumb]')).pointerEvents, trackPointer:getComputedStyle(document.querySelector('[data-slot=scroll-area-scrollbar]')).pointerEvents}; });
      assert.equal(details.top, 30); assert.equal(details.left, 40);
      assert.equal(details.track, 'rgba(0, 0, 0, 0)'); assert.notEqual(details.thumb, 'rgba(0, 0, 0, 0)');
      assert.equal(details.radius, '999px'); assert.notEqual(details.overlay, 'rgba(0, 0, 0, 0)'); assert.equal(details.overlayPointer, 'auto'); assert.equal(details.trackPointer, 'none'); assert.equal(details.hidden, 'none'); assert.equal(details.custom, 'rgb(255, 0, 0) rgb(0, 0, 255)'); assert.equal(details.webkitHidden, 'none');
      await page.emulateMedia({forcedColors:'active'});
      assert.notEqual(await page.locator('#inner').evaluate(e => getComputedStyle(e).scrollbarColor), 'rgb(170, 170, 170) rgb(238, 238, 238)');
      await page.emulateMedia({forcedColors:'none'});
    }
  } finally { await browser.close(); }
});
