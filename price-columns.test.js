import test from "node:test";
import assert from "node:assert/strict";
import { METRICS, DEFAULT_COLUMNS, normalizeColumns, visibleMetrics, moveColumn, columnLayout, metricMarkup, formatVolume } from "./price-columns.js";
import { normalizeMarkets, createMarketQuery } from "./market-data.js";
import { createColumnsUI } from "./price-columns-ui.js";

const ids = METRICS.map(metric => metric.id);
test("configuration defaults, repairs invalid/old values and respects an explicit empty selection", () => {
  for (const value of [undefined, null, [], "bad", { version: 99 }, { visible: [] }]) assert.deepEqual(normalizeColumns(value), DEFAULT_COLUMNS);
  assert.deepEqual(normalizeColumns({ version: 1, order: ["volume24h", "volume24h", null, "<script>"], visible: ["volume24h", "bad", "volume24h"] }), {
    version: 1, order: ["volume24h", ...ids.slice(0, 4)], visible: ["volume24h"]
  });
  assert.deepEqual(visibleMetrics({ version: 1, visible: [], order: [] }), []);
  assert.deepEqual(normalizeColumns({ version: 1, order: {}, visible: "bad" }), DEFAULT_COLUMNS);
});

test("every visibility combination and permutation preserves user order; Asset stays first in layout", () => {
  const permutations = values => values.length ? values.flatMap((value, index) => permutations(values.filter((_, i) => i !== index)).map(rest => [value, ...rest])) : [[]];
  for (const order of permutations(ids)) for (let mask = 0; mask < 32; mask++) {
    const visible = ids.filter((_, index) => mask & (1 << index));
    const config = { version: 1, order, visible };
    assert.deepEqual(visibleMetrics(config).map(metric => metric.id), order.filter(id => visible.includes(id)));
    assert.ok(columnLayout(config).grid.startsWith("minmax(62px, 1fr)"));
    assert.equal(columnLayout(config).metrics.length, visible.length);
  }
  const moved = moveColumn(DEFAULT_COLUMNS, "volume24h", "marketCap");
  assert.equal(moved.order[0], "volume24h");
  assert.deepEqual(moveColumn(moved, "bad", "price"), moved);
  assert.deepEqual(DEFAULT_COLUMNS.order, ids);
});

test("volume reuses provider total_volume for default/custom assets and rejects malformed/negative values without losing zero", () => {
  const values = [0, 123, -1, null, undefined, Infinity, NaN, "123"];
  const assetIds = values.map((_, index) => index ? `custom-${index}` : "bitcoin");
  const snapshot = normalizeMarkets(values.map((total_volume, index) => ({ id: assetIds[index], total_volume })), createMarketQuery("eur", assetIds), 1000);
  assert.equal(snapshot.markets.bitcoin.volume24h, 0);
  assert.equal(snapshot.markets["custom-1"].volume24h, 123);
  for (const id of assetIds.slice(2)) assert.equal(snapshot.markets[id].volume24h, null);
  assert.equal(formatVolume(0), "$0");
  assert.equal(formatVolume(850000000, "eur"), "€850.00M");
  assert.equal(formatVolume(125000), "$125.00K");
  for (const value of values.slice(2)) assert.equal(formatVolume(value), "-");
});

test("each metric renders independently with currency and missing-value handling; hidden charts are never read", () => {
  const market = { price: 12, marketCap: 1e9, volume24h: 850e6, change24h: -2, history7d: [1, 2] };
  for (const id of ids) assert.match(metricMarkup(id, market, "eur"), /class="cell-/);
  assert.match(metricMarkup("volume24h", market, "eur"), /€850.00M/);
  assert.match(metricMarkup("price", market, "usd"), /\$12.00/);
  assert.match(metricMarkup("history7d", market), /price-sparkline up/);
  assert.match(metricMarkup("history7d", null), /unavailable/);
  assert.match(metricMarkup("volume24h", null), />-<\/div>/);
  const hidden = { price: 1, get history7d() { throw Error("Hidden history processed"); } };
  assert.match(metricMarkup("price", hidden, "usd"), /\$1.00/);
  assert.equal(metricMarkup("<script>", market), "");
});

class Element {
  constructor() {
    this.children = []; this.listeners = {}; this.dataset = {}; this.style = {}; this.textContent = "";
    this.classes = new Set(); this.classList = { add: name => this.classes.add(name), remove: name => this.classes.delete(name) };
    this.scrollTop = 0; this.animations = [];
  }
  appendChild(node) { this.insertBefore(node, null); }
  insertBefore(node, before) {
    node.remove(); node.parent = this;
    this.children.splice(before ? this.children.indexOf(before) : this.children.length, 0, node);
  }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this); this.parent = null; }
  get nextElementSibling() { return this.parent?.children[this.parent.children.indexOf(this) + 1] || null; }
  get offsetHeight() { return parseFloat(this.style.height) || 38; }
  get offsetTop() {
    const siblings = this.parent?.children || [];
    return 3 + siblings.slice(0, siblings.indexOf(this)).filter(row => row.style.position !== "fixed").reduce((height, row) => height + row.offsetHeight + 4, 0);
  }
  getBoundingClientRect() {
    const top = this.style.position === "fixed" ? parseFloat(this.style.top) : this.isRoot ? 100 : 100 + this.offsetTop - (this.parent?.scrollTop || 0);
    return { top, bottom: top + (this.isRoot ? 210 : this.offsetHeight), left: 10, right: 240, width: 230, height: this.isRoot ? 210 : this.offsetHeight };
  }
  animate(frames) { this.animations.push(frames); }
  addEventListener(event, fn) { this.listeners[event] = fn; }
  setAttribute(key, value) { this[key] = value; }
  setPointerCapture(id) { this.capture = id; }
  hasPointerCapture(id) { return this.capture === id; }
  releasePointerCapture() { this.capture = null; this.fire("lostpointercapture"); }
  scrollIntoView() {}
  focus() {}
  fire(event, fields = {}) { this.listeners[event]?.({ preventDefault() {}, stopPropagation() {}, isPrimary: true, button: 0, ...fields }); }
}
const flush = () => new Promise(resolve => setImmediate(resolve));
function columnsHarness(onChange) {
  const elements = Object.fromEntries(["columns-list", "columns-popover", "columns-button", "columns-reset", "columns-error"].map(id => [id, new Element()]));
  const frames = new Map(); let nextFrame = 0;
  const document = {
    getElementById: id => elements[id], createElement: () => new Element(), documentElement: new Element(),
    defaultView: { addEventListener() {}, getSelection: () => null,
      requestAnimationFrame(fn) { frames.set(++nextFrame, fn); return nextFrame; },
      cancelAnimationFrame(id) { frames.delete(id); } }
  };
  elements["columns-list"].isRoot = true;
  const ui = createColumnsUI({ document, onChange });
  const root = elements["columns-list"];
  return { ui, elements, root, document, frames,
    row: id => root.children.find(node => node.dataset.column === id),
    frame(time) { const pending = [...frames.values()]; frames.clear(); pending.forEach(fn => fn(time)); } };
}
function startDrag(row, pointerType = "mouse") {
  const y = row.getBoundingClientRect().top + 19;
  row.children[0].fire("pointerdown", { pointerId: 1, clientX: 25, clientY: y, pointerType });
  return y;
}
test("grip lifts the complete row with a same-sized placeholder, saves only on drop and cancels cleanly", async () => {
  const writes = [];
  const h = columnsHarness(async next => writes.push(next));
  const row = h.row("volume24h"), handle = row.children[0];
  assert.equal(row.children.length, 2, "only grip and visibility label remain");
  assert.equal(handle.draggable, undefined);
  const y = startDrag(row);
  handle.fire("pointermove", { pointerId: 1, clientX: 26, clientY: y - 2 });
  assert.equal(row.style.position, undefined, "small click movement does not lift");
  handle.fire("pointermove", { pointerId: 1, clientX: 25, clientY: 110 });
  assert.equal(row.style.position, "fixed");
  assert.equal(row.style.width, "230px");
  assert.equal(row.children[1].children[1].textContent, "Volume (24h)", "label travels inside the original row");
  assert.ok(row.classes.has("column-dragging"));
  assert.match(row.style.transform, /translate3d/);
  const placeholder = h.root.children.find(child => child.className === "column-placeholder");
  assert.equal(placeholder.style.height, "38px");
  assert.equal(h.root.children[0], placeholder);
  assert.equal(writes.length, 0);
  assert.ok(h.row("marketCap").animations.length, "neighbors animate into their new positions");
  handle.fire("pointerup", { pointerId: 1 }); await flush();
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].order, ["volume24h", ...ids.slice(0, 4)]);
  assert.equal(h.root.children[0], row);
  assert.equal(row.style.position, "");
  assert.equal(h.root.children.length, 5);
  assert.equal(h.document.documentElement.classes.size, 0);
  startDrag(row, "touch");
  handle.fire("pointermove", { pointerId: 1, clientX: 25, clientY: 300 });
  handle.fire("pointercancel"); await flush();
  assert.equal(writes.length, 1, "cancel never writes");
  assert.equal(h.root.children[0], row);
  assert.equal(h.frames.size, 0);
});
test("insertion follows row midpoints in both directions and auto-scrolls at list edges", async () => {
  let saved;
  const h = columnsHarness(async next => { saved = next; });
  const row = h.row("marketCap"), handle = row.children[0];
  startDrag(row);
  handle.fire("pointermove", { pointerId: 1, clientX: 25, clientY: 220 });
  handle.fire("pointerup", { pointerId: 1 }); await flush();
  assert.deepEqual(saved.order, ["price", "change24h", "marketCap", "history7d", "volume24h"]);
  startDrag(row);
  handle.fire("pointermove", { pointerId: 1, clientX: 25, clientY: 380 });
  h.frame(100); h.frame(116);
  assert.ok(h.root.scrollTop > 0);
  handle.fire("pointerup", { pointerId: 1 }); await flush();
  assert.equal(saved.order.at(-1), "marketCap");
  startDrag(row);
  handle.fire("pointermove", { pointerId: 1, clientX: 25, clientY: 100 });
  handle.fire("pointerup", { pointerId: 1 }); await flush();
  assert.equal(saved.order[0], "marketCap");
});
test("checkboxes and names never activate dragging; reset, sync, reopening and save failures preserve configuration", async () => {
  let saved, fail = false;
  const { ui, root, row, elements } = columnsHarness(async next => { if (fail) throw Error("Storage full"); saved = structuredClone(next); });
  assert.equal(root.children.length, 5);
  const volumeToggle = row("volume24h").children[1].children[0];
  volumeToggle.checked = true; volumeToggle.fire("change"); await flush();
  assert.ok(saved.visible.includes("volume24h"));
  assert.deepEqual(saved.order, ids);
  assert.equal(row("volume24h").listeners.pointerdown, undefined);
  assert.equal(volumeToggle.listeners.pointerdown, undefined);
  assert.equal(row("volume24h").children[1].listeners.pointerdown, undefined);
  const handle = row("volume24h").children[0];
  handle.fire("keydown", { key: " " });
  handle.fire("keydown", { key: "ArrowUp" });
  handle.fire("keydown", { key: " " }); await flush();
  assert.equal(saved.order[3], "volume24h", "keyboard drag uses the same grip");
  const reopened = columnsHarness(async () => {});
  reopened.ui.update(saved);
  assert.deepEqual(reopened.root.children.map(row => row.dataset.column), saved.order);
  assert.equal(reopened.row("volume24h").children[1].children[0].checked, true);
  elements["columns-reset"].fire("click"); await flush();
  assert.deepEqual(saved, DEFAULT_COLUMNS);
  ui.update({ version: 1, order: ["price"], visible: ["price"] });
  assert.equal(root.children[0].dataset.column, "price");
  assert.equal(row("volume24h").children[1].children[0].checked, false);
  fail = true;
  row("price").children[1].children[0].checked = false;
  row("price").children[1].children[0].fire("change"); await flush();
  assert.equal(row("price").children[1].children[0].checked, true);
  assert.match(elements["columns-error"].textContent, /Could not save/);
});

test("external Sync updates cancel a drag and a failed drop rolls back its optimistic order", async () => {
  let fail = false;
  const writes = [];
  const h = columnsHarness(async next => {
    if (fail) throw Error("Storage unavailable");
    // The real popup applies preferences synchronously before persisting.
    h.ui.update(next);
    writes.push(next);
  });
  const row = h.row("volume24h"), handle = row.children[0];
  startDrag(row);
  handle.fire("pointermove", { pointerId: 1, clientX: 25, clientY: 110 });
  h.ui.update({ version: 1, order: ["price", ...ids.filter(id => id !== "price")], visible: ["price"] });
  handle.fire("pointerup", { pointerId: 1 }); await flush();
  assert.equal(writes.length, 0);
  assert.equal(h.root.children[0].dataset.column, "price");
  assert.equal(h.root.children.length, 5);
  assert.equal(row.style.position, "");
  fail = true;
  startDrag(row);
  handle.fire("pointermove", { pointerId: 1, clientX: 25, clientY: 110 });
  handle.fire("pointerup", { pointerId: 1 }); await flush();
  assert.equal(h.root.children[0].dataset.column, "price");
  assert.match(h.elements["columns-error"].textContent, /Could not save/);
  fail = false;
  startDrag(row);
  handle.fire("pointermove", { pointerId: 1, clientX: 25, clientY: 110 });
  handle.fire("pointerup", { pointerId: 1 }); await flush();
  assert.equal(writes.length, 1);
  assert.equal(h.root.children[0], row);
});
