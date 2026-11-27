// Playwright CLI run-code fixture, disposable Chrome profile only.
// Open an accepted popup.html or window.html with market data before running.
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
  assert(await page.locator(".column-move").count() === 0, "Ordering buttons remain");
  const row = page.locator('[data-column="volume24h"]');
  const initial = await row.boundingBox();
  const grip = await row.locator(".column-drag").boundingBox();
  const target = await page.locator('[data-column="marketCap"]').boundingBox();
  const prior = await stored();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2 + 12, target.y + 8, { steps: 12 });
  const lifted = await row.boundingBox();
  assert(Math.abs(lifted.width - initial.width) < 1 && Math.abs(lifted.height - initial.height) < 1, "Drag changed row proportions");
  assert(lifted.y < initial.y - 30, "Complete row did not follow the pointer");
  assert(await row.locator("input").isVisible() && await row.getByText("Volume (24h)", { exact: true }).isVisible(), "Dragged row lost its content");
  assert(await page.locator(".column-placeholder").count() === 1, "Missing placeholder");
  assert(JSON.stringify(await stored()) === JSON.stringify(prior), "Drag persisted before drop");
  await page.screenshot({ path: "output/playwright/columns-full-row-drag.png" });
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector("#columns-list").firstElementChild.dataset.column === "volume24h");
  assert((await headers())[1] === "Vol · 24h", "Drag did not reorder horizontal table");
  await page.reload();
  await page.locator(".cell-volume").first().waitFor();
  assert((await headers())[1] === "Vol · 24h", "Reopening lost the dropped order");
  await page.getByAltText("ZMetrics Logo", { exact: true }).click();
  assert(!await page.locator("#columns-popover").evaluate(p => p.matches(":popover-open")), "Outside click did not dismiss");
  await page.evaluate(() => chrome.storage.sync.set({ selectedCurrency: "eur" }));
  await page.waitForFunction(() => document.querySelector(".cell-volume")?.textContent.startsWith("€"));
  const responsive = [];
  const widths = new URL(page.url()).pathname.endsWith("/popup.html") ? [384] : [240, 280, 320, 384, 640];
  for (const width of widths) {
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
  const interactions = await verifyPointerInteractions(page);
  return { minimal, custom, responsive, interactions, assertions: "hide/show/reload/full-row drag/placeholder/drop persistence/outside/Escape/currency/scroll/sticky/reset passed", availableMetricIds: ids };

  async function verifyPointerInteractions(page) {
    const assert = (value, message) => { if (!value) throw Error(message); };
    const url = new URL(page.url()); const base = url.protocol + "//" + url.host + "/";
    await page.setViewportSize({width:384,height:550});
    await page.goto(base + "window.html");
    await page.getByRole("button",{name:"Columns",exact:true}).click();
    await page.getByRole("button",{name:"Reset to default",exact:true}).click();
    await page.waitForFunction(() => !document.querySelector("#columns-reset").disabled);
    const order = () => page.evaluate(() => [...document.querySelectorAll("#columns-list > .column-option")].map(row=>row.dataset.column));
    const original = await order();
    const checkbox = page.getByRole("checkbox",{name:"Volume (24h)",exact:true});
    await checkbox.check();
    assert(await page.locator(".column-placeholder").count() === 0,"Checkbox initiated drag");
    assert(JSON.stringify(await order()) === JSON.stringify(original),"Visibility changed order");
    const label = page.locator('[data-column="price"] .column-label span');
    await label.click();
    assert(await page.locator(".column-placeholder").count() === 0,"Label initiated drag");
    await page.getByRole("checkbox",{name:"Price",exact:true}).check();

    const touch = await page.context().newCDPSession(page);
    await touch.send("Emulation.setTouchEmulationEnabled",{enabled:true});
    const handle = await page.locator('[data-column="volume24h"] .column-drag').boundingBox();
    const target = await page.locator('[data-column="marketCap"]').boundingBox();
    const x = handle.x + handle.width/2, y = handle.y + handle.height/2;
    await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y,id:1}]});
    await touch.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:target.y+8,id:1}]});
    assert(await page.locator(".column-dragging").count() === 1,"Touch failed to lift full row");
    assert(await page.locator(".column-placeholder").count() === 1,"Touch missing placeholder");
    await touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await page.waitForFunction(()=>document.querySelector("#columns-list").firstElementChild.dataset.column==="volume24h");
    await touch.send("Emulation.setTouchEmulationEnabled",{enabled:false});
    const afterTouch = await order();
    assert(afterTouch[0]==="volume24h","Touch failed to save");
    await page.reload();
    await page.getByRole("button",{name:"Columns",exact:true}).click();
    assert((await order())[0]==="volume24h","Reload lost touch order");

    const grip = page.locator('[data-column="volume24h"] .column-drag');
    await grip.focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
    assert((await order())[0]==="volume24h","Escape committed canceled drag");
    assert(await page.locator(".column-placeholder").count()===0,"Cancellation left placeholder");
    assert(await page.locator("#columns-popover").evaluate(el=>el.matches(":popover-open")),"Escape should cancel drag before dismissing the panel");

    await page.locator("#columns-list").evaluate(el=>{el.style.maxHeight="95px";});
    await grip.evaluate(async handle => {
      await Promise.all(handle.parentElement.getAnimations().map(animation => animation.finished.catch(() => {})));
    });
    const firstGrip=await grip.boundingBox();
    const list=await page.locator("#columns-list").boundingBox();
    await page.mouse.move(firstGrip.x+15,firstGrip.y+16);
    await page.mouse.down();
    await page.mouse.move(firstGrip.x+15,list.y+list.height-3,{steps:6});
    await page.waitForFunction(()=>{const list=document.querySelector("#columns-list"); return list.scrollTop >= list.scrollHeight-list.clientHeight-1;});
    await page.mouse.move(firstGrip.x+15,list.y+list.height+25,{steps:4});
    await page.mouse.up();
    await page.waitForFunction(()=>document.querySelector("#columns-list").lastElementChild.dataset.column==="volume24h");
    assert(await page.locator(".column-dragging,.column-placeholder").count()===0,"Drop left drag artifacts");
    await page.locator("#columns-list").evaluate(el=>{el.style.maxHeight="";});
    await page.getByRole("button",{name:"Reset to default",exact:true}).click();
    await page.waitForFunction(()=>!document.querySelector("#columns-reset").disabled);
    assert(JSON.stringify(await order())===JSON.stringify(original),"Reset lost default order");

    const popup=await page.context().newPage();
    await popup.goto(base+"popup.html");
    const floatingOpened = page.context().waitForEvent("page");
    await page.evaluate(url => chrome.windows.create({ url, type: "popup", width: 500, height: 650 }), base + "window.html");
    const floating = await floatingOpened;
    await floating.locator(".cell-price").first().waitFor();
    assert(await floating.evaluate(async () => (await chrome.windows.getCurrent()).type) === "popup",
      "Floating view must be a real popup window");
    await page.getByRole("checkbox",{name:"Volume (24h)",exact:true}).check();
    const lastGrip=await page.locator('[data-column="volume24h"] .column-drag').boundingBox();
    const first=await page.locator('[data-column="marketCap"]').boundingBox();
    await page.mouse.move(lastGrip.x+15,lastGrip.y+16); await page.mouse.down();
    await page.mouse.move(lastGrip.x+15,first.y+4,{steps:10}); await page.mouse.up();
    for (const view of [page,popup,floating]) {
      await view.waitForFunction(()=>document.querySelector("#prices-header").children[1].textContent==="Vol · 24h");
      assert(await view.locator(".zm-row").first().locator(":scope > div").nth(1).getAttribute("class")==="cell-volume","Body disagrees with header");
    }
    await popup.close();
    const reopened=await page.context().newPage();
    await reopened.goto(base+"popup.html");
    await reopened.waitForFunction(()=>document.querySelector("#prices-header").children[1].textContent==="Vol · 24h");
    await reopened.close(); await floating.close(); await touch.detach();
    return {touch:"passed",checkboxAndLabel:"passed",escape:"passed",autoScroll:"passed",crossViewStorageAndTable:"passed",reopening:"passed",reset:"passed"};
  }
}
