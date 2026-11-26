import test from "node:test";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { extractHistory, buildSparkline, sparklineMarkup } from "./sparkline.js";
import { createMarketDataService } from "./market-data.js";

test("extracts real samples without coercion, mutation, invented endpoints or time compression", () => {
  const input = [3, null, "4", NaN, Infinity, -1, 0, 2];
  assert.deepEqual(extractHistory(input), [3, null, null, null, null, null, 0, 2]);
  assert.equal(input[2], "4");
  for (const value of [null, {}, [], [1], [null, 1], [1, Infinity], Array(2049).fill(1)]) assert.equal(extractHistory(value), null);
});

test("normalization handles positive, negative, flat, tiny, huge and zero prices within viewBox", () => {
  for (const [prices, direction] of [[[1, 3, 2], "up"], [[3, 1, 2], "down"], [[2, 2], "flat"], [[1e-320, 2e-320], "up"], [[0, Number.MAX_VALUE], "up"], [[0, 0], "flat"]]) {
    const chart = buildSparkline(prices);
    assert.equal(chart.direction, direction);
    assert.doesNotMatch(chart.path, /NaN|Infinity/);
    for (const match of chart.path.matchAll(/[ML]([\d.]+),([\d.]+)/g)) {
      assert.ok(+match[1] >= 2 && +match[1] <= 94);
      assert.ok(+match[2] >= 2 && +match[2] <= 26);
    }
  }
  assert.equal(buildSparkline([2, 2]).path, "M2.00,14.00 L94.00,14.00");
  assert.equal(buildSparkline([1, 2, null, 3, 4]).path, "M2.00,26.00 L25.00,18.00  M71.00,10.00 L94.00,2.00");
});

test("SVG only renders fixed accessible markup with numeric data and an honest unavailable state", () => {
  assert.match(sparklineMarkup([2, 1]), /role="img" aria-label="USD price history.*-50.00%/);
  assert.match(sparklineMarkup([1, 1.5, null, 2]), /gaps in provider data/);
  assert.match(sparklineMarkup([1, null, 2]), /history unavailable/);
  assert.match(sparklineMarkup(null), /history unavailable/);
  assert.doesNotMatch(sparklineMarkup(['<script>alert(1)</script>', 2]), /<script>/);
});

test("history shares default/custom requests, covering cache and currency boundaries", async () => {
  let calls = 0;
  const service = createMarketDataService({ fetchImpl: async url => {
    calls++;
    const params = new URL(url).searchParams;
    assert.equal(params.get("sparkline"), "true");
    return { ok: true, json: async () => params.get("ids").split(",").map(id => ({
      id, current_price: params.get("vs_currency") === "eur" ? 9 : 10,
      sparkline_in_7d: { price: [8, 9, 10] }
    })) };
  }});
  const a = service.load("usd", ["bitcoin", "custom-asset"]);
  assert.equal(a, service.load("usd", ["custom-asset", "bitcoin"]));
  const snapshot = await a;
  assert.deepEqual(snapshot.markets["custom-asset"].history7d, [8, 9, 10]);
  assert.equal(await service.load("usd", ["custom-asset"]), snapshot);
  const eur = await service.load("eur", ["custom-asset"]);
  assert.equal(eur.markets["custom-asset"].price, 9);
  assert.deepEqual(eur.markets["custom-asset"].history7d, [8, 9, 10]);
  assert.equal(calls, 2);
});

test("chart computation is memoized and bounded for a 250-asset provider batch", () => {
  const batch = Array.from({ length: 250 }, () => Array.from({ length: 168 }, (_, i) => 100 + Math.sin(i) * 10));
  const start = performance.now();
  for (const history of batch) {
    const chart = buildSparkline(history);
    assert.equal(buildSparkline(history), chart);
    assert.ok(chart.path.length < 3000);
  }
  const elapsed = performance.now() - start;
  assert.ok(elapsed < 2000, `250 charts took ${elapsed}ms`);
});
