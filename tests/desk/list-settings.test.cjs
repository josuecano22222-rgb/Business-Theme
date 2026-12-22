// Unit tests for Frappe v16 native column handle keyboard adapter.
// Context intentionally has NO `$` and NO timers (mirrors list bundle loading constraints).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { parseHTML } = require("linkedom");

const root = path.resolve(__dirname, "../..");
const source = fs.readFileSync(
  path.join(root, "business_theme/public/js/business_theme_list.bundle.js"),
  "utf8"
);

function setup() {
  const { document, window } = parseHTML(
    '<html><body><div class="result"></div></body></html>'
  );
  const container = document.querySelector(".result");

  // Mirrors Frappe v16 list_view.js structure:
  // - Subject has no hidden-xs; other non-tag cols carry hidden-xs.
  // - Tag col is .tag-col.hide with NO native handle.
  // - Status column is {type: "Status"} with NO col.df at all, while its DOM
  //   header/row cells use data-fieldname="status_field".
  const baseColumns = () => [
    { type: "Subject", df: { fieldname: "subject", label: "Subject" } },
    { type: "Tag", df: { fieldname: "_user_tags" } },
    { type: "Status" },
    { type: "Field", df: { fieldname: "customer", label: "Customer" } },
    { type: "Field", df: { fieldname: "name", label: "ID" } },
  ];

  const fieldnameOf = (col) =>
    col.type === "Status" ? "status_field" : col.df?.fieldname || "";

  let setupCalls = 0;
  let refreshCalls = 0;

  class ListView {
    constructor(viewName = "List") {
      this.view_name = viewName;
      this.doctype = "Customer";
      this.columns = baseColumns();
      this.fields = [
        ["subject", "Link"],
        ["customer", "Link"],
        ["name", "Data"],
      ];
      this.column_max_widths = {};
      this.list_view_settings = {};
      this.$result = {
        0: container,
        toggleClass() {
          throw new Error("adapter must not call toggleClass on $result");
        },
        css() {
          throw new Error("adapter must not call css on $result");
        },
      };
      this.savedWidths = [];
    }

    render_header() {
      if (this.keepDom) return;
      const headerCells = this.columns
        .map((col) => {
          const fn = fieldnameOf(col);
          const isSubject = col.type === "Subject";
          const isTag = col.type === "Tag";
          const classes = [
            "list-row-col",
            isSubject ? "list-subject level" : "",
            isTag
              ? "tag-col hide hidden-xs ellipsis"
              : !isSubject
                ? "hidden-xs"
                : "",
          ]
            .filter(Boolean)
            .join(" ");
          const handle = !isTag
            ? '<div class="list-col-resize-handle"></div>'
            : "";
          return `<div class="${classes}" data-fieldname="${fn}"><span>${
            col.df?.label || col.type
          }</span>${handle}</div>`;
        })
        .join("");
      const rowCells = this.columns
        .map((col) => {
          const fn = fieldnameOf(col);
          const isTag = col.type === "Tag";
          const classes = isTag
            ? "list-row-col tag-col hide hidden-xs ellipsis"
            : col.type === "Subject"
              ? "list-row-col list-subject ellipsis"
              : "list-row-col hidden-xs ellipsis";
          return `<div class="${classes}" data-fieldname="${fn}">value</div>`;
        })
        .join("");
      container.innerHTML =
        `<header class="level list-row-head text-muted"><div class="level-left list-header-subject">${headerCells}</div></header>` +
        `<div class="list-row-container"><div class="level list-row"><div class="level-left">${rowCells}</div></div></div>`;
      for (const cell of container.querySelectorAll(".list-row-col")) {
        cell.getBoundingClientRect = () => ({
          width: parseInt(cell.style.width || "150", 10) || 150,
        });
      }
    }

    setup_columns() {
      setupCalls++;
    }

    refresh_columns() {
      refreshCalls++;
      this.setup_columns();
    }

    save_column_width(fn, width) {
      this.savedWidths.push([fn, width]);
    }
  }

  const originalRenderHeader = ListView.prototype.render_header;
  const originalSetupColumns = ListView.prototype.setup_columns;
  const originalRefreshColumns = ListView.prototype.refresh_columns;

  const frappe = { views: { ListView } };
  const context = {
    frappe,
    window: { cur_list: null },
    document,
    getComputedStyle(el) {
      let node = el;
      while (node) {
        if (node.getAttribute && node.getAttribute("dir")) {
          return { direction: node.getAttribute("dir") };
        }
        node = node.parentNode;
      }
      return { direction: "ltr" };
    },
    __: (str, args) =>
      String(str).replace(/\{(\d+)\}/g, (_, i) =>
        args && args[i] !== undefined ? String(args[i]) : ""
      ),
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  vm.runInContext(source, context); // double execution must stay idempotent

  function makeView(viewName = "List") {
    const view = new ListView(viewName);
    context.window.cur_list = view;
    return view;
  }

  const handleFor = (fieldname) =>
    container.querySelector(
      `.list-row-head .list-row-col[data-fieldname="${fieldname}"] .list-col-resize-handle`
    );
  const cellsFor = (fieldname) =>
    Array.from(
      container.querySelectorAll(`.list-row-col[data-fieldname="${fieldname}"]`)
    );
  const headCells = (fieldname) =>
    Array.from(
      container.querySelectorAll(
        `.list-row-head .list-row-col[data-fieldname="${fieldname}"]`
      )
    );
  const rowCells = (fieldname) =>
    Array.from(
      container.querySelectorAll(
        `.list-row .level-left .list-row-col[data-fieldname="${fieldname}"]`
      )
    );

  function fireKey(el, key, shiftKey = false) {
    const ev = new window.Event("keydown", { bubbles: true, cancelable: true });
    ev.key = key;
    ev.shiftKey = shiftKey;
    el.dispatchEvent(ev);
    return ev;
  }

  function fireDblClick(el) {
    const ev = new window.Event("dblclick", {
      bubbles: true,
      cancelable: true,
    });
    el.dispatchEvent(ev);
    return ev;
  }

  return {
    window,
    context,
    container,
    ListView,
    originalRenderHeader,
    originalSetupColumns,
    originalRefreshColumns,
    makeView,
    handleFor,
    cellsFor,
    headCells,
    rowCells,
    fireKey,
    fireDblClick,
    getStats: () => ({ setupCalls, refreshCalls }),
  };
}

test("v4 adapter keeps native columns/fields/settings untouched and wraps only render_header", () => {
  const env = setup();
  const { ListView, container } = env;
  assert.equal(ListView.prototype.__business_theme_list, true);
  assert.equal(ListView.prototype.render_header.__bt_wrapped, true);
  assert.equal(ListView.prototype.setup_columns, env.originalSetupColumns);
  assert.equal(ListView.prototype.refresh_columns, env.originalRefreshColumns);
  assert.notEqual(ListView.prototype.render_header, env.originalRenderHeader);

  // Inherited wrapped render_header must not be double-wrapped on a subclass.
  class SubListView extends ListView {}
  const before = SubListView.prototype.render_header;
  SubListView.prototype.render_header = before; // own property pointing at wrapped fn
  env.context.frappe.views.ListView = SubListView;
  env.context.frappe.business_theme_list.install();
  assert.equal(SubListView.prototype.render_header, before);
  env.context.frappe.views.ListView = ListView;

  const view = env.makeView("List");
  const fieldsBefore = JSON.stringify(view.fields);
  const columnsBefore = view.columns.map((c) => c.df?.fieldname || c.type);
  const tagsShownBefore = view.tags_shown;

  view.render_header();
  view.refresh_columns();
  const stats = env.getStats();

  assert.equal(container.classList.contains("bt-scrollable-list"), false);
  assert.equal(container.style.getPropertyValue("--bt-list-min-width"), "");
  assert.equal(container.getAttribute("role"), null);
  assert.equal(container.getAttribute("tabindex"), null);
  assert.equal(JSON.stringify(view.fields), fieldsBefore);
  assert.deepEqual(
    view.columns.map((c) => c.df?.fieldname || c.type),
    columnsBefore
  );
  assert.equal(view.tags_shown, tagsShownBefore);
  assert.equal(
    stats.refreshCalls,
    1,
    "refresh_columns runs directly once (not wrapped)"
  );
  assert.equal(
    stats.setupCalls,
    1,
    "no parallel setup_columns side effects from adapter"
  );

  const d = env.context.frappe.business_theme_list.diagnostics();
  assert.equal(d.version, "4");
  assert.equal(d.patched, true);
  assert.equal(d.active, true);
  assert.equal(d.doctype, "Customer");
  assert.equal(d.view, "List");
  assert.equal(
    d.handles,
    4,
    "Frappe rendered handles on the 4 non-Tag columns"
  );
  assert.equal(d.enhanced, 4);
});

test("native handles receive keyboard semantics once; tag handles are skipped", () => {
  const env = setup();
  const view = env.makeView("List");
  view.render_header();

  const customerHandle = env.handleFor("customer");
  assert.ok(customerHandle);
  assert.equal(customerHandle.getAttribute("tabindex"), "0");
  assert.equal(customerHandle.getAttribute("role"), "separator");
  assert.equal(customerHandle.getAttribute("aria-orientation"), "vertical");
  assert.equal(customerHandle.getAttribute("aria-valuemin"), "50");
  assert.equal(customerHandle.getAttribute("aria-valuemax"), "400");
  assert.equal(customerHandle.getAttribute("aria-valuenow"), "150");
  assert.equal(customerHandle.getAttribute("data-bt-enhanced"), "1");
  assert.equal(
    customerHandle.getAttribute("aria-label"),
    "Resize Customer column"
  );
  assert.ok(customerHandle.title.includes("Home"));

  // Status col has NO col.df — label and fieldname come from type/Status fallback.
  const statusHandle = env.handleFor("status_field");
  assert.equal(statusHandle.getAttribute("aria-label"), "Resize Status column");
  assert.equal(statusHandle.getAttribute("data-bt-enhanced"), "1");
  assert.equal(env.handleFor("subject").getAttribute("data-bt-enhanced"), "1");

  // Tag col header has NO handle from Frappe.
  const tagCol = env.container.querySelector(
    '.list-row-head .tag-col[data-fieldname="_user_tags"]'
  );
  assert.equal(tagCol.querySelectorAll(".list-col-resize-handle").length, 0);

  // Even a manually injected handle inside .tag-col is left alone.
  const fakeTagHandle = env.container.ownerDocument.createElement("div");
  fakeTagHandle.className = "list-col-resize-handle";
  tagCol.appendChild(fakeTagHandle);
  view.keepDom = true;
  view.render_header();
  assert.equal(fakeTagHandle.getAttribute("data-bt-enhanced"), null);
  assert.equal(fakeTagHandle.getAttribute("tabindex"), null);
});

test("Arrow keys resize header + row cells together and save via Frappe's own API", () => {
  const env = setup();
  const view = env.makeView("List");
  view.render_header();
  const h = env.handleFor("customer");

  const ev1 = env.fireKey(h, "ArrowRight");
  assert.equal(ev1.defaultPrevented, true);
  assert.equal(view.column_max_widths.customer, 160);
  for (const cell of env.cellsFor("customer")) {
    assert.equal(cell.style.width, "160px");
    assert.equal(cell.style.flex, "0 0 160px");
  }
  assert.equal(env.headCells("customer").length, 1);
  assert.equal(env.rowCells("customer").length, 1);
  assert.equal(h.getAttribute("aria-valuenow"), "160");
  assert.deepEqual(view.savedWidths[view.savedWidths.length - 1], [
    "customer",
    160,
  ]);

  env.fireKey(h, "ArrowRight", true); // Shift steps 40
  assert.equal(view.column_max_widths.customer, 200);

  for (let i = 0; i < 20; i++) env.fireKey(h, "ArrowRight", true);
  assert.equal(view.column_max_widths.customer, 400);
  assert.equal(h.getAttribute("aria-valuenow"), "400");
  for (let i = 0; i < 20; i++) env.fireKey(h, "ArrowLeft", true);
  assert.equal(view.column_max_widths.customer, 50);
  assert.equal(h.getAttribute("aria-valuenow"), "50");

  // Home resets only this column and deletes df.width so native code won't re-apply.
  view.column_max_widths.other_col = 210;
  view.columns[3].df.width = 120;
  env.fireKey(h, "Home");
  assert.equal("customer" in view.column_max_widths, false);
  assert.equal(view.column_max_widths.other_col, 210);
  assert.equal("width" in view.columns[3].df, false);
  for (const cell of env.cellsFor("customer")) {
    assert.equal(cell.style.width, "");
    assert.equal(cell.style.flex, "");
  }
  const last = view.savedWidths[view.savedWidths.length - 1];
  assert.equal(last[0], "customer");
  assert.equal(last.length, 2);
  assert.equal(last[1], undefined);
  assert.equal(h.getAttribute("aria-valuenow"), "150");

  // Double-click reset (Home returned width to default 150, so +40 = 190).
  env.fireKey(h, "ArrowRight", true);
  assert.equal(view.column_max_widths.customer, 190);
  view.columns[3].df.width = 190;
  const dbl = env.fireDblClick(h);
  assert.equal(dbl.defaultPrevented, true);
  assert.equal("customer" in view.column_max_widths, false);
  assert.equal("width" in view.columns[3].df, false);
  for (const cell of env.cellsFor("customer")) {
    assert.equal(cell.style.width, "");
    assert.equal(cell.style.flex, "");
  }
});

test("click on handle stops propagation to header column sort", () => {
  const env = setup();
  const view = env.makeView("List");
  view.render_header();
  const h = env.handleFor("customer");
  let bubbled = 0;
  env.container
    .querySelector(".list-header-subject")
    .addEventListener("click", () => {
      bubbled++;
    });
  h.dispatchEvent(
    new env.window.Event("click", { bubbles: true, cancelable: true })
  );
  assert.equal(
    bubbled,
    0,
    "handle click never bubbles up to sortable column label"
  );
});

test("RTL direction reverses arrow delta (ArrowRight shrinks 150->140)", () => {
  const env = setup();
  const view = env.makeView("List");
  env.container.setAttribute("dir", "rtl");
  view.render_header();
  const h = env.handleFor("customer");
  env.fireKey(h, "ArrowRight");
  assert.equal(view.column_max_widths.customer, 140);
  for (const cell of env.cellsFor("customer")) {
    assert.equal(cell.style.width, "140px");
  }
  env.fireKey(h, "ArrowLeft");
  assert.equal(view.column_max_widths.customer, 150);
});

test("disable_scrolling, is_mobile() and non-List view_name prevent keyboard resizing", () => {
  const env = setup();

  // 1. list_view_settings.disable_scrolling = true (blocks arrows AND Home/dblclick)
  {
    const view = env.makeView("List");
    view.list_view_settings = { disable_scrolling: true };
    view.render_header();
    const h = env.handleFor("customer");
    env.fireKey(h, "ArrowRight");
    env.fireKey(h, "ArrowLeft");
    env.fireKey(h, "Home");
    env.fireDblClick(h);
    assert.deepEqual(view.column_max_widths, {});
    assert.equal(view.savedWidths.length, 0);
    assert.equal(env.cellsFor("customer")[0].style.width, "");
  }

  // 2. frappe.is_mobile() -> true (and restore after)
  {
    const view = env.makeView("List");
    env.context.frappe.is_mobile = () => true;
    try {
      view.render_header();
      const h = env.handleFor("customer");
      env.fireKey(h, "ArrowRight");
      env.fireKey(h, "Home");
      assert.deepEqual(view.column_max_widths, {});
      assert.equal(view.savedWidths.length, 0);
    } finally {
      delete env.context.frappe.is_mobile;
    }
  }

  // 3. Non-List view_name ("Kanban") is not enhanced.
  {
    const view = env.makeView("Kanban");
    view.render_header();
    const h = env.handleFor("customer");
    assert.equal(h.getAttribute("data-bt-enhanced"), null);
    const d = env.context.frappe.business_theme_list.diagnostics();
    assert.equal(d.active, false);
  }
});
