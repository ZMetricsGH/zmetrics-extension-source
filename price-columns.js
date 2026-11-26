import { formatMarketCap, formatPrice, formatChange } from "./extension-logic.js";
import { sparklineMarkup } from "./sparkline.js";

export const COLUMN_KEY = "priceColumns";
export const METRICS = Object.freeze([
  { id: "marketCap", label: "Market Cap", header: "Mkt Cap", width: 56 },
  { id: "price", label: "Price", header: "Price", width: 78 },
  { id: "change24h", label: "24h %", header: "24h %", width: 50 },
  { id: "history7d", label: "7d Graph", header: "7d · USD", width: 66 },
  { id: "volume24h", label: "Volume (24h)", header: "Vol · 24h", width: 76 }
]);
const ids = METRICS.map(metric => metric.id);
export const DEFAULT_COLUMNS = Object.freeze({
  version: 1, order: Object.freeze([...ids]), visible: Object.freeze(ids.slice(0, 4))
});

export function normalizeColumns(value) {
  if (!value || value.version !== 1) value = DEFAULT_COLUMNS;
  const clean = array => [...new Set(array.filter(id => ids.includes(id)))];
  const order = Array.isArray(value.order) ? clean(value.order) : [...ids];
  ids.forEach(id => { if (!order.includes(id)) order.push(id); });
  const visible = Array.isArray(value.visible) ? clean(value.visible) : [...DEFAULT_COLUMNS.visible];
  return { version: 1, order, visible };
}

export function visibleMetrics(config) {
  const { order, visible } = normalizeColumns(config);
  return order.filter(id => visible.includes(id)).map(id => METRICS.find(metric => metric.id === id));
}

export function moveColumn(config, id, targetId) {
  const next = normalizeColumns(config);
  const from = next.order.indexOf(id), to = next.order.indexOf(targetId);
  if (from < 0 || to < 0 || from === to) return next;
  next.order.splice(from, 1);
  next.order.splice(to, 0, id);
  return next;
}

export function columnLayout(config) {
  const metrics = visibleMetrics(config);
  const widths = [62, ...metrics.map(metric => metric.width)];
  return {
    metrics,
    grid: widths.map(width => `minmax(${width}px, 1fr)`).join(" "),
    minWidth: widths.reduce((sum, width) => sum + width, 0) + metrics.length * 4 + 12
  };
}

export function formatVolume(value, currency = "usd") {
  return Number.isFinite(value) && value >= 0 ? formatMarketCap(value, currency) : "-";
}

// Called only for selected metrics. A hidden graph never computes SVG geometry.
export function metricMarkup(id, market, currency) {
  const m = market || {};
  if (id === "history7d") return `<div class="cell-history">${sparklineMarkup(m.history7d)}</div>`;
  if (id === "price") return `<div class="cell-price">${formatPrice(m.price, currency)}</div>`;
  if (id === "marketCap") return `<div class="cell-marketcap">${formatMarketCap(m.marketCap, currency)}</div>`;
  if (id === "volume24h") return `<div class="cell-volume">${formatVolume(m.volume24h, currency)}</div>`;
  if (id === "change24h") {
    const direction = m.change24h > 0 ? "up" : m.change24h < 0 ? "down" : "flat";
    return `<div class="cell-change ${direction}">${formatChange(m.change24h)}</div>`;
  }
  return "";
}
