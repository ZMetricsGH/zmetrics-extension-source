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
  constructor() { this.children = []; this.listeners = {}; this.dataset = {}; this.style = {}; this.textContent = ""; }
  appendChild(node) { if (node.parent) node.parent.children = node.parent.children.filter(child => child !== node); node.parent = this; this.children.push(node); }
  addEventListener(event, fn) { this.listeners[event] = fn; }
  setAttribute(key, value) { this[key] = value; }
  fire(event, fields = {}) { this.listeners[event]?.({ preventDefault() {}, ...fields }); }
}
const flush = () => new Promise(resolve => setImmediate(resolve));
test("popover toggles, accessible move controls, drag order, reset, sync updates and save failures", async () => {
  const elements = Object.fromEntries(["columns-list", "columns-popover", "columns-button", "columns-reset", "columns-error"].map(id => [id, new Element()]));
  const document = { getElementById: id => elements[id], createElement: () => new Element() };
  let saved, fail = false;
  const ui = createColumnsUI({ document, onChange: async next => { if (fail) throw Error("Storage full"); saved = next; } });
  const root = elements["columns-list"];
  const row = id => root.children.find(node => node.dataset.column === id);
  assert.equal(root.children.length, 5);
  const volumeToggle = row("volume24h").children[1].children[0];
  volumeToggle.checked = true; volumeToggle.fire("change"); await flush();
  assert.ok(saved.visible.includes("volume24h"));
  row("volume24h").children[2].fire("click"); await flush();
  assert.equal(saved.order[3], "volume24h");
  const dt = { setData() {} };
  row("volume24h").children[0].fire("dragstart", { dataTransfer: dt });
  row("marketCap").fire("drop"); await flush();
  assert.equal(saved.order[0], "volume24h");
  assert.equal(row("volume24h").children[2].disabled, true);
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
