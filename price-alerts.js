import { BASE_COINS } from "./extension-logic.js";
import { fullPrice } from "./favorite-badge.js";

export const ALERTS_KEY = "zmetrics_price_alerts_v1";
export const ALERTS_SESSION_KEY = "zmetrics_alerts_browser_session_v1";
export const ALERTS_REQUEST = "zmetrics:price-alerts";
export const ALERTS_ALARM = "zmetrics:alerts-check";
export const ALERT_MAX_AGE = 5 * 60 * 1000;
const MAX_GAP = 12 * 60 * 1000;
const MAX_ACTIVE = 10;
const clone = value => structuredClone(value);
const validAssetId = id => typeof id === "string" && !!id.trim() && id.length <= 128 && !/[,\r\n\t]/.test(id);

export function alertAssets(preferences = {}) {
  const names = { bitcoin: "Bitcoin", ethereum: "Ethereum", ripple: "XRP", solana: "Solana" };
  const custom = Array.isArray(preferences.customCoins) ? preferences.customCoins : [];
  const removed = Array.isArray(preferences.deletedBaseIds) ? preferences.deletedBaseIds : [];
  return [...new Map([...BASE_COINS.filter(coin => !removed.includes(coin.id)), ...custom]
    .filter(coin => validAssetId(coin?.id) &&
      typeof coin.symbol === "string" && coin.symbol.trim())
    .map(coin => [coin.id, { id: coin.id, symbol: coin.symbol.replace(/[\r\n\t]/g, " ").slice(0, 24),
      name: typeof coin.name === "string" ? coin.name.slice(0, 80) : Object.hasOwn(names, coin.id) ? names[coin.id] : coin.symbol.toUpperCase() }])).values()];
}

// Reject silent rounding of user-entered targets; scientific notation is allowed.
export function parseAlertTarget(input) {
  const text = String(input ?? "").trim();
  const number = Number(text);
  if (text.length > 128 || !/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) ||
      !Number.isFinite(number) || number <= 0) throw new Error("Enter a positive price, using a decimal point.");
  const [coefficient, exponent = "0"] = text.toLowerCase().split("e");
  const [whole, fraction = ""] = coefficient.split(".");
  const digits = whole + fraction, point = whole.length + Number(exponent);
  let expanded = point <= 0 ? "0." + "0".repeat(-point) + digits
    : point >= digits.length ? digits + "0".repeat(point - digits.length)
    : digits.slice(0, point) + "." + digits.slice(point);
  const canonical = value => value.replace(/^0+(?=\d)/, "").replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  expanded = canonical(expanded);
  if (expanded !== canonical(fullPrice(number))) throw new Error("That price has more precision than supported. Use fewer significant digits.");
  return expanded.length > 128 ? String(number) : expanded;
}

export function alertPrice(value, currency) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return "Unavailable";
  const text = fullPrice(number);
  return `${currency === "eur" ? "€" : "$"}${text.length > 40 ? String(number) : text} ${currency.toUpperCase()}`;
}

export function crossedTarget(previous, price, target, direction) {
  return direction === "gte" ? previous < target && price >= target : previous > target && price <= target;
}

// Sole writer: all mutations, crossing decisions and delivery markers are serialized
// in the worker. Native notification delivery and storage cannot be one transaction.
export function createPriceAlerts({ storage, runtime, alarms, notifications, loadMarkets,
  termsAccepted, now = Date.now, randomId = () => crypto.randomUUID() }) {
  let state, initialization, queue = Promise.resolve(), checking;
  const call = (area, method, value) => new Promise((resolve, reject) => {
    area[method](value, result => runtime.lastError ? reject(new Error("Alert storage unavailable. Try again.")) : resolve(result));
  });
  const serial = task => {
    const operation = queue.catch(() => {}).then(task);
    queue = operation.catch(() => {});
    return operation;
  };
  async function save(next) {
    await call(storage.local, "set", { [ALERTS_KEY]: next });
    state = next;
  }
  function ready() {
    if (!initialization) initialization = (async () => {
      const stored = (await call(storage.local, "get", ALERTS_KEY))?.[ALERTS_KEY];
      if (stored !== undefined && (stored?.version !== 1 || !Array.isArray(stored.alerts) ||
          stored.alerts.some(alert => !alert || typeof alert.id !== "string" || !alert.asset ||
            !validAssetId(alert.asset.id) ||
            typeof alert.asset.symbol !== "string" || typeof alert.asset.name !== "string" ||
            !["active", "paused", "triggered"].includes(alert.status) ||
            !["usd", "eur"].includes(alert.currency) || !["gte", "lte"].includes(alert.direction) ||
            !Number.isFinite(Number(alert.target)) || Number(alert.target) <= 0 ||
            !Number.isFinite(alert.armedAt) || alert.armedAt < 0 || !Number.isInteger(alert.generation) || alert.generation < 1 ||
            (alert.baseline != null && (!Number.isFinite(alert.baseline.price) || alert.baseline.price < 0 ||
              !Number.isFinite(alert.baseline.providerAt) || !Number.isFinite(alert.baseline.fetchedAt))) ||
            (alert.delivery != null && (!["pending", "attempted", "shown", "blocked", "failed"].includes(alert.delivery.status) ||
              alert.delivery.id !== `zmetrics-alert:${alert.id}:${alert.generation}` ||
              !Number.isFinite(alert.delivery.price) || !Number.isFinite(alert.triggeredAt)))) ||
          new Set(stored.alerts.map(alert => alert.id)).size !== stored.alerts.length ||
          stored.alerts.filter(alert => alert.status === "active").length > MAX_ACTIVE)) {
        throw new Error("Saved alerts could not be read safely. They have not been overwritten.");
      }
      const next = stored ? clone(stored) : { version: 1, alerts: [], lastCheck: null, issue: null };
      // Chrome session storage survives worker suspension, but not browser restart.
      // Without it, conservatively rebaseline each worker start instead of replaying.
      const session = storage.session ? await call(storage.session, "get", ALERTS_SESSION_KEY) : {};
      if (!session?.[ALERTS_SESSION_KEY]) {
        for (const alert of next.alerts) if (alert.status === "active") {
          alert.baseline = null; alert.armedAt = now(); alert.lastOrder = 0;
        }
        await save(next);
        if (storage.session) await call(storage.session, "set", { [ALERTS_SESSION_KEY]: true });
      } else state = next;
    })().catch(error => { initialization = undefined; throw error; });
    return initialization;
  }
  const preferences = () => call(storage.sync, "get", { customCoins: [], deletedBaseIds: [] });
  async function reconcile(next) {
    const assets = alertAssets(await preferences());
    for (const alert of next.alerts) if (alert.status === "active" && !assets.some(asset => asset.id === alert.asset.id)) {
      alert.status = "paused"; alert.baseline = null; alert.pauseReason = "Asset removed from watchlist";
    }
    return assets;
  }
  async function schedule() {
    if (state.alerts.some(alert => alert.status === "active") && await termsAccepted()) {
      const alarm = await alarms.get(ALERTS_ALARM);
      if (alarm?.periodInMinutes !== 5) await alarms.create(ALERTS_ALARM, { periodInMinutes: 5 });
    } else await alarms.clear(ALERTS_ALARM);
  }
  async function permission() {
    try { return await notifications?.getPermissionLevel() || "denied"; } catch { return "denied"; }
  }
  async function deliverPending() {
    for (const current of state.alerts.filter(alert => alert.delivery?.status === "pending")) {
      const next = clone(state), alert = next.alerts.find(alert => alert.id === current.id);
      const allowed = await termsAccepted() && await permission() === "granted";
      // Persist before touching the OS. A crash after this write may miss delivery,
      // but cannot produce a repeated notification on worker/browser restart.
      alert.delivery.status = allowed && now() - alert.triggeredAt < ALERT_MAX_AGE ? "attempted" : "blocked";
      await save(next);
      if (alert.delivery.status !== "attempted") continue;
      let result = "shown";
      try {
        await notifications.create(alert.delivery.id, {
          type: "basic", iconUrl: "icons/icon128.png",
          title: `ZMetrics · ${alert.asset.symbol.toUpperCase()} Price Alert`,
          message: `${alert.asset.name} crossed ${alert.direction === "gte" ? "at or above" : "at or below"} ${alertPrice(alert.target, alert.currency)}. Observed: ${alertPrice(alert.delivery.price, alert.currency)}.`
        });
      } catch { result = "failed"; }
      const done = clone(state);
      done.alerts.find(item => item.id === alert.id).delivery.status = result;
      await save(done);
    }
  }
  async function acceptSnapshot(snapshot) {
    await ready();
    return serial(async () => {
      if (!await termsAccepted()) return;
      const next = clone(state);
      await reconcile(next);
      const time = now();
      for (const alert of next.alerts) {
        if (alert.status !== "active" || alert.currency !== snapshot?.currency ||
            !snapshot.requestedIds?.includes(alert.asset.id) ||
            !Number.isFinite(snapshot.requestOrder) || snapshot.requestOrder <= (alert.lastOrder || 0) ||
            !Number.isFinite(snapshot.startedAt) || snapshot.startedAt <= alert.armedAt) continue;
        alert.lastOrder = snapshot.requestOrder;
        const market = snapshot.markets?.[alert.asset.id];
        const providerAt = market?.providerUpdatedAt;
        const valid = Number.isFinite(market?.price) && market.price >= 0 &&
          Number.isFinite(providerAt) && providerAt >= 0 && providerAt <= snapshot.fetchedAt &&
          Number.isFinite(snapshot.fetchedAt) && snapshot.fetchedAt <= time &&
          snapshot.fetchedAt >= snapshot.startedAt && time - providerAt < ALERT_MAX_AGE;
        if (!valid) { alert.baseline = null; continue; }
        const previous = alert.baseline;
        if (previous && providerAt <= previous.providerAt) continue;
        const baseline = { price: market.price, providerAt, fetchedAt: snapshot.fetchedAt };
        if (previous && time - previous.providerAt < MAX_GAP &&
            crossedTarget(previous.price, market.price, Number(alert.target), alert.direction)) {
          alert.status = "triggered"; alert.triggeredAt = time;
          alert.delivery = { id: `zmetrics-alert:${alert.id}:${alert.generation}`, status: "pending", price: market.price };
        }
        alert.baseline = baseline;
      }
      next.lastCheck = time; next.issue = null;
      await save(next);
      await schedule();
      await deliverPending();
    });
  }
  async function check() {
    await ready();
    if (checking) return checking;
    const operation = (async () => {
      const groups = await serial(async () => {
        const next = clone(state); await reconcile(next);
        if (!await termsAccepted()) {
          for (const alert of next.alerts) if (alert.status === "active") { alert.baseline = null; alert.armedAt = now(); }
          await save(next); await schedule(); return [];
        }
        await save(next); await schedule(); await deliverPending();
        return ["usd", "eur"].map(currency => [currency,
          [...new Set(state.alerts.filter(alert => alert.status === "active" && alert.currency === currency).map(alert => alert.asset.id))]])
          .filter(([, ids]) => ids.length);
      });
      for (const [currency, ids] of groups) {
        const started = now();
        try { await acceptSnapshot(await loadMarkets(currency, ids)); }
        catch (error) {
          await serial(async () => {
            const next = clone(state);
            for (const alert of next.alerts) if (alert.status === "active" && alert.currency === currency &&
                (!alert.baseline || alert.baseline.fetchedAt <= started)) {
              alert.baseline = null; alert.armedAt = Math.max(alert.armedAt, started);
            }
            next.issue = error?.status === 429 ? "Provider rate limit. Checks will resume automatically." : "Market check unavailable. Waiting for fresh prices.";
            await save(next);
          });
          if (error?.status === 429) break;
        }
      }
    })();
    checking = operation;
    try { await operation; } finally { if (checking === operation) checking = null; }
  }
  async function command(message) {
    await ready();
    const result = await serial(async () => {
      const next = clone(state), assets = await reconcile(next);
      if (message.action === "list") {
        if (JSON.stringify(next) !== JSON.stringify(state)) await save(next);
        await schedule();
        return { ...clone(state), assets, permission: await permission() };
      }
      if (!await termsAccepted()) throw new Error("Accept the terms before managing alerts.");
      const existing = next.alerts.find(alert => alert.id === message.id);
      if (message.action !== "create" && !existing) throw new Error("Alert no longer exists. Refresh and try again.");
      if (message.action === "create" || message.action === "edit") {
        const asset = assets.find(asset => asset.id === message.assetId);
        if (!asset) throw new Error("Choose an asset from your watchlist first.");
        if (!["usd", "eur"].includes(message.currency) || !["gte", "lte"].includes(message.direction)) throw new Error("Choose a valid currency and condition.");
        const fields = { asset, target: parseAlertTarget(message.target), currency: message.currency, direction: message.direction,
          baseline: null, lastOrder: 0, armedAt: now(), pauseReason: null, delivery: null, triggeredAt: null };
        if (existing) Object.assign(existing, fields, { generation: existing.generation + 1 });
        else next.alerts.push({ ...fields, id: randomId(), generation: 1, status: "active" });
      } else if (message.action === "delete") next.alerts = next.alerts.filter(alert => alert.id !== message.id);
      else if (message.action === "pause") { existing.status = "paused"; existing.baseline = null; }
      else if (message.action === "activate") {
        if (!assets.some(asset => asset.id === existing.asset.id)) throw new Error("Add this asset to your watchlist before reactivating.");
        Object.assign(existing, { status: "active", baseline: null, armedAt: now(), generation: existing.generation + 1,
          delivery: null, triggeredAt: null, lastOrder: 0, pauseReason: null });
      } else throw new Error("Unknown alert action.");
      if (next.alerts.filter(alert => alert.status === "active").length > MAX_ACTIVE) throw new Error("Up to 10 active alerts. Pause an alert first.");
      await save(next); await schedule();
      return { ...clone(state), assets, permission: await permission() };
    });
    if (["create", "edit", "activate"].includes(message.action)) void check().catch(() => {});
    return result;
  }
  return {
    ready, command, check, acceptSnapshot,
    async start() { await ready(); await check(); },
    activeIds(currency) { return state?.alerts.filter(alert => alert.status === "active" && alert.currency === currency).map(alert => alert.asset.id) || []; },
    async notificationIsKnown(id) { await ready(); return state.alerts.some(alert => alert.delivery?.id === id); },
    async idle() { await initialization; await checking; await queue; }
  };
}
