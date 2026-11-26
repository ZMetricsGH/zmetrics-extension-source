// Playwright CLI run-code fixture, disposable headed Chrome profile only.
// Open an accepted window.html with real market data before running this file.
async function columnsBrowserQA(page) {
  const assert = (value, message) => { if (!value) throw Error(message); };
  const stored = () => page.evaluate(() => chrome.storage.sync.get("priceColumns"));
  const ids = ["marketCap", "price", "change24h", "history7d", "volume24h"];
  const headers = () => page.locator("#prices-header > div").allTextContents();
  await page.evaluate(() => chrome.storage.sync.set({ priceColumns: {
    version: 1, order: ["marketCap", "price", "change24h", "history7d", "volume24h"],
    visible: ["marketCap", "price", "change24h", "history7d"]
  } }));
  await page.waitForFunction(() => !document.querySelector(".cell-volume"));
  await page.evaluate(() => { const panel = document.querySelector("#columns-popover"); if (panel.matches(":popover-open")) panel.hidePopover(); });
  await page.locator(".price-sparkline").first().waitFor();
  await page.getByRole("button", { name: "Columns", exact: true }).click();
  await page.getByRole("checkbox", { name: "Market Cap", exact: true }).uncheck();
  await page.getByRole("checkbox", { name: "24h %", exact: true }).uncheck();
  await page.getByRole("checkbox", { name: "7d Graph", exact: true }).uncheck();
  await page.waitForFunction(() => JSON.stringify(document.querySelector("#prices-header").innerText.split("\n")) === JSON.stringify(["Asset", "Price"]));
  assert(await page.locator(".price-sparkline").count() === 0, "Hidden charts rendered");
  await page.keyboard.press("Escape");
  assert(!await page.locator("#columns-popover").evaluate(p => p.matches(":popover-open")), "Escape did not dismiss");
  await page.screenshot({ path: "output/playwright/floating-minimal.png" });
  const minimal = await stored();
  await page.reload(); await page.locator(".cell-price").first().waitFor();
  assert(JSON.stringify(await headers()) === JSON.stringify(["Asset", "Price"]), "Reload lost preferences");
  await page.getByRole("button", { name: "Columns", exact: true }).click();
  for (const name of ["Market Cap", "24h %", "7d Graph", "Volume (24h)"]) await page.getByRole("checkbox", { name, exact: true }).check();
  await page.getByRole("button", { name: "Move Volume (24h) left", exact: true }).focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("#columns-list").children[3].dataset.column === "volume24h");
  await page.locator('[data-column="volume24h"] .column-drag').dragTo(page.locator('[data-column="marketCap"]'));
  await page.waitForFunction(() => document.querySelector("#columns-list").firstElementChild.dataset.column === "volume24h");
  assert((await headers())[1] === "Vol · 24h", "Drag did not reorder horizontal table");
  await page.getByAltText("ZMetrics Logo", { exact: true }).click();
  assert(!await page.locator("#columns-popover").evaluate(p => p.matches(":popover-open")), "Outside click did not dismiss");
  await page.evaluate(() => chrome.storage.sync.set({ selectedCurrency: "eur" }));
  await page.waitForFunction(() => document.querySelector(".cell-volume")?.textContent.startsWith("€"));
  const responsive = [];
  for (const width of [240, 280, 320, 384, 640]) {
    await page.setViewportSize({ width, height: 550 });
    const result = await page.evaluate(() => {
      const scroll = document.querySelector("#prices-scroll");
      scroll.scrollLeft = scroll.scrollWidth;
      return {
        viewport: innerWidth, documentWidth: document.documentElement.scrollWidth,
        width: scroll.clientWidth, scrollWidth: scroll.scrollWidth,
        assetLeft: document.querySelector(".zm-row .cell-asset").getBoundingClientRect().left,
        regionLeft: scroll.getBoundingClientRect().left,
        cells: [...document.querySelector(".zm-row").children].map(cell => ({ visible: getComputedStyle(cell).display !== "none", width: cell.clientWidth, scroll: cell.scrollWidth }))
      };
    });
    assert(result.documentWidth <= width, `Document overflow at ${width}`);
    assert(result.cells.length === 6 && result.cells.every(cell => cell.visible && cell.scroll <= cell.width), `Crushed or hidden columns at ${width}`);
    assert(Math.abs(result.assetLeft - result.regionLeft) < 2, `Asset did not stay sticky at ${width}`);
    responsive.push(result);
    if (width === 320) await page.screenshot({ path: "output/playwright/floating-narrow-scrolled.png" });
  }
  await page.evaluate(() => { document.querySelector("#prices-scroll").scrollLeft = 0; });
  await page.screenshot({ path: "output/playwright/floating-custom.png" });
  const custom = await stored();
  await page.getByRole("button", { name: "Columns", exact: true }).click();
  await page.getByRole("button", { name: "Reset to default", exact: true }).click();
  await page.waitForFunction(() => !document.querySelector(".cell-volume"));
  assert((await headers()).join(",") === "Asset,Mkt Cap,Price,24h %,7d · USD", "Reset did not restore defaults");
  await page.keyboard.press("Escape");
  return { minimal, custom, responsive, assertions: "hide/show/reload/keyboard/drag/outside/Escape/currency/scroll/sticky/reset passed", availableMetricIds: ids };
}
