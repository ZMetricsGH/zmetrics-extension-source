import { requireTerms, readTerms, TERMS_KEY } from "./usage-terms.js";
// background.js - gestiona la ventana flotante de ZMetrics
import { createMarketDataService, createMarketQuery, MARKET_REQUEST, MARKET_UPDATED } from "./market-data.js";
import { createFavoriteBadge, FAVORITE_DEFAULTS, getFavoriteAsset } from "./favorite-badge.js";
import { createPriceAlerts, ALERTS_REQUEST, ALERTS_ALARM } from "./price-alerts.js";

const BACKOFF_KEY = "zmetrics_market_retry_until_v1";
const localCall = (method, value) => new Promise((resolve, reject) => {
  chrome.storage.local[method](value, result => chrome.runtime.lastError ? reject(new Error("Storage unavailable")) : resolve(result));
});
let backoffReady, backoffWrite = Promise.resolve();
async function loadMarketsShared(currency, ids, force = false) {
  await requireTerms();
  const query = createMarketQuery(currency, ids);
  if (!query.ids.length) throw new Error("No assets selected");
  // A damaged alert store must disable alerts, not the existing price tracker.
  await priceAlerts.ready().catch(() => {});
  backoffReady ||= localCall("get", BACKOFF_KEY).then(values => marketData.setRetryUntil(values?.[BACKOFF_KEY]))
    .catch(error => { backoffReady = undefined; throw error; });
  await backoffReady;
  const values = await new Promise((resolve, reject) => chrome.storage.sync.get(FAVORITE_DEFAULTS,
    result => chrome.runtime.lastError ? reject(new Error("Storage unavailable")) : resolve(result)));
  const favorite = values.selectedCurrency === currency ? getFavoriteAsset(values) : null;
  const combined = [...new Set([...query.ids, ...priceAlerts.activeIds(currency), ...(favorite ? [favorite.id] : [])])];
  try { return await marketData.load(currency, combined, force, true); }
  catch (error) {
    if (error.status === 429 && error.retryAt) {
      backoffWrite = backoffWrite.catch(() => {}).then(async () => {
        const current = await localCall("get", BACKOFF_KEY);
        await localCall("set", { [BACKOFF_KEY]: Math.max(current?.[BACKOFF_KEY] || 0, error.retryAt) });
      });
      await backoffWrite.catch(() => {}); // Memory cooldown still applies if the disk is unavailable.
    }
    throw error;
  }
}

const marketData = createMarketDataService({
  onSnapshot(snapshot) {
    void favoriteBadge.acceptSnapshot(snapshot).catch(() => {});
    void priceAlerts.acceptSnapshot(snapshot).catch(() => {});
    chrome.runtime.sendMessage({ type: MARKET_UPDATED, snapshot }, () => {
      // There may be no open view when a request finishes.
      void chrome.runtime.lastError;
    });
  }
});

const favoriteBadge = createFavoriteBadge({
  storage: chrome.storage, action: chrome.action, alarms: chrome.alarms, runtime: chrome.runtime,
  loadMarkets: loadMarketsShared,
  defaultTitle: chrome.runtime.getManifest().action.default_title
});
const priceAlerts = createPriceAlerts({
  storage: chrome.storage, runtime: chrome.runtime, alarms: chrome.alarms,
  notifications: chrome.notifications, loadMarkets: loadMarketsShared, termsAccepted: readTerms
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync") {
    void favoriteBadge.settingsChanged(changes);
    void priceAlerts.check().catch(() => {});
  }
  if (area === "local" && changes[TERMS_KEY]) {
    // Also clears an existing quote if local acceptance is removed.
    void favoriteBadge.alarmFired({ name: "zmetrics:favorite-refresh" }).catch(() => {});
    void priceAlerts.check().catch(() => {});
  }
});
chrome.alarms.onAlarm.addListener(alarm => {
  void favoriteBadge.alarmFired(alarm).catch(() => {});
  if (alarm.name === ALERTS_ALARM) void priceAlerts.check().catch(() => {});
});
chrome.runtime.onStartup.addListener(() => { void favoriteBadge.start(); void priceAlerts.start().catch(() => {}); });
chrome.runtime.onInstalled.addListener(() => { void favoriteBadge.start(); void priceAlerts.start().catch(() => {}); });
void favoriteBadge.start();
void priceAlerts.start().catch(() => {});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return;
  if (message?.type === ALERTS_REQUEST) {
    priceAlerts.command(message).then(data => sendResponse({ data }), error => sendResponse({ error: error.message }));
    return true;
  }
  if (message?.type !== MARKET_REQUEST) return;
  // Only fixed CoinGecko market queries are accepted, never arbitrary URLs.
  requireTerms()
    .then(() => loadMarketsShared(message.currency, message.ids, message.force === true))
    .then(snapshot => sendResponse({ snapshot }), () => sendResponse({ error: "Market data unavailable" }));
  return true;
});

const OPEN_WINDOW_COMMAND = "open_window_popup";
const WINDOW_ID_STORAGE_KEY = "zmetrics_floating_window_id";
const windowStorage = chrome.storage.session || chrome.storage.local;

let popupWindowId = null;
let toggleOperation = Promise.resolve();

function storageGet(defaults) {
  return new Promise((resolve) => {
    windowStorage.get(defaults, (result) => resolve(result || defaults));
  });
}

function storageSet(values) {
  return new Promise((resolve) => {
    windowStorage.set(values, () => resolve());
  });
}

function storageRemove(key) {
  return new Promise((resolve) => {
    windowStorage.remove(key, () => resolve());
  });
}

async function getStoredPopupWindowId() {
  if (popupWindowId !== null) return popupWindowId;

  const stored = await storageGet({ [WINDOW_ID_STORAGE_KEY]: null });
  const storedId = stored[WINDOW_ID_STORAGE_KEY];
  if (Number.isInteger(storedId)) {
    popupWindowId = storedId;
    return storedId;
  }

  return null;
}

async function clearPopupWindowId() {
  popupWindowId = null;
  await storageRemove(WINDOW_ID_STORAGE_KEY);
}

async function rememberPopupWindowId(windowId) {
  popupWindowId = windowId;
  await storageSet({ [WINDOW_ID_STORAGE_KEY]: windowId });
}

async function findExistingPopupWindowId() {
  const candidateId = await getStoredPopupWindowId();
  if (candidateId === null) return null;

  try {
    const window = await chrome.windows.get(candidateId);
    if (window?.type === "popup") return candidateId;
  } catch {
    // The stored window was closed or is no longer available.
  }

  await clearPopupWindowId();
  return null;
}

async function togglePopupWindow() {
  const existingWindowId = await findExistingPopupWindowId();

  if (existingWindowId !== null) {
    await chrome.windows.remove(existingWindowId);
    await clearPopupWindowId();
    return;
  }

  const newWindow = await chrome.windows.create({
    url: "window.html",
    type: "popup",
    width: 380,
    height: 460,
    focused: true,
    left: 1200,
    top: 120
  });

  if (typeof newWindow?.id === "number") {
    await rememberPopupWindowId(newWindow.id);
  }
}

chrome.windows.onRemoved.addListener((windowId) => {
  if (windowId === popupWindowId) {
    void clearPopupWindowId();
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== OPEN_WINDOW_COMMAND) return;

  toggleOperation = toggleOperation
    .then(() => togglePopupWindow())
    .catch(() => {});
  await toggleOperation;
});

chrome.notifications?.onClicked.addListener(id => {
  toggleOperation = toggleOperation.catch(() => {}).then(async () => {
    if (!await priceAlerts.notificationIsKnown(id)) return;
    const existing = await findExistingPopupWindowId();
    if (existing !== null) {
      await chrome.windows.update(existing, { focused: true });
      // Own extension view only. No page content or browsing URLs are read.
      const window = await chrome.windows.get(existing, { populate: true });
      const tab = window.tabs?.[0];
      if (tab?.id !== undefined) await chrome.tabs.update(tab.id, { url: chrome.runtime.getURL("window.html#alerts") });
    } else {
      const created = await chrome.windows.create({ url: "window.html#alerts", type: "popup", width: 400, height: 620, focused: true });
      if (Number.isInteger(created?.id)) await rememberPopupWindowId(created.id);
    }
    await chrome.notifications.clear(id);
  }).catch(() => {});
});
