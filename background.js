import { createDisplayModes, DISPLAY_REQUEST } from "./display-modes.js";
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
  if (area === "sync" && Object.keys(changes).some(key => key !== "priceColumns")) {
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

const displayModes = createDisplayModes(chrome);
chrome.commands.onCommand.addListener((command, tab) => {
  if (command === "open_window_popup") return displayModes.command(tab);
});
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || message?.type !== DISPLAY_REQUEST) return;
  // Only the shared extension document owns display controls; never web content.
  if (!sender.url || new URL(sender.url).pathname !== "/window.html") return;
  const operation = message.action === "context" ? displayModes.context(sender, message.mode, message.ownWindowId, message.ownDocumentId, message.visible)
    : message.action === "switch" ? displayModes.switchMode(message, sender) : Promise.resolve({ error: "Unknown display action." });
  operation.then(sendResponse, () => sendResponse({ error: "Could not change display. Try again." }));
  return true;
});
chrome.notifications?.onClicked.addListener(async id => {
  if (!await priceAlerts.notificationIsKnown(id)) return;
  const result = await displayModes.openAlerts();
  if (result.ok) await chrome.notifications.clear(id);
});
