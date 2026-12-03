const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { parseHTML } = require("linkedom");

const source = fs.readFileSync(
  path.join(
    __dirname,
    "../../business_theme/public/js/business_theme_list.bundle.js"
  ),
  "utf8"
);

// Mirrors Frappe v16.62.2's list_view.js: no total_fields; columns are sliced
// to max_number_of_fields (50) by the framework; native header cells carry
// data-fieldname and (except Tag/hidden columns) a .list-col-resize-handle.
const baseColumns = [
  { type: "Subject", df: { fieldname: "title", label: "Title" } },
  { type: "Tag" },
  { type: "Status" },
  { type: "Field", df: { fieldname: "customer", label: "Customer" } },
  { type: "Field", df: { fieldname: "name", label: "ID" } },
];

function environment() {
  const { document, Event } = parseHTML(
    "<html><head></head><body></body></html>"
  );
  const window = {
    location: { host: "site.example" },
    localStorage: {
      getItem: () => null,
      setItem: () => {
        throw new Error("localStorage must not be used by the v16 adapter");
      },
    },
  };
  class ListView {
    constructor() {
      this.column_max_widths = {};
      this.tags_shown = false;
    }
    setup_columns() {
      // v16 semantics: slice happens inside the framework with max 50 columns.
      this.columns = baseColumns.slice();
    }
    render_header() {
      const header = this.$result[0].querySelector(".list-header-subject");
      header.innerHTML = this.columns
        .map((c) => {
          const headerFieldname =
            c.type === "Status" ? "status_field" : c.df?.fieldname;
          const classes = [
            "list-row-col",
            c.type === "Tag" ? "tag-col hide" : "",
            c.type === "Subject" ? "list-subject" : "",
          ]
            .filter(Boolean)
            .join(" ");
          const handle =
            headerFieldname && c.type !== "Tag"
              ? '<div class="list-col-resize-handle"></div>'
              : "";
          return `<div class="${classes}" data-fieldname="${
            headerFieldname || ""
          }"><span>${c.type}</span>${handle}</div>`;
        })
        .join("");
      // Linkedom reports zero geometry; pretend every cell is 150px wide so
      // keyboard math is deterministic.
      header.querySelectorAll(".list-row-col").forEach((cell) => {
        cell.getBoundingClientRect = () => ({ width: 150 });
      });
    }
    apply_column_widths() {
      this.appliedCount = (this.appliedCount || 0) + 1;
    }
    save_column_width(fieldname, width) {
      (this.savedWidths ||= {})[fieldname] = width;
    }
    toggle_right_border() {
      this.borderToggled = true;
    }
    refresh_columns(meta, settings) {
      this.refreshed = [meta, settings, this.fields.slice()];
      return Promise.resolve();
    }
    set_stats() {
      this.fields.push("workflow_state");
    }
    async setup_fields() {
      this.fields.push("new_field");
    }
  }
  const frappe = { views: { ListView }, session: { user: "alice" } };
  const context = vm.createContext({
    frappe,
    window,
    document,
    getComputedStyle: () => ({
      direction: document.documentElement.dir || "ltr",
    }),
    __: (s, args) => (args ? s.replace("{0}", args[0]) : s),
  });
  vm.runInContext(source, context);
  vm.runInContext(source, context); // hot reload must not wrap twice
  function makeView(doctype = "Task", settings = { fields: "[]" }) {
    const el = document.createElement("div");
    el.innerHTML =
      '<header class="list-row-head"><div class="list-header-subject"></div></header><div class="list-row-container"><div class="list-row"><div class="level-left"></div></div></div>';
    document.body.appendChild(el);
    const wrapper = {
      0: el,
      toggleClass: (name, enabled) => el.classList.toggle(name, enabled),
      attr: (attrs) =>
        Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v)),
    };
    const view = new ListView();
    view.fields = [];
    view.view_name = "List";
    view.doctype = doctype;
    view.list_view_settings = settings;
    view.$result = wrapper;
    view.setup_columns();
    view.render_header();
    return view;
  }
  function event(type, props = {}) {
    const e = new Event(type, { bubbles: true, cancelable: true });
    Object.assign(e, props);
    return e;
  }
  function handleFor(view, fieldname) {
    return view.$result[0].querySelector(
      `.list-row-col[data-fieldname="${fieldname}"] .list-col-resize-handle`
    );
  }
  return {
    document,
    Event,
    storage: window.localStorage,
    ListView,
    makeView,
    event,
    handleFor,
  };
}

test("marks the scroll container without any total_fields involvement", () => {
  const env = environment();
  const view = env.makeView();
  assert.equal(view.list_view_settings.total_fields, undefined);
  assert.ok(view.$result[0].classList.contains("bt-scrollable-list"));
  assert.equal(view.$result[0].getAttribute("role"), "region");
  assert.equal(
    view.$result[0].getAttribute("aria-label"),
    "Scrollable list results"
  );
  // Subject 240 + Status 150 + Customer 150 + ID 150 = 690 + 4 gaps (60)
  // = 750; plus 180 activity allowance. Tag is hidden by default.
  assert.equal(
    view.$result[0].style.getPropertyValue("--bt-list-min-width"),
    "930px"
  );
  // No framework style tag is injected by the adapter anymore.
  assert.equal(env.document.getElementById("bt-list-column-widths"), null);
});

test("native handles are enhanced with separator semantics and aria limits", () => {
  const env = environment();
  const view = env.makeView();
  for (const fieldname of ["title", "status_field", "customer", "name"]) {
    const handle = env.handleFor(view, fieldname);
    assert.ok(handle, `handle exists for ${fieldname}`);
    assert.equal(handle.getAttribute("role"), "separator");
    assert.equal(handle.getAttribute("aria-orientation"), "vertical");
    assert.equal(handle.getAttribute("aria-valuemin"), "50");
    assert.equal(handle.getAttribute("aria-valuemax"), "400");
    assert.equal(handle.getAttribute("aria-col-fieldname"), fieldname);
    assert.equal(handle.getAttribute("tabindex"), "0");
  }
  assert.equal(
    env.handleFor(view, "customer").getAttribute("aria-label"),
    "Resize Customer column"
  );
  // Tag columns never carry a handle.
  assert.equal(
    view.$result[0].querySelector(".tag-col .list-col-resize-handle"),
    null
  );
});

test("arrow keys resize via clamped native state and persist through save_column_width", () => {
  const env = environment();
  const view = env.makeView();
  const handle = env.handleFor(view, "customer");
  handle.dispatchEvent(env.event("keydown", { key: "ArrowRight" }));
  assert.equal(view.column_max_widths.customer, 160);
  assert.equal(view.savedWidths.customer, 160);
  const cell = view.$result[0].querySelector(
    '.list-row-col[data-fieldname="customer"]'
  );
  assert.equal(cell.style.width, "160px");
  handle.dispatchEvent(
    env.event("keydown", { key: "ArrowRight", shiftKey: true })
  );
  assert.equal(view.column_max_widths.customer, 200);
  handle.dispatchEvent(env.event("keydown", { key: "ArrowLeft" }));
  assert.equal(view.column_max_widths.customer, 190);
  // Clamp at the native maximum.
  for (let i = 0; i < 30; i++) {
    handle.dispatchEvent(
      env.event("keydown", { key: "ArrowRight", shiftKey: true })
    );
  }
  assert.equal(view.column_max_widths.customer, 400);
});

test("Home and double-click reset the native width state", () => {
  const env = environment();
  const view = env.makeView();
  const handle = env.handleFor(view, "customer");
  handle.dispatchEvent(env.event("keydown", { key: "ArrowRight" }));
  assert.equal(view.column_max_widths.customer, 160);
  handle.dispatchEvent(env.event("keydown", { key: "Home" }));
  assert.equal(view.column_max_widths.customer, undefined);
  assert.equal(view.savedWidths.customer, undefined);
  const cell = view.$result[0].querySelector(
    '.list-row-col[data-fieldname="customer"]'
  );
  assert.equal(cell.style.width, "");
  handle.dispatchEvent(env.event("keydown", { key: "ArrowRight" }));
  handle.dispatchEvent(env.event("dblclick"));
  assert.equal(view.column_max_widths.customer, undefined);
});

test("RTL arrows follow physical direction", () => {
  const env = environment();
  env.document.documentElement.dir = "rtl";
  const view = env.makeView();
  const handle = env.handleFor(view, "customer");
  handle.dispatchEvent(env.event("keydown", { key: "ArrowRight" }));
  assert.equal(
    view.column_max_widths.customer,
    140,
    "ArrowRight shrinks the column in RTL"
  );
  handle.dispatchEvent(env.event("keydown", { key: "ArrowLeft" }));
  assert.equal(view.column_max_widths.customer, 150);
});

test("min-width tracks tag visibility and resized columns", () => {
  const env = environment();
  const view = env.makeView();
  view.tags_shown = true;
  view.render_header();
  // Tag now counts: +165
  assert.equal(
    view.$result[0].style.getPropertyValue("--bt-list-min-width"),
    "1095px"
  );
  const handle = env.handleFor(view, "name");
  handle.dispatchEvent(
    env.event("keydown", { key: "ArrowRight", shiftKey: true })
  );
  // name 150 -> 190 (+40): min-width grows by 40
  assert.equal(
    view.$result[0].style.getPropertyValue("--bt-list-min-width"),
    "1135px"
  );
});

test("refresh_columns rebuilds query fields and retains workflow field before native refresh", async () => {
  const env = environment();
  const view = env.makeView();
  view.fields = ["old_field"];
  const meta = { name: "Example" };
  const settings = { fields: '[{"fieldname":"customer"}]' };
  await view.refresh_columns(meta, settings);
  assert.equal(view.refreshed[0], meta);
  assert.equal(view.refreshed[1], settings);
  assert.deepEqual(Array.from(view.refreshed[2]), [
    "workflow_state",
    "new_field",
  ]);
});

test("resize handle does not trigger header clicks", () => {
  const env = environment();
  const view = env.makeView();
  let bubbled = 0;
  view.$result[0]
    .querySelector(".list-header-subject")
    .addEventListener("click", () => bubbled++);
  env.handleFor(view, "customer").dispatchEvent(env.event("click"));
  assert.equal(bubbled, 0);
});

test("non-list views keep native behavior", () => {
  const env = environment();
  const view = env.makeView();
  view.view_name = "Kanban";
  view.setup_columns();
  view.render_header();
  assert.equal(view.$result[0].classList.contains("bt-scrollable-list"), false);
  assert.equal(
    view.$result[0].querySelector('[role="separator"]'),
    null,
    "handles are not enhanced outside the List view"
  );
});

test("installs after late ListView loading and can patch a replacement class on navigation", () => {
  const { document, Event } = parseHTML(
    "<html><head></head><body></body></html>"
  );
  let routeChange;
  const frappe = {
    views: {},
    session: { user: "alice" },
    router: {
      on: (_event, fn) => {
        routeChange = fn;
      },
    },
  };
  const context = vm.createContext({
    frappe,
    document,
    window: { location: { host: "example" } },
    __: (s) => s,
  });
  vm.runInContext(source, context);
  assert.equal(frappe.business_theme_list.diagnostics().patched, false);
  class LateView {
    setup_columns() {}
    render_header() {}
    refresh_columns() {}
  }
  frappe.views.ListView = LateView;
  document.dispatchEvent(new Event("DOMContentLoaded"));
  assert.equal(frappe.business_theme_list.diagnostics().patched, true);
  const first = LateView.prototype.setup_columns;
  routeChange();
  assert.equal(
    LateView.prototype.setup_columns,
    first,
    "retries must not wrap twice"
  );
  class Inherited extends LateView {}
  frappe.views.ListView = Inherited;
  routeChange();
  assert.equal(
    Inherited.prototype.setup_columns,
    first,
    "inherited adapter must not be wrapped twice"
  );
  class Replacement {
    setup_columns() {}
    render_header() {}
    refresh_columns() {}
  }
  frappe.views.ListView = Replacement;
  routeChange();
  assert.equal(Replacement.prototype.__business_theme_list, true);
});
