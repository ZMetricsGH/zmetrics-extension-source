import test from "node:test";
import assert from "node:assert/strict";

function makeStorage() {
  const values = { local: { zmetrics_terms_accepted_version: "1.5" }, session: {}, sync: {} };
  const area = (name) => ({
    get(defaults, callback) {
      callback({ ...defaults, ...values[name] });
    },
    set(next, callback) {
      Object.assign(values[name], next);
      callback?.();
    },
    remove(key, callback) {
      delete values[name][key];
      callback?.();
    }
  });
  return { values, session: area("session"), local: area("local"), sync: area("sync"), onChanged: eventSlot() };
}

function eventSlot() {
  const handlers = [];
  return {
    addListener(next) { handlers.push(next); },
    clear() { handlers.length = 0; },
    async dispatch(...args) {
      let result;
      for (const handler of handlers) { const value = await handler(...args); if (value !== undefined) result = value; }
      return result;
    }
  };
}

test("background worker", async (t) => {
  const previousChrome = globalThis.chrome;
  const previousFetch = globalThis.fetch;
  t.after(() => { globalThis.chrome = previousChrome; globalThis.fetch = previousFetch; });
  const storage = makeStorage();
  const events = {
    command: eventSlot(),
    removed: eventSlot(),
    message: eventSlot(), notification: eventSlot()
  };
  const createdWindows = [];
  const removedWindows = [];
  let nextWindowId = 42;
  const broadcasts = [];
  const requests = [];
  const notices = [];
  let finish, fetchMode;
  globalThis.fetch = url => {
    requests.push(url);
    if (fetchMode) return fetchMode(url);
    return new Promise(resolve => { finish = resolve; });
  };

  globalThis.chrome = {
    runtime: {
      id: "test-extension", onMessage: events.message,
      getManifest: () => ({ action: { default_title: "ZMetrics" } }),
      getURL: path => `chrome-extension://test-extension/${path}`,
      async getContexts() { return createdWindows.filter(w => !removedWindows.includes(w.id)).map(w => ({ windowId: w.id, documentUrl: `chrome-extension://test-extension/${w.url}` })); },
      onStartup: eventSlot(), onInstalled: eventSlot(),
      sendMessage(message, callback) { broadcasts.push(message); callback?.(); }
    },
    commands: { onCommand: events.command },
    windows: {
      async getLastFocused() { return { id: 1 }; },
      onRemoved: events.removed,
      async getAll() { return createdWindows.filter(w => !removedWindows.includes(w.id)).map(w => ({ ...w, tabs: [{ url: `chrome-extension://test-extension/${w.url}` }] })); },
      async update(id) { return { id }; },
      async get(windowId) {
        if (removedWindows.includes(windowId)) throw new Error("window_closed");
        return { id: windowId, type: "popup", tabs: [{ url: "chrome-extension://test-extension/window.html" }] };
      },
      async create(options) {
        const created = { id: nextWindowId++, ...options };
        createdWindows.push(created);
        return created;
      },
      async remove(windowId) {
        removedWindows.push(windowId);
      }
    },
    storage,
    notifications: { onClicked: events.notification, async getPermissionLevel() { return "granted"; },
      async create(id, options) { notices.push({ id, options }); }, async clear() {} },
    action: { async setBadgeText() {}, async setTitle() {}, async setBadgeBackgroundColor() {}, async setBadgeTextColor() {} },
    alarms: { onAlarm: eventSlot(), async clear() {}, async get() {}, async create() {} }
  };

  await import("./background.js");

  await t.test("shortcut toggles one floating window without reading tab URLs", async () => {
    await events.command.dispatch("open_window_popup");
    assert.equal(createdWindows.length, 1);
    assert.equal(createdWindows[0].url, "window.html");
    assert.equal(storage.values.session.zmetrics_floating_window_id, 42);

    await events.command.dispatch("open_window_popup");
    assert.deepEqual(removedWindows, [42]);
    assert.equal(storage.values.session.zmetrics_floating_window_id, undefined);

    await Promise.all([
      events.command.dispatch("open_window_popup"),
      events.command.dispatch("open_window_popup")
    ]);
    assert.equal(createdWindows.length, 2);
    assert.deepEqual(removedWindows, [42]);
    await events.command.dispatch("open_window_popup");
  });

  await t.test("worker validates requests, shares market fetches and broadcasts successful snapshots", async () => {
    const send = (message, sender = { id: "test-extension" }) => new Promise(resolve => {
      events.message.dispatch(message, sender, resolve).then(result => { if (result !== true) resolve(undefined); });
    });
    const message = { type: "zmetrics:get-markets", currency: "usd", ids: ["bitcoin"] };
    delete storage.values.local.zmetrics_terms_accepted_version;
    assert.deepEqual(await send(message), { error: "Market data unavailable" });
    assert.equal(requests.length, 0);
    storage.values.local.zmetrics_terms_accepted_version = "1.5";
    assert.equal(await send(message, { id: "other-extension" }), undefined);
    assert.equal(await send({ type: "unknown" }), undefined);
    assert.deepEqual(await send({ ...message, currency: "invalid" }), { error: "Market data unavailable" });
    assert.equal(requests.length, 0);
    const first = send(message);
    const second = send(message);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests.length, 1);
    finish({ ok: true, json: async () => [{ id: "bitcoin", current_price: 123 }] });
    const [a, b] = await Promise.all([first, second]);
    assert.deepEqual(a, b);
    assert.equal(a.snapshot.markets.bitcoin.price, 123);
    assert.equal(broadcasts.length, 1);
    assert.equal(broadcasts[0].type, "zmetrics:markets-updated");
    assert.deepEqual(await send(message), a);
    assert.equal(requests.length, 1);
  });

  const send = (message, sender = { id: "test-extension" }) => new Promise(resolve => {
    events.message.dispatch(message, sender, resolve).then(result => { if (result !== true) resolve(undefined); });
  });
  await t.test("actual worker RPC shares favorite/alert/view assets, triggers and opens alert UI on notification click", async () => {
    let price = 9;
    fetchMode = async url => {
      return { ok: true, json: async () => new URL(url).searchParams.get("ids").split(",").map(id => ({
        id, current_price: price, last_updated: new Date().toISOString()
      })) };
    };
    storage.values.sync.favoriteCoinId = "solana";
    const create = { type: "zmetrics:price-alerts", action: "create", assetId: "ethereum", target: "10", currency: "usd", direction: "gte" };
    assert.equal(await send(create, { id: "other-extension" }), undefined);
    const created = await send(create);
    assert.equal(created.data.alerts[0].status, "active");
    await new Promise(resolve => setTimeout(resolve, 5));
    await send({ type: "zmetrics:get-markets", currency: "usd", ids: ["bitcoin"], force: true });
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(new URL(requests.at(-1)).searchParams.get("ids").split(","), ["bitcoin", "ethereum", "solana"]);
    assert.equal(storage.values.local.zmetrics_price_alerts_v1.alerts[0].baseline.price, 9);
    const beforeColumns = requests.length;
    const beforeState = structuredClone(storage.values.local.zmetrics_price_alerts_v1);
    await storage.onChanged.dispatch({ priceColumns: { newValue: { version: 1, visible: ["price"] } } }, "sync");
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests.length, beforeColumns, "column changes never wake market polling");
    assert.deepEqual(storage.values.local.zmetrics_price_alerts_v1, beforeState);
    price = 10; await new Promise(resolve => setTimeout(resolve, 5));
    await send({ type: "zmetrics:get-markets", currency: "usd", ids: ["bitcoin"], force: true });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(notices.length, 1);
    assert.equal(storage.values.local.zmetrics_price_alerts_v1.alerts[0].delivery.status, "shown");
    assert.equal(storage.values.sync.zmetrics_price_alerts_v1, undefined);
    await events.notification.dispatch(notices[0].id);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(createdWindows.at(-1).url, "window.html#alerts");
    const before = createdWindows.length;
    await events.notification.dispatch("unrelated-id"); await new Promise(resolve => setImmediate(resolve));
    assert.equal(createdWindows.length, before);
  });

  await t.test("worker persists HTTP429 cooldown and reloads it before any new market request", async () => {
    storage.values.sync.favoriteCoinId = null;
    fetchMode = async () => ({ ok: false, status: 429, headers: { get: () => "120" } });
    const query = { type: "zmetrics:get-markets", currency: "usd", ids: ["bitcoin"], force: true };
    await send(query);
    assert.ok(storage.values.local.zmetrics_market_retry_until_v1 > Date.now());
    const count = requests.length;
    Object.values(events).forEach(event => event.clear());
    await import("./background.js?worker-restart");
    await send({ ...query, currency: "eur" });
    assert.equal(requests.length, count);
    assert.equal(notices.length, 1, "triggered alert never replayed after restart");
  });

  await t.test("unreadable alert schema fails closed without disabling existing market prices or broadening request validation", async () => {
    storage.values.local.zmetrics_price_alerts_v1 = { version: 99, alerts: [] };
    delete storage.values.local.zmetrics_market_retry_until_v1;
    fetchMode = async () => ({ ok: true, json: async () => [{ id: "bitcoin", current_price: 9, last_updated: new Date().toISOString() }] });
    Object.values(events).forEach(event => event.clear());
    await import("./background.js?corrupt-alerts");
    const count = requests.length;
    const query = { type: "zmetrics:get-markets", currency: "usd", ids: ["bitcoin"], force: true };
    assert.equal((await send(query)).snapshot.markets.bitcoin.price, 9);
    assert.equal(requests.length, count + 1);
    assert.match((await send({ type: "zmetrics:price-alerts", action: "list" })).error, /not been overwritten/);
    for (const ids of ["bitcoin", [], null]) {
      assert.deepEqual(await send({ ...query, ids }), { error: "Market data unavailable" });
    }
    assert.equal(requests.length, count + 1);
    assert.equal(storage.values.local.zmetrics_price_alerts_v1.version, 99);
  });
});
