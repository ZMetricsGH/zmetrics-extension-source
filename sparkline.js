// CoinGecko supplies chronological samples, not timestamps. Keep missing slots
// as gaps rather than compressing time or inventing replacement prices.
export function extractHistory(value) {
  if (!Array.isArray(value) || value.length < 2 || value.length > 2048) return null;
  const prices = Array.from(value, price => Number.isFinite(price) && price >= 0 ? price : null);
  if (prices[0] === null || prices.at(-1) === null) return null;
  return prices;
}

const charts = new WeakMap();
export function buildSparkline(history) {
  if (!Array.isArray(history)) return null;
  if (charts.has(history)) return charts.get(history);
  const prices = extractHistory(history);
  if (!prices) return null;
  const valid = prices.filter(price => price !== null);
  const min = Math.min(...valid), max = Math.max(...valid);
  // Nonnegative prices make this range finite even near Number.MAX_VALUE.
  const range = max - min;
  let connected = false;
  const commands = prices.map((price, index) => {
    if (price === null) { connected = false; return ""; }
    const x = 2 + index / (prices.length - 1) * 92;
    const y = max === min ? 14 : 26 - ((price - min) / range) * 24;
    const command = `${connected ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`;
    connected = true;
    return command;
  });
  // Move-only subpaths would be invisible; report unavailable instead.
  if (!commands.some(command => command.startsWith("L"))) {
    charts.set(history, null);
    return null;
  }
  const first = prices[0], last = prices.at(-1);
  const direction = last > first ? "up" : last < first ? "down" : "flat";
  const percent = first > 0 ? (last / first - 1) * 100 : null;
  const change = Number.isFinite(percent)
    ? `${percent > 0 ? "+" : ""}${percent.toFixed(2)}%` : direction;
  const result = {
    path: commands.join(" "), direction,
    label: `USD price history over the last 7 days: ${change}${prices.includes(null) ? "; gaps in provider data" : ""}. Available provider samples.`
  };
  charts.set(history, result);
  return result;
}

// Only fixed markup and validated numeric path commands enter HTML. The caller
// supplies no labels, symbols, URLs or arbitrary provider strings here.
export function sparklineMarkup(history) {
  const chart = buildSparkline(history);
  if (!chart) return '<span class="sparkline-missing" role="img" aria-label="7-day price history unavailable">—</span>';
  return `<svg class="price-sparkline ${chart.direction}" viewBox="0 0 96 28" role="img" aria-label="${chart.label}"><title>${chart.label}</title><path d="${chart.path}" /></svg>`;
}
