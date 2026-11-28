import test from "node:test";
import assert from "node:assert/strict";
import { createPriceAlerts, parseAlertTarget, alertPrice, crossedTarget, ALERTS_KEY, ALERTS_SESSION_KEY, ALERTS_ALARM } from "./price-alerts.js";
import { createMarketDataService, normalizeMarkets } from "./market-data.js";
import { createPriceAlertsUI } from "./price-alerts-ui.js";

test("alerts button closes visible alerts and opens them from a closed panel or another options tab", async () => {
  const elements = new Map();
  function element() {
    const classes = new Set(), listeners = new Map();
    return {
      value: "", textContent: "",
      classList: {
        contains: name => classes.has(name),
        add: name => classes.add(name), remove: name => classes.delete(name),
        toggle(name, force) { if (force) classes.add(name); else classes.delete(name); }
      },
      addEventListener: (event, listener) => listeners.set(event, listener),
      click() { listeners.get("click")?.(); },
      setAttribute() {}, replaceChildren() {}
    };
  }
  const byId = id => {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  };
  const panel = byId("settings-panel"), alerts = byId("alerts-panel");
  panel.classList.add("hidden");
  alerts.classList.add("hidden");
  let requests = 0;
  const ui = createPriceAlertsUI({
    document: { getElementById: byId, createElement: element },
    chrome: {
      runtime: { sendMessage(message, done) {
        requests++;
        done({ data: { assets: [], alerts: [], permission: "granted" } });
      } },
      storage: { onChanged: { addListener() {} } }
    },
    openOptions: () => panel.classList.remove("hidden"),
    closeOptions: () => panel.classList.add("hidden")
  });
  const click = () => byId("alerts-btn").click();
  const visible = () => !panel.classList.contains("hidden") && !alerts.classList.contains("hidden");
  click();
  assert.equal(visible(), true);
  click();
  assert.equal(visible(), false);
  assert.equal(requests, 1, "closing alerts must not refresh them");
  click();
  assert.equal(visible(), true, "reopens when the parent panel was hidden");
  ui.selectTab(false);
  click();
  assert.equal(visible(), true, "switches to alerts instead of closing another options tab");
  panel.classList.add("hidden");
  click();
  assert.equal(visible(), true, "reopens after closing options through another control");
  await new Promise(resolve => setImmediate(resolve));
});

function harness(existing = {}) {
  let clock = 1000000, counter = 0, accepted = true, allowed = "granted", failWrite = false, failRead = false, failNotify = false;
  const values = { local: {}, session: {}, sync: {}, ...existing };
  const runtime = {};
  const area = name => ({
    get(key, done) {
      runtime.lastError = failRead ? { message: "disk unavailable" } : null;
      done(clone(values[name])); runtime.lastError = null;
    },
    set(next, done) {
      const failure = typeof failWrite === "function" ? failWrite(next) : failWrite;
      runtime.lastError = failure ? { message: "disk full" } : null;
      if (!failure) Object.assign(values[name], clone(next));
      done?.(); runtime.lastError = null;
    }
  });
  const alarmValues = new Map(), calls = [], notices = [];
  const storage = { local: area("local"), session: area("session"), sync: area("sync") };
  const alarms = { async get(id) { return alarmValues.get(id); }, async create(id, value) { alarmValues.set(id, value); }, async clear(id) { alarmValues.delete(id); } };
  let loader = async (currency, ids) => snapshot(9, currency, ids);
  const notifications = {
    async getPermissionLevel() { return allowed; },
    async create(id, options) {
      notices.push({ id, options, stored: clone(values.local[ALERTS_KEY]) });
      if (failNotify) throw new Error("OS failure");
    }
  };
  function snapshot(price = 9, currency = "usd", ids = ["bitcoin"], extra = {}) {
    return { ...normalizeMarkets(ids.map(id => ({ id, current_price: price, last_updated: new Date(clock).toISOString() })),
      { currency, ids }, clock, clock, clock), ...extra };
  }
  const make = () => createPriceAlerts({ storage, runtime, alarms, notifications, now: () => clock,
    randomId: () => `alert-${++counter}`, termsAccepted: async () => accepted,
    loadMarkets: async (...args) => { calls.push(args); return loader(...args); } });
  let controller = make();
  const result = {
    values, notices, calls, alarms: alarmValues, snapshot,
    get controller() { return controller; },
    time(value = 1000) { clock += value; return clock; },
    set load(value) { loader = value; },
    set terms(value) { accepted = value; }, set permission(value) { allowed = value; },
    set writeFailure(value) { failWrite = value; }, set readFailure(value) { failRead = value; }, set notificationFailure(value) { failNotify = value; },
    async create(fields = {}) {
      const data = await controller.command({ action: "create", assetId: "bitcoin", target: "10", currency: "usd", direction: "gte", ...fields });
      await controller.idle(); return data.alerts.at(-1).id;
    },
    async list() { return (await controller.command({ action: "list" })).alerts; },
    async quote(price, currency = "usd", ids = ["bitcoin"], extra = {}) { result.time(); await controller.acceptSnapshot(snapshot(price, currency, ids, extra)); },
    async restart(browser = false) { await controller.idle(); if (browser) values.session = {}; controller = make(); await controller.ready(); }
  };
  return result;
}
const clone = value => structuredClone(value);

test("target prices preserve tiny values and reject ambiguity, overflow, underflow and silent rounding", () => {
  for (const [input, expected] of [["75000", "75000"], ["0.000000000000123", "0.000000000000123"], ["1.23e-8", "0.0000000123"], [".50", "0.5"], ["00010.00", "10"], ["5e-324", "5e-324"], ["1e308", "1e+308"]]) {
    assert.equal(parseAlertTarget(input), expected); assert.equal(parseAlertTarget(expected), expected);
  }
  for (const value of ["", "-1", "0", "NaN", "Infinity", "1e999", "1e-999", "1,000", "0.1234567890123456789", "0x20"]) assert.throws(() => parseAlertTarget(value));
  assert.equal(alertPrice("0.0000000123", "eur"), "€0.0000000123 EUR");
  assert.equal(crossedTarget(9, 10, 10, "gte"), true);
  assert.equal(crossedTarget(11, 10, 10, "lte"), true);
  assert.equal(crossedTarget(10, 11, 10, "gte"), false);
});

for (const direction of ["gte", "lte"]) test(`${direction}: fresh baseline, exact equality crossing and durable one-shot delivery`, async () => {
  const h = harness(); await h.create({ direction });
  await h.quote(direction === "gte" ? 12 : 8);
  assert.equal(h.notices.length, 0, "already satisfied first price is a baseline");
  await h.quote(direction === "gte" ? 9 : 11);
  await Promise.all([h.quote(10), h.quote(10)]);
  assert.equal(h.notices.length, 1);
  const stored = h.notices[0].stored.alerts[0];
  assert.equal(stored.status, "triggered"); assert.equal(stored.delivery.status, "attempted");
  await h.quote(direction === "gte" ? 20 : 1);
  await h.restart(); await h.controller.start();
  assert.equal(h.notices.length, 1);
  assert.equal((await h.list())[0].status, "triggered");
  assert.equal(h.alarms.has(ALERTS_ALARM), false);
});

test("reactivation and editing reset baselines; paused and triggered edits do not activate", async () => {
  const h = harness(), id = await h.create();
  await h.quote(9); await h.quote(11);
  await h.controller.command({ action: "activate", id }); await h.controller.idle();
  await h.quote(11); assert.equal(h.notices.length, 1);
  await h.quote(8); await h.quote(10); assert.equal(h.notices.length, 2);
  await h.controller.command({ action: "edit", id, assetId: "bitcoin", target: "20", direction: "gte", currency: "eur" });
  await h.controller.idle(); assert.equal((await h.list())[0].status, "triggered");
  await h.controller.command({ action: "activate", id }); await h.controller.idle();
  await h.quote(19, "eur"); await h.quote(20, "usd"); assert.equal(h.notices.length, 2);
  await h.quote(20, "eur"); assert.equal(h.notices.length, 3);
  await h.controller.command({ action: "pause", id });
  await h.quote(1, "eur"); await h.quote(30, "eur"); assert.equal(h.notices.length, 3);
  await h.controller.command({ action: "delete", id }); assert.equal((await h.list()).length, 0);
});

test("concurrent creation enforces ten active alerts and freed slots are reusable", async () => {
  const h = harness();
  const results = await Promise.allSettled(Array.from({ length: 12 }, () => h.create()));
  assert.equal(results.filter(item => item.status === "fulfilled").length, 10);
  assert.equal((await h.list()).length, 10);
  assert.equal(h.alarms.get(ALERTS_ALARM).periodInMinutes, 5);
  const id = (await h.list())[0].id;
  await h.controller.command({ action: "pause", id }); await h.create();
  await assert.rejects(h.controller.command({ action: "activate", id }), /10 active/);
  assert.equal((await h.list()).filter(item => item.status === "active").length, 10);
});

test("hiding keeps alerts; removal pauses without deleting; unsupported assets cannot activate", async () => {
  const h = harness(), id = await h.create();
  h.values.sync.enabledCoinIds = [];
  await h.quote(9); await h.quote(10); assert.equal(h.notices.length, 1);
  await h.controller.command({ action: "activate", id }); await h.controller.idle();
  h.values.sync.deletedBaseIds = ["bitcoin"];
  await h.controller.check();
  assert.equal((await h.list())[0].status, "paused");
  await assert.rejects(h.controller.command({ action: "activate", id }), /watchlist/);
  h.values.sync.customCoins = [{ id: "bitcoin", symbol: "BTC" }];
  await h.controller.command({ action: "activate", id }); await h.controller.idle();
  assert.equal((await h.list())[0].status, "active");
  await assert.rejects(h.create({ assetId: "not-in-watchlist" }), /watchlist/);
});

test("custom watchlist IDs are not limited to an invented slug format; prototype-like names remain plain data", async () => {
  const h = harness();
  h.values.sync.customCoins = [{ id: "custom.asset", symbol: "TINY" }, { id: "constructor", symbol: "PLAIN" }];
  await h.create({ assetId: "custom.asset", target: "0.0000000001" });
  await h.create({ assetId: "constructor" });
  assert.deepEqual((await h.list()).map(alert => [alert.asset.id, alert.asset.name]), [["custom.asset", "TINY"], ["constructor", "PLAIN"]]);
});

test("currencies are independent and polling consolidates by currency", async () => {
  const h = harness(); await h.create(); await h.create({ assetId: "ethereum" }); await h.create({ currency: "eur" });
  await h.controller.idle(); h.calls.length = 0; h.time();
  await Promise.all([h.controller.check(), h.controller.check(), h.controller.check()]);
  assert.equal(h.calls.length, 2);
  assert.deepEqual(h.calls[0], ["usd", ["bitcoin", "ethereum"]]);
  assert.deepEqual(h.calls[1], ["eur", ["bitcoin"]]);
  h.values.sync.selectedCurrency = "eur";
  await h.quote(10, "usd", ["bitcoin", "ethereum"]);
  assert.equal(h.notices.length, 2);
  assert.deepEqual((await h.list()).map(alert => alert.currency), ["usd", "usd", "eur"]);
});

test("worker restart preserves baseline, browser restart rebaselines without notifying", async () => {
  const h = harness(); await h.create(); await h.quote(9);
  await h.restart(); await h.quote(10); assert.equal(h.notices.length, 1);
  const id = (await h.list())[0].id;
  await h.controller.command({ action: "activate", id }); await h.controller.idle(); await h.quote(9);
  await h.restart(true); await h.quote(11); assert.equal(h.notices.length, 1);
  await h.quote(9); await h.quote(11); assert.equal(h.notices.length, 2);
  assert.equal(h.values.session[ALERTS_SESSION_KEY], true);
});

test("older requests, duplicate provider quotes and responses started before editing cannot trigger", async () => {
  const h = harness(), id = await h.create(); await h.quote(9);
  const old = h.snapshot(11); h.time(); await h.controller.acceptSnapshot(h.snapshot(8));
  await h.controller.acceptSnapshot(old); assert.equal(h.notices.length, 0);
  const duplicate = h.snapshot(11); duplicate.requestOrder += 1; duplicate.startedAt += 1;
  h.time(); duplicate.fetchedAt += 1; await h.controller.acceptSnapshot(duplicate);
  assert.equal(h.notices.length, 0, "same provider timestamp never triggers");
  const beforeEdit = h.snapshot(11); h.time();
  await h.controller.command({ action: "edit", id, assetId: "bitcoin", target: "10", currency: "usd", direction: "gte" }); await h.controller.idle();
  beforeEdit.requestOrder += 100; beforeEdit.fetchedAt = h.time();
  await h.controller.acceptSnapshot(beforeEdit); assert.equal((await h.list())[0].baseline, null);
  await h.quote(11); assert.equal(h.notices.length, 0);
});

for (const mode of ["missing", "null", "negative", "stale", "future", "no-provider", "future-fetch"]) test(`invalid ${mode} data resets baseline without treating it as a crossing`, async () => {
  const h = harness(); await h.create(); await h.quote(9); h.time();
  const bad = h.snapshot(11);
  if (mode === "missing") bad.markets = {};
  if (mode === "null") bad.markets.bitcoin.price = null;
  if (mode === "negative") bad.markets.bitcoin.price = -1;
  if (mode === "stale") bad.markets.bitcoin.providerUpdatedAt -= 300001;
  if (mode === "future") bad.markets.bitcoin.providerUpdatedAt += 10000;
  if (mode === "no-provider") bad.markets.bitcoin.providerUpdatedAt = null;
  if (mode === "future-fetch") bad.fetchedAt += 10000;
  await h.controller.acceptSnapshot(bad); assert.equal(h.notices.length, 0);
  assert.equal((await h.list())[0].baseline, null);
  await h.quote(11); assert.equal(h.notices.length, 0);
  await h.quote(9); await h.quote(10); assert.equal(h.notices.length, 1);
});

test("offline checks, long gaps and terms revocation require a new baseline", async () => {
  const h = harness(); await h.create(); await h.quote(9);
  h.load = async () => { throw new Error("offline"); }; h.time(); await h.controller.check();
  await h.quote(11); assert.equal(h.notices.length, 0);
  await h.quote(9); h.time(13 * 60000); await h.quote(11); assert.equal(h.notices.length, 0);
  await h.quote(9); h.terms = false; await h.controller.check();
  assert.equal(h.alarms.has(ALERTS_ALARM), false);
  await h.quote(11); assert.equal(h.notices.length, 0);
  h.terms = true; await h.quote(11); assert.equal(h.notices.length, 0);
});

test("no alert means no polling; rate limit stops second currency and leaves a visible issue", async () => {
  const h = harness(); await h.controller.start(); assert.equal(h.calls.length, 0); assert.equal(h.alarms.size, 0);
  await h.create(); await h.create({ currency: "eur" }); h.calls.length = 0;
  h.load = async () => { throw Object.assign(new Error("429"), { status: 429 }); }; h.time();
  await h.controller.check(); assert.equal(h.calls.length, 1);
  assert.match((await h.controller.command({ action: "list" })).issue, /rate limit/);
});

test("failed reads are retryable and corrupt definitions are never silently overwritten", async () => {
  const h = harness(); h.readFailure = true; await assert.rejects(h.controller.ready(), /storage/);
  h.readFailure = false; await h.controller.ready(); await h.create();
  const broken = harness({ local: { [ALERTS_KEY]: { version: 99, alerts: [] } } });
  await assert.rejects(broken.controller.ready(), /not been overwritten/);
  assert.equal(broken.values.local[ALERTS_KEY].version, 99);
});

test("storage write failure cannot send a notification or lose stored alert definitions", async () => {
  const h = harness(); await h.create(); await h.quote(9);
  const before = clone(h.values.local[ALERTS_KEY]); h.writeFailure = true;
  await assert.rejects(h.quote(11), /storage/);
  assert.equal(h.notices.length, 0); assert.deepEqual(h.values.local[ALERTS_KEY], before);
  h.writeFailure = false; await h.quote(11); assert.equal(h.notices.length, 1);
});

test("crash between trigger persistence and delivery marker leaves one recoverable pending notification", async () => {
  const h = harness(); await h.create(); await h.quote(9);
  h.writeFailure = next => next[ALERTS_KEY]?.alerts[0]?.delivery?.status === "attempted";
  await assert.rejects(h.quote(11), /storage/);
  assert.equal(h.values.local[ALERTS_KEY].alerts[0].status, "triggered");
  assert.equal(h.values.local[ALERTS_KEY].alerts[0].delivery.status, "pending");
  assert.equal(h.notices.length, 0);
  h.writeFailure = false; await h.restart(); await h.controller.start();
  assert.equal(h.notices.length, 1);
  await h.restart(); await h.controller.start(); assert.equal(h.notices.length, 1);
});

test("failure saving notification result never replays an already attempted native delivery", async () => {
  const h = harness(); await h.create(); await h.quote(9);
  h.writeFailure = next => next[ALERTS_KEY]?.alerts[0]?.delivery?.status === "shown";
  await assert.rejects(h.quote(11), /storage/);
  assert.equal(h.notices.length, 1); assert.equal(h.values.local[ALERTS_KEY].alerts[0].delivery.status, "attempted");
  h.writeFailure = false; await h.restart(true); await h.controller.start();
  assert.equal(h.notices.length, 1);
});

test("late request failure cannot erase a more recent successful baseline", async () => {
  const h = harness(); await h.create(); await h.quote(9);
  let reject;
  h.load = () => new Promise((_yes, no) => { reject = no; });
  h.time(); const checking = h.controller.check();
  await new Promise(resolve => setImmediate(resolve));
  await h.quote(8);
  reject(new Error("old failed query")); await checking;
  assert.equal((await h.list())[0].baseline.price, 8);
  await h.quote(10); assert.equal(h.notices.length, 1);
});

test("expired pending notifications are not delivered after prolonged interruption", async () => {
  const h = harness(); await h.create(); await h.quote(9); await h.quote(10);
  h.values.local[ALERTS_KEY].alerts[0].delivery.status = "pending"; h.time(300001);
  await h.restart(true); await h.controller.start();
  assert.equal(h.notices.length, 1); assert.equal((await h.list())[0].delivery.status, "blocked");
});

for (const mode of ["denied", "failed"]) test(`native notifications ${mode} leave a triggered one-shot alert without retries`, async () => {
  const h = harness(); if (mode === "denied") h.permission = "denied"; else h.notificationFailure = true;
  await h.create(); await h.quote(9); await h.quote(10);
  const alert = (await h.list())[0]; assert.equal(alert.status, "triggered");
  assert.equal(alert.delivery.status, mode === "denied" ? "blocked" : "failed");
  const count = h.notices.length; await h.restart(true); await h.controller.start(); await h.quote(11);
  assert.equal(h.notices.length, count);
});

test("crash markers: pending resumes once; attempted delivery is never replayed", async () => {
  const h = harness(); await h.create(); await h.quote(9); await h.quote(10);
  const alert = h.values.local[ALERTS_KEY].alerts[0];
  alert.delivery.status = "pending"; await h.restart(); await h.controller.start();
  assert.equal(h.notices.length, 2); assert.equal(await h.controller.notificationIsKnown(alert.delivery.id), true);
  h.values.local[ALERTS_KEY].alerts[0].delivery.status = "attempted";
  await h.restart(); await h.controller.start(); assert.equal(h.notices.length, 2);
  assert.equal(await h.controller.notificationIsKnown("unrelated"), false);
});

test("HTTP 429 honors Retry-After across currencies and force; persisted cooldown can restore a worker", async () => {
  let time = 1000, calls = 0, saved;
  const fetchImpl = async () => { calls++; return { ok: false, status: 429, headers: { get: () => "120" } }; };
  const service = createMarketDataService({ now: () => time, fetchImpl });
  await assert.rejects(service.load("usd", ["bitcoin"]), error => { saved = error.retryAt; return error.status === 429 && saved === 121000; });
  await assert.rejects(service.load("eur", ["ethereum"], true)); assert.equal(calls, 1);
  const restored = createMarketDataService({ now: () => time, fetchImpl }); restored.setRetryUntil(saved);
  await assert.rejects(restored.load("usd", ["bitcoin"], true)); assert.equal(calls, 1);
  time = saved + 1; await assert.rejects(restored.load("usd", ["bitcoin"])); assert.equal(calls, 2);
});
