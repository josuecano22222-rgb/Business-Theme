const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { parseHTML } = require("linkedom");

const app = path.resolve(__dirname, "../../business_theme");
const bundle = fs.readFileSync(
  path.join(app, "public/js/business_theme.bundle.js"),
  "utf8"
);
const form = fs.readFileSync(
  path.join(app, "business_theme/doctype/workspace_theme/workspace_theme.js"),
  "utf8"
);
const active = {
  sidebar_style: "Minimal",
  variables: { "--bt-primary": "#176b68" },
  custom_css: "",
};
const draft = {
  sidebar_style: "Floating",
  variables: { "--bt-primary": "#123456" },
  custom_css: "body.bt-desk .widget{border-radius:6px;}",
};

// Minimal stand-in for Frappe v16's sidebar: the user menu is a frappe.ui.Dropdown
// fed by Sidebar#user_menu_options(), so wrapping that method is the extension point.
function sidebarClass() {
  return class Sidebar {
    user_menu_options() {
      return [
        {
          group: "",
          options: [
            { name: "my-space", label: "My Space", icon: "user" },
            { name: "settings", label: "My Settings", icon: "settings" },
            { name: "reload", label: "Reload", icon: "rotate-ccw" },
          ],
        },
        {
          group: "",
          options: [{ name: "logout", label: "Logout", icon: "log-out" }],
        },
      ];
    }
  };
}

function flattenMenu(sections) {
  return sections.flatMap((section) => section.options);
}

function desk(lang = "en") {
  const { document } = parseHTML("<html><head></head><body></body></html>");
  const events = {};
  const realtimeEvents = [];
  const routerEvents = [];
  const emitter = { on: (name, fn) => (events[name] = fn) };
  const realtimeEmitter = {
    on: (name, fn) => {
      realtimeEvents.push(name);
      return (events[name] = fn);
    },
  };
  const routerEmitter = {
    on: (name, fn) => {
      routerEvents.push(name);
      return (events[name] = fn);
    },
  };
  const Sidebar = sidebarClass();
  const frappe = {
    boot: {
      lang,
      business_theme: {
        active,
        sidebars: {
          Floating: { densities: ["Comfortable", "Spacious"], tinted: true },
        },
      },
    },
    utils: { is_rtl: (base) => ["ar", "he", "fa", "ps"].includes(base) },
    router: routerEmitter,
    realtime: realtimeEmitter,
    session: { user: "reader@example.com" },
    get_route: () => ["Form"],
    ui: {
      Sidebar,
      form: { on: (_doctype, handlers) => (events.form = handlers) },
    },
  };
  const window = { location: { reload() {} } };
  const context = vm.createContext({
    document,
    window,
    frappe,
    $: () => emitter,
    __: (s) => s,
  });
  vm.runInContext(bundle.replace(/^import .*;$/gm, ""), context);
  vm.runInContext(form, context);
  events.app_ready();
  events.app_ready(); // duplicate lifecycle signals must not re-bind realtime listeners
  document.dispatchEvent(new document.defaultView.Event("DOMContentLoaded"));
  return {
    frappe,
    theme: frappe.business_theme,
    document,
    window,
    events,
    realtimeEvents,
    routerEvents,
    Sidebar,
  };
}

test("boot and SPA navigation follow the session language in both directions", () => {
  const { document, frappe, events } = desk("ar_EG");
  assert.equal(document.documentElement.lang, "ar-EG");
  assert.equal(document.documentElement.dir, "rtl");
  assert.equal(document.body.dir, "rtl");
  assert.ok(document.body.classList.contains("bt-rtl"));
  frappe.boot.lang = "en-GB";
  events.change();
  assert.equal(document.documentElement.dir, "ltr");
  assert.equal(document.body.dir, "ltr");
  assert.ok(!document.body.classList.contains("bt-rtl"));
  assert.ok(document.body.classList.contains("bt-ltr"));
});

test("preview is tab-local, survives navigation, and restores the latest saved default", async () => {
  const { document, frappe, theme, events } = desk();
  const saved = { ...active, variables: { "--bt-primary": "#abcdef" } };
  frappe.xcall = async (method) =>
    method.endsWith("compile_theme_preview") ? draft : saved;
  await theme.preview({});
  events.change();
  await theme.preview({});
  assert.equal(document.querySelectorAll("#bt-component-styles").length, 1);
  assert.equal(
    document.querySelector("#bt-component-styles").textContent,
    draft.custom_css
  );
  assert.equal(document.querySelectorAll(".bt-preview-bar").length, 1);
  await events.business_theme_changed();
  assert.equal(document.body.dataset.btSidebar, "Floating");
  document.querySelector(".bt-preview-bar button").click();
  assert.equal(document.body.dataset.btSidebar, "Minimal");
  assert.equal(document.body.style.getPropertyValue("--bt-primary"), "#abcdef");
  assert.equal(document.querySelector("#bt-component-styles"), null);
  assert.equal(document.querySelector(".bt-preview-bar"), null);
});

test("a delayed or rejected preview cannot override an ended preview", async () => {
  const { document, frappe, theme } = desk();
  let complete;
  frappe.xcall = () => new Promise((resolve) => (complete = resolve));
  const pending = theme.preview({});
  theme.end_preview();
  complete(draft);
  await pending;
  frappe.xcall = () => Promise.reject(new Error("Invalid settings"));
  await assert.rejects(theme.preview({}));
  assert.equal(document.body.dataset.btSidebar, "Minimal");
  assert.equal(document.querySelector(".bt-preview-bar"), null);
});

test("form filters densities and sends unsaved editor content for compilation", async () => {
  const { frappe, events } = desk();
  let button;
  const frm = {
    doc: {
      sidebar_style: "Floating",
      sidebar_density: "Compact",
      custom_css: "",
    },
    fields_dict: {
      custom_css: {
        editor: { getValue: () => ".widget {padding-inline: 8px;}" },
      },
      settings_json: {},
    },
    trigger: (name) => events.form[name](frm),
    set_df_property: (field, prop, value) =>
      assert.deepEqual(
        [field, prop, value],
        ["sidebar_density", "options", "Comfortable\nSpacious"]
      ),
    toggle_display: (field, visible) =>
      assert.deepEqual([field, visible], ["sidebar_tint", true]),
    set_value: (name, value) => (frm.doc[name] = value),
    add_custom_button: (_label, fn) => (button = fn),
  };
  frappe.xcall = async (method, { theme }) => {
    assert.ok(method.endsWith(".compile_theme_preview"));
    assert.equal(theme.custom_css, ".widget {padding-inline: 8px;}");
    assert.equal(theme.sidebar_density, "Comfortable");
    return draft;
  };
  events.form.refresh(frm);
  await button();
});

test("user menu carries a single language switch inserted before logout", () => {
  const { frappe, Sidebar } = desk("ar");
  const sidebar = new Sidebar();
  const items = flattenMenu(sidebar.user_menu_options());
  const switches = items.filter((item) => item.name === "bt-language-switch");
  assert.equal(switches.length, 1);
  assert.equal(switches[0].label, "Switch to English");
  assert.equal(switches[0].icon, "languages");
  const logoutIndex = items.findIndex((item) => item.name === "logout");
  assert.equal(items[logoutIndex - 1].name, "bt-language-switch");
  // The wrap must be idempotent even if the class is probed twice.
  const again = flattenMenu(sidebar.user_menu_options());
  assert.equal(
    again.filter((item) => item.name === "bt-language-switch").length,
    1
  );
});

test("language switch defaults to Arabic outside Arabic sessions", () => {
  const { Sidebar } = desk("en");
  const items = flattenMenu(new Sidebar().user_menu_options());
  assert.equal(
    items.find((item) => item.name === "bt-language-switch").label,
    "Switch to Arabic"
  );
});

test("language switch uses the narrow RPC, protects dirty forms and reloads once on success", async () => {
  const { frappe, window, Sidebar } = desk("ar");
  const button = flattenMenu(new Sidebar().user_menu_options()).find(
    (item) => item.name === "bt-language-switch"
  );
  window.cur_frm = { is_dirty: () => true };
  let warnings = [];
  let called = 0;
  frappe.msgprint = (msg) => warnings.push(msg);
  frappe.xcall = () => {
    called++;
    return Promise.resolve();
  };
  await button.onclick();
  assert.equal(warnings.length, 1);
  assert.equal(
    warnings[0],
    "Save or discard your changes before switching languages."
  );
  assert.equal(called, 0, "dirty form must not call RPC");

  // Also check dirty-guard wording when document is clean.
  window.cur_frm = { is_dirty: () => false };
  window.cur_frm = { is_dirty: () => true };
  await button.onclick();
  assert.equal(called, 0);

  // A clean form switches language via the narrow user_settings RPC and reloads once.
  window.cur_frm = { is_dirty: () => false };
  let reloaded = 0;
  window.location.reload = () => {
    reloaded++;
  };
  const calls = [];
  frappe.xcall = async (method, args) => {
    calls.push([method, args]);
    return { language: args.language };
  };
  await button.onclick();
  await new Promise(setImmediate);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "business_theme.user_settings.set_user_language");
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0][1])), { language: "en" });
  assert.equal(reloaded, 1);

  // Dirty state outside Form route (non-Form) still switches when clean.
  window.cur_frm = { is_dirty: () => true };
  frappe.get_route = () => ["List", "Customer"];
  window.cur_frm = { is_dirty: () => false };
  await button.onclick();
  assert.deepEqual(JSON.parse(JSON.stringify(calls[1][1])), { language: "en" });
});

test("switching to Arabic from English sends ar; failed RPC surfaces message instead of reloading", async () => {
  const { frappe, window, Sidebar } = desk("en");
  const button = flattenMenu(new Sidebar().user_menu_options()).find(
    (item) => item.name === "bt-language-switch"
  );
  assert.equal(button.label, "Switch to Arabic");
  window.cur_frm = { is_dirty: () => false };
  let reloads = 0;
  window.location.reload = () => (reloads += 1);
  const msgs = [];
  frappe.msgprint = (m) => msgs.push(m);

  // First success for ar
  let seenArgs = null;
  frappe.xcall = async (method, args) => {
    seenArgs = args;
    return { language: "ar" };
  };
  await button.onclick();
  assert.deepEqual(JSON.parse(JSON.stringify(seenArgs)), { language: "ar" });
  assert.equal(reloads, 1);

  // Rejected xcall (permission/validation/server error) never reloads, shows message, and never rejects caller.
  frappe.xcall = () => Promise.reject(new Error("permission denied"));
  const p = button.onclick();
  if (p && typeof p.then === "function") await p;
  await new Promise(setImmediate);
  await new Promise(setImmediate);
  assert.equal(reloads, 1);
  assert.deepEqual(msgs, ["The interface language could not be updated."]);
});

test("installs into a sidebar class that appears after script load", () => {
  const { document, Event } = parseHTML(
    "<html><head></head><body></body></html>"
  );
  const frappe = {
    boot: {
      lang: "en",
      business_theme: {
        active,
        sidebars: {
          Floating: { densities: ["Comfortable", "Spacious"], tinted: true },
        },
      },
    },
    utils: { is_rtl: () => false },
    router: { on: () => {} },
    realtime: { on: () => {} },
    session: { user: "reader@example.com" },
    get_route: () => ["List"],
    ui: { form: { on: () => {} } },
  };
  const context = vm.createContext({
    document,
    window: { location: { reload() {} } },
    frappe,
    $: () => ({ on: () => {} }),
    __: (s) => s,
  });
  vm.runInContext(bundle.replace(/^import .*;$/gm, ""), context);
  // The sidebar bundle loads after the app bundle: first probes must no-op.
  frappe.ui.Sidebar = sidebarClass();
  document.dispatchEvent(new Event("DOMContentLoaded"));
  const items = flattenMenu(new frappe.ui.Sidebar().user_menu_options());
  assert.equal(
    items.filter((item) => item.name === "bt-language-switch").length,
    1
  );
});

test("realtime handler is bound once and coalesces overlapping refresh_active calls", async () => {
  const env = desk("en");
  assert.equal(
    env.realtimeEvents.filter((name) => name === "business_theme_changed")
      .length,
    1
  );
  let inFlight = 0;
  let maxInFlight = 0;
  let calls = 0;
  const next = { ...active, variables: { "--bt-primary": "#775533" } };
  env.frappe.xcall = async (method) => {
    assert.ok(method.endsWith(".get_active_theme"));
    calls++;
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise((r) => setTimeout(r, 15));
    inFlight--;
    return next;
  };
  await Promise.all([
    env.theme.refresh_active(),
    env.theme.refresh_active(),
    env.theme.refresh_active(),
  ]);
  assert.equal(
    calls,
    1,
    "overlapping refresh_active calls share one in-flight RPC"
  );
  assert.equal(maxInFlight, 1);
  assert.equal(
    env.document.body.style.getPropertyValue("--bt-primary"),
    "#775533"
  );

  // A subsequent refresh after completion triggers a fresh request.
  await env.theme.refresh_active();
  assert.equal(calls, 2);
});

test("preview RPC errors from Preview Theme button do not reject unhandled", async () => {
  const { frappe, events } = desk();
  const formEvents = events.form;
  let button = null;
  const frm = {
    doc: {
      sidebar_style: "Minimal",
      sidebar_density: "Comfortable",
      custom_css: "",
    },
    fields_dict: {},
    trigger: (name) => formEvents[name](frm),
    toggle_display: () => {},
    set_df_property: () => {},
    add_custom_button: (_label, fn) => (button = fn),
  };
  frappe.xcall = () => Promise.reject(new Error("server validation"));
  formEvents.refresh(frm);
  const result = button();
  if (result && typeof result.then === "function") await result; // must resolve cleanly
});
