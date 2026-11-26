import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createDisplayModes, DISPLAY_MODE_KEY } from "./display-modes.js";

function harness({ legacy = false, local = {}, session = {} } = {}) {
  const trace = [], windows = new Map(), open = new Set();
  let nextId = 40;
  const event = () => ({ addListener() {} });
  const area = values => ({
    get(defaults, callback) { callback({ ...defaults, ...values }); },
    set(next, callback) { Object.assign(values, next); trace.push(["storage", next]); callback?.(); },
    remove(key, callback) { delete values[key]; callback?.(); }
  });
  const chrome = {
    storage: { local: area(local), session: area(session), onChanged: event() },
    runtime: { getURL: path => `chrome-extension://test/${path}`,
      async getContexts(filter) {
        const contexts = filter.contextTypes?.includes("TAB")
          ? [...windows.values()].flatMap(w => w.tabs.map(t => ({ windowId: w.id, documentUrl: t.url })))
          : [...open].map(windowId => ({ windowId, documentId: `panel-${windowId}` }));
        return contexts.filter(c => !filter.documentIds || filter.documentIds.includes(c.documentId));
      } },
    windows: {
      onRemoved: event(), async getLastFocused() { return { id: 1 }; },
      async get(id) { if (!windows.has(id)) throw new Error("Stale window"); return windows.get(id); },
      async getAll() { return [...windows.values()]; },
      async create(options) {
        trace.push(["create", options]);
        const window = { id: ++nextId, type: "popup", tabs: [{ id: nextId, url: `chrome-extension://test/${options.url}` }] };
        windows.set(window.id, window); return window;
      },
      async update(id) { trace.push(["focus", id]); },
      async remove(id) { trace.push(["remove", id]); windows.delete(id); }
    },
    tabs: { async update(id, options) { trace.push(["tab", id, options]); } },
    sidePanel: {
      async open({ windowId }) { trace.push(["open", windowId]); open.add(windowId); },
      async close({ windowId }) { trace.push(["close", windowId]); open.delete(windowId); },
      async setOptions(options) { trace.push(["options", options]); if (!options.enabled) open.clear(); }
    }
  };
  if (legacy) delete chrome.sidePanel.close;
  const service = createDisplayModes(chrome);
  return { chrome, service, trace, windows, open, local, session };
}
test("fresh install shortcut toggles floating, concurrent presses do not duplicate it", async () => {
  const h = harness();
  await h.service.command({ windowId: 1 });
  assert.equal(h.windows.size, 1); assert.equal(h.open.size, 0);
  assert.equal(h.local[DISPLAY_MODE_KEY], undefined);
  await h.service.command({ windowId: 1 }); assert.equal(h.windows.size, 0);
  await Promise.all(Array.from({ length: 20 }, () => h.service.command({ windowId: 1 })));
  assert.equal(h.windows.size, 1);
  assert.equal(h.trace.filter(([type]) => type === "create").length, 2);
});
test("dock opens within the original stack, saves preference, then closes floating", async () => {
  const h = harness(); await h.service.command({ windowId: 1 }); h.trace.length = 0;
  const pending = h.service.switchMode({ mode: "side-panel", windowId: 1, state: { section: "alerts" } }, {});
  assert.deepEqual(h.trace[0], ["open", 1]); // No async storage/discovery before gesture API.
  assert.deepEqual(await pending, { ok: true });
  assert.equal(h.trace.at(-1)[0], "remove");
  assert.ok(h.trace.findIndex(([type]) => type === "storage") < h.trace.findIndex(([type]) => type === "remove"));
  assert.equal(h.local[DISPLAY_MODE_KEY], "side-panel"); assert.equal(h.windows.size, 0);
  const context = await h.service.context({ documentId: "panel-1" }, "side-panel", 1);
  assert.equal(context.windowId, 1); assert.equal(context.state.section, "alerts");
});
test("opening failure retains source and preferred mode", async () => {
  const h = harness(); await h.service.command({ windowId: 1 });
  h.chrome.sidePanel.open = async () => { throw new Error("Panel unavailable. Try again."); };
  assert.match((await h.service.switchMode({ mode: "side-panel", windowId: 1 }, {})).error, /Panel unavailable/);
  assert.equal(h.windows.size, 1); assert.equal(h.local[DISPLAY_MODE_KEY], undefined);
  h.chrome.windows.create = async () => { throw new Error("Window unavailable"); };
  await h.chrome.windows.remove(41); h.open.add(1);
  assert.match((await h.service.switchMode({ mode: "floating" }, { tab: { windowId: 1 } })).error, /Window unavailable/);
  assert.ok(h.open.has(1));
});
test("undock reuses an existing window, preserves functional state and closes all panels", async () => {
  const h = harness(); await h.service.command({ windowId: 1 }); h.open.add(1); h.open.add(2); h.trace.length = 0;
  await h.service.switchMode({ mode: "floating", state: { section: "alerts", radar: true } }, { documentId: "panel-1" });
  assert.equal(h.windows.size, 1); assert.equal(h.open.size, 0);
  assert.equal(h.trace[0][0], "focus"); assert.equal(h.trace.filter(([type]) => type === "create").length, 0);
  assert.ok(h.trace.find(([type, , options]) => type === "tab" && options.url.endsWith("#alerts")));
  assert.equal((await h.service.context({}, "floating")).state.radar, true);
  assert.equal(h.local[DISPLAY_MODE_KEY], "floating");
});
test("legacy close disables then restores global availability only after floating exists", async () => {
  const h = harness({ legacy: true }); h.open.add(1); h.open.add(2);
  await h.service.switchMode({ mode: "floating" }, {});
  assert.equal(h.open.size, 0); assert.equal(h.windows.size, 1);
  const kinds = h.trace.map(([type]) => type);
  assert.ok(kinds.indexOf("create") < kinds.indexOf("options"));
  assert.deepEqual(h.trace.filter(([type]) => type === "options").map(([, v]) => v.enabled), [false, true]);
});
test("worker restart and stale IDs recover preference and actual windows", async () => {
  const h = harness({ local: { [DISPLAY_MODE_KEY]: "side-panel" }, session: { zmetrics_floating_window_id: 999 } });
  await h.service.ready;
  await h.service.command({ windowId: 2 }); assert.ok(h.open.has(2));
  await h.service.context({ documentId: "panel-2" }, "side-panel", 2);
  const restarted = createDisplayModes(h.chrome);
  await restarted.ready;
  await restarted.command({ windowId: 2 }); assert.equal(h.open.size, 0);
  await restarted.command({ windowId: 1 }); assert.ok(h.open.has(1));
  await restarted.switchMode({ mode: "floating" }, {});
  delete h.session.zmetrics_floating_window_id;
  const restartedAgain = createDisplayModes(h.chrome);
  await restartedAgain.command({ windowId: 1 }); assert.equal(h.windows.size, 0);
});
test("stale ID pointing at another popup is never closed", async () => {
  const h = harness({ session: { zmetrics_floating_window_id: 7 } });
  h.windows.set(7, { id: 7, type: "popup", tabs: [{ url: "https://example.com/" }] });
  await h.service.command({ windowId: 1 });
  assert.equal(h.windows.size, 2); assert.ok(h.windows.has(7));
});
test("rapid switches are single-flight and invalid mode/target never close the source", async () => {
  const h = harness(); await h.service.command({ windowId: 1 });
  const original = h.chrome.sidePanel.open; let finish;
  h.chrome.sidePanel.open = options => new Promise(resolve => { finish = () => original(options).then(resolve); });
  const first = h.service.switchMode({ mode: "side-panel", windowId: 1 }, {});
  assert.match((await h.service.switchMode({ mode: "floating" }, {})).error, /already changing/);
  finish(); await first;
  assert.equal(h.open.size, 1); assert.equal(h.windows.size, 0);
  assert.match((await h.service.switchMode({ mode: "side-panel" }, {})).error, /regular Chrome window/);
  assert.match((await h.service.switchMode({ mode: "unknown" }, {})).error, /Unknown/);
});
test("manifest keeps Chrome 120, toolbar popup and shortcut; both modes share the tracker", async () => {
  const manifest = JSON.parse(await readFile(new URL("./manifest.json", import.meta.url)));
  assert.equal(manifest.minimum_chrome_version, "120"); assert.equal(manifest.action.default_popup, "popup.html");
  assert.equal(manifest.commands.open_window_popup.suggested_key.default, "Ctrl+Shift+Z");
  assert.equal(manifest.side_panel.default_path, "window.html");
  const html = await readFile(new URL("./window.html", import.meta.url), "utf8");
  assert.equal((html.match(/id="display-mode-btn"/g) || []).length, 1);
  assert.match(html, /src="popup.js"/); assert.match(html, /src="display-mode-ui.js"/);
  const popup = await readFile(new URL("./popup.html", import.meta.url), "utf8");
  assert.doesNotMatch(popup, /display-mode-btn|display-mode-ui/);
});

test("warm side-panel shortcut opens before any asynchronous lookup and toggles an existing document", async () => {
  const h = harness({ local: { [DISPLAY_MODE_KEY]: "side-panel" } }); await h.service.ready;
  const first = h.service.command({ windowId: 1 });
  assert.deepEqual(h.trace[0], ["open", 1]); await first;
  await h.service.context({ documentId: "panel-1" }, "side-panel", 1);
  await h.service.command({ windowId: 1 }); assert.equal(h.open.size, 0);
});

test("1.5.3 integrates column controls and graphs without side-panel card reflow", async () => {
  const manifest = JSON.parse(await readFile(new URL("./manifest.json", import.meta.url)));
  assert.equal(manifest.version, "1.5.3");
  const panelCSS = await readFile(new URL("./display-mode.css", import.meta.url), "utf8");
  assert.doesNotMatch(panelCSS, /\.zm-row|\.zm-table-header|\.cell-(price|marketcap|history|volume|change)/);
  for (const file of ["popup.html", "window.html"]) {
    const html = await readFile(new URL(file, import.meta.url), "utf8");
    assert.match(html, /id="columns-button"/);
    assert.match(html, /id="prices-scroll"/);
  }
});
test("cold shortcut restores the saved side panel directly in its storage callback", async () => {
  const h = harness({ local: { [DISPLAY_MODE_KEY]: "side-panel" } });
  const get = h.chrome.storage.local.get, open = h.chrome.sidePanel.open;
  let reply, inCallback = false;
  h.chrome.storage.local.get = (defaults, callback) => { reply = () => {
    inCallback = true; get(defaults, callback); inCallback = false;
  }; };
  h.chrome.sidePanel.open = options => {
    assert.equal(inCallback, true, "open must run inside Chrome's interaction-restoring callback");
    return open(options);
  };
  const operation = h.service.command({ windowId: 1 });
  assert.equal(h.open.size, 0);
  reply();
  assert.deepEqual(h.trace[0], ["open", 1]);
  assert.deepEqual(await operation, { ok: true });
  assert.equal(h.windows.size, 0); assert.equal(h.open.size, 1);
  assert.equal(h.local[DISPLAY_MODE_KEY], "side-panel");
});

test("a rejected Chrome gesture falls back without overwriting the saved panel preference", async () => {
  const h = harness({ local: { [DISPLAY_MODE_KEY]: "side-panel" } }); await h.service.ready;
  h.chrome.sidePanel.open = async () => { throw new Error("Gesture unavailable"); };
  assert.equal((await h.service.command({ windowId: 1 })).fallback, true);
  assert.equal(h.windows.size, 1); assert.equal(h.local[DISPLAY_MODE_KEY], "side-panel");
});

test("cold preference read failures preserve the current view and do not guess a display mode", async () => {
  const h = harness();
  h.chrome.storage.local.get = (_defaults, callback) => {
    h.chrome.runtime.lastError = { message: "Disk unavailable" };
    callback({}); delete h.chrome.runtime.lastError;
  };
  assert.match((await h.service.command({ windowId: 1 })).error, /preferences unavailable/);
  assert.equal(h.windows.size, 0); assert.equal(h.open.size, 0);
});
test("failed preference persistence rolls back a new destination and retains the original view", async () => {
  const h = harness(); await h.service.command({ windowId: 1 });
  h.chrome.storage.local.set = (values, callback) => {
    h.chrome.runtime.lastError = { message: "Disk unavailable" }; callback(); delete h.chrome.runtime.lastError;
  };
  assert.match((await h.service.switchMode({ mode: "side-panel", windowId: 1 }, {})).error, /preferences unavailable/);
  assert.equal(h.windows.size, 1); assert.equal(h.open.size, 0);
  await h.chrome.windows.remove(41); h.open.add(1);
  assert.match((await h.service.switchMode({ mode: "floating", windowId: 1 }, {})).error, /preferences unavailable/);
  assert.ok(h.open.has(1)); assert.equal(h.windows.size, 0);
});
test("Chrome's -1 panel window IDs are mapped from registered UI documents across worker restart", async () => {
  const h = harness({ local: { [DISPLAY_MODE_KEY]: "side-panel" } }); await h.service.ready;
  h.open.add(2);
  const getContexts = h.chrome.runtime.getContexts;
  h.chrome.runtime.getContexts = async filter => (await getContexts(filter)).map(c => ({ ...c, windowId: -1 }));
  await h.service.context({}, "side-panel", 2, "panel-2");
  const restarted = createDisplayModes(h.chrome); await restarted.ready;
  await restarted.command({ windowId: 2 }); assert.equal(h.open.size, 0);
});
