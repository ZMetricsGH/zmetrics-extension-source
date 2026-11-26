// Playwright CLI run-code fixture. Run against window.html in a disposable
// Chrome profile with the unpacked extension loaded and terms accepted.
async function sparklineBrowserQA(page) {
  const assert = (condition, message) => { if (!condition) throw Error(message); };
  assert(page.url().startsWith("chrome-extension://"), "Open the actual extension first");
  await page.locator(".price-sparkline").first().waitFor();
  const results = [];
  for (const width of [384, 360, 320, 280, 240]) {
    await page.setViewportSize({ width, height: 540 });
    const result = await page.evaluate(() => ({
      width: innerWidth, scrollWidth: document.documentElement.scrollWidth,
      tableWidth: document.querySelector(".zm-table").clientWidth,
      rows: [...document.querySelectorAll(".zm-row")].map(row => ({
        width: row.clientWidth, scroll: row.scrollWidth, height: row.clientHeight
      })),
      marketCap: getComputedStyle(document.querySelector(".cell-marketcap")).display,
      history: getComputedStyle(document.querySelector(".cell-history")).display
    }));
    assert(result.scrollWidth <= width, `Viewport overflow: ${width}`);
    assert(result.rows.every(row => row.scroll <= row.width), `Row overflow: ${width}`);
    assert(result.marketCap !== "none", "Selected market cap must remain visible in scrolling table");
    assert(result.history !== "none", "Selected graph must remain visible in scrolling table");
    results.push(result);
  }
  await page.setViewportSize({ width: 384, height: 540 });
  const measurements = await page.evaluate(async () => {
    const { buildSparkline } = await import("./sparkline.js");
    const histories = Array.from({ length: 250 }, () => Array.from({ length: 168 }, (_, i) => 100 + Math.sin(i)));
    let start = performance.now();
    histories.forEach(buildSparkline);
    const firstPassMs = performance.now() - start;
    start = performance.now();
    histories.forEach(buildSparkline);
    return { firstPassMs, cachedPassMs: performance.now() - start };
  });
  assert(measurements.firstPassMs < 2000, "250-chart performance regression");
  return { responsive: results, performance: measurements };
}
