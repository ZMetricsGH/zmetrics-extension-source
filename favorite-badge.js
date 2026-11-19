import { BASE_COINS } from "./extension-logic.js";

export const FAVORITE_DEFAULTS = {
  favoriteCoinId: null,
  selectedCurrency: "usd",
  enabledCoinIds: BASE_COINS.map(coin => coin.id),
  customCoins: [],
  deletedBaseIds: []
};
export const FAVORITE_REFRESH_ALARM = "zmetrics:favorite-refresh";
export const FAVORITE_EXPIRY_ALARM = "zmetrics:favorite-expiry";
export const FAVORITE_QUOTE_KEY = "zmetrics_favorite_quote_v1";
export const FAVORITE_MAX_AGE_MS = 5 * 60 * 1000;

export function getFavoriteAsset(values) {
  const id = values.favoriteCoinId;
  if (typeof id !== "string" || !id.trim() || id.includes(",") || id.length > 128) return null;
  const enabled = Array.isArray(values.enabledCoinIds) ? values.enabledCoinIds : FAVORITE_DEFAULTS.enabledCoinIds;
  const removed = Array.isArray(values.deletedBaseIds) ? values.deletedBaseIds : [];
  if (!enabled.includes(id)) return null;
  const custom = Array.isArray(values.customCoins) ? values.customCoins : [];
  // Search can re-add a removed base asset as a custom row. Match the visible
  // watchlist: a base tombstone hides only the base row, not its restored row.
  const coin = custom.find(coin => coin?.id === id) ||
    (!removed.includes(id) && BASE_COINS.find(coin => coin.id === id));
  return coin && typeof coin.symbol === "string"
    ? { id, symbol: coin.symbol.replace(/[\r\n\t]/g, " ").slice(0, 24) } : null;
}

// At most four characters. SI sub-units prevent positive micro-prices becoming
// zero. Values are abbreviated (normally 2-3 significant digits), never cents
// masquerading as whole currency. The native tooltip explains every suffix.
export function formatBadgePrice(price) {
  if (!Number.isFinite(price) || price < 0) return { text: "", unit: "" };
  if (price === 0) return { text: "0", unit: "" };
  if (price < 1e-15) return { text: "<1f", unit: "f = 0.000000000000001" };
  if (price >= 1e15) return { text: ">1T", unit: "T = 1,000,000,000,000; price exceeds this bound" };
  const units = [
    [1e12, "T", "1,000,000,000,000"], [1e9, "B", "1,000,000,000"],
    [1e6, "M", "1,000,000"], [1e3, "K", "1,000"], [1, "", ""],
    [1e-3, "m", "0.001"], [1e-6, "µ", "0.000001"],
    [1e-9, "n", "0.000000001"], [1e-12, "p", "0.000000000001"],
    [1e-15, "f", "0.000000000000001"]
  ];
  let index = price >= 0.01 && price < 10000 ? 4 : units.findIndex(([scale]) => price >= scale);
  let [scale, suffix, amount] = units[index];
  let scaled = price / scale;
  const render = () => {
    if (!suffix && scaled < 1) {
      const decimal = scaled.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
      return decimal.length <= 4 ? decimal : decimal.replace(/^0/, "");
    }
    const digits = Math.floor(Math.log10(scaled)) + 1;
    const places = Math.max(0, 4 - suffix.length - digits - 1);
    return scaled.toFixed(places).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  };
  let number = render();
  if (((suffix && Number(number) >= 1000) || (!suffix && number.length > 4)) && index > 0) {
    [scale, suffix, amount] = units[--index]; scaled = price / scale; number = render();
  }
  if (index === 0 && Number(number) >= 1000) number = "999";
  return { text: number + suffix, unit: suffix ? `${suffix} = ${amount}` : "" };
}

export function favoriteQuoteIsFresh(quote, favorite, currency, now) {
  return !!favorite && quote?.id === favorite.id && quote.currency === currency &&
    Number.isFinite(quote.price) && quote.price >= 0 &&
    Number.isFinite(quote.updatedAt) && quote.updatedAt >= 0 && quote.updatedAt <= now &&
    Number.isFinite(quote.fetchedAt) && quote.fetchedAt >= quote.updatedAt && quote.fetchedAt <= now &&
    Number.isFinite(quote.requestOrder) && quote.requestOrder >= 0 &&
    now - quote.updatedAt < FAVORITE_MAX_AGE_MS;
}

export function fullPrice(value) {
  const text = String(value);
  if (!/[eE]/.test(text)) return text;
  const [coefficient, exponent] = text.toLowerCase().split("e");
  const [whole, fraction = ""] = coefficient.split(".");
  const digits = whole + fraction, point = whole.length + Number(exponent);
  return point <= 0 ? "0." + "0".repeat(-point) + digits
    : point >= digits.length ? digits + "0".repeat(point - digits.length)
    : digits.slice(0, point) + "." + digits.slice(point);
}

export function favoriteQuoteTitle(favorite, currency, quote) {
  const { text, unit } = formatBadgePrice(quote.price), code = currency.toUpperCase();
  return `${favorite.symbol} · ${code}\nLast quote: ${currency === "eur" ? "€" : "$"}${fullPrice(quote.price)} ${code}\nUpdated: ${new Date(quote.updatedAt).toISOString()}\nBadge: ${text} (approximate abbreviation${unit ? `; ${unit} ${code}` : ""})\nPowered by CoinGecko · https://www.coingecko.com/en/api/`;
}

/** One controller in the worker; no UI polling, persistent identifier or icon replacement. */
export function createFavoriteBadge({ storage, action, alarms, runtime, loadMarkets, defaultTitle, now = Date.now }) {
  let preferences, favorite = null, currency = "usd", quote = null, revision = 0;
  let pendingChanges = {}, initialization, request, displayQueue = Promise.resolve(), stateQueue = Promise.resolve();
  const callStorage = (area, method, value) => new Promise((resolve, reject) => {
    area[method](value, result => runtime.lastError ? reject(new Error("Storage unavailable")) : resolve(result));
  });
  const state = task => {
    const operation = stateQueue.catch(() => {}).then(task);
    stateQueue = operation.catch(() => {});
    return operation;
  };
  function paint(text, title, token = revision, expires = null) {
    displayQueue = displayQueue.catch(() => {}).then(async () => {
      if (token !== revision) return;
      if (expires !== null && now() >= expires) { text = ""; title = unavailable("Quote expired"); }
      await action.setBadgeText({ text: "" });
      if (token !== revision) return;
      await action.setTitle({ title });
      if (!text) return;
      await action.setBadgeBackgroundColor({ color: "#151a29" });
      await action.setBadgeTextColor({ color: "#f5f5f8" });
      if (token === revision && (expires === null || now() < expires)) await action.setBadgeText({ text });
    }).catch(() => {}); // Action failures must not break market fetching.
    return displayQueue;
  }
  const unavailable = reason => favorite ? `${favorite.symbol} · ${currency.toUpperCase()}\n${reason}. Price unavailable; retrying automatically.` : defaultTitle;
  async function clearQuote(reason, token = revision) {
    quote = null;
    await Promise.all([
      paint("", unavailable(reason), token),
      state(async () => {
        if (token !== revision) return;
        await alarms.clear(FAVORITE_EXPIRY_ALARM);
        if (storage.session) await callStorage(storage.session, "remove", FAVORITE_QUOTE_KEY);
      }).catch(() => {})
    ]);
  }
  async function acceptQuote(next, token = revision) {
    if (token !== revision || !favoriteQuoteIsFresh(next, favorite, currency, now())) return;
    // A native alarm can be delayed. Stop displaying 30s early rather than
    // scheduling an expiry too close to Chrome's minimum alarm interval.
    const expires = next.updatedAt + FAVORITE_MAX_AGE_MS - 30000;
    if (expires <= now()) { await clearQuote("Quote is too old", token); return; }
    if (quote && (next.updatedAt < quote.updatedAt || next.requestOrder < quote.requestOrder)) return;
    quote = next;
    try {
      await state(async () => {
        if (token !== revision || quote !== next) return;
        if (storage.session) await callStorage(storage.session, "set", { [FAVORITE_QUOTE_KEY]: next }).catch(() => {});
        if (token === revision && quote === next) await alarms.create(FAVORITE_EXPIRY_ALARM, { when: expires });
      });
    } catch { await clearQuote("Expiry scheduling unavailable", token); return; }
    if (token === revision && quote === next) await paint(formatBadgePrice(next.price).text, favoriteQuoteTitle(favorite, currency, next), token, expires);
  }
  async function acceptSnapshot(snapshot) {
    if (!favorite || snapshot?.currency !== currency || !Object.hasOwn(snapshot.markets || {}, favorite.id)) return;
    const market = snapshot.markets[favorite.id];
    const next = { id: favorite.id, currency, price: market?.price, updatedAt: market?.updatedAt,
      fetchedAt: snapshot.fetchedAt, requestOrder: snapshot.requestOrder };
    if (quote && next.requestOrder < quote.requestOrder) return;
    if (quote && next.requestOrder === quote.requestOrder && next.updatedAt === quote.updatedAt && next.price === quote.price) return;
    if (!favoriteQuoteIsFresh(next, favorite, currency, now())) { await clearQuote("Quote is missing or stale"); return; }
    await acceptQuote(next);
  }
  function refresh(force = false) {
    if (!favorite) return Promise.resolve();
    // A recent popup quote or session-restored quote is already sufficient.
    // In particular, the repeating alarm must not duplicate an expiry refresh.
    if (favoriteQuoteIsFresh(quote, favorite, currency, now()) && quote.updatedAt + FAVORITE_MAX_AGE_MS - 30000 > now()) return Promise.resolve();
    const token = revision;
    if (request?.token === token) return request.promise;
    const requestedCurrency = currency, id = favorite.id;
    const promise = Promise.resolve().then(() => loadMarkets(requestedCurrency, [id], force))
      .then(snapshot => token === revision ? acceptSnapshot(snapshot) : undefined,
        () => token === revision ? clearQuote("Could not refresh") : undefined);
    request = { token, promise };
    promise.finally(() => { if (request?.promise === promise) request = null; }).catch(() => {});
    return promise;
  }
  async function configure(cached) {
    const next = getFavoriteAsset(preferences), nextCurrency = preferences.selectedCurrency === "eur" ? "eur" : "usd";
    const changed = next?.id !== favorite?.id || nextCurrency !== currency;
    favorite = next; currency = nextCurrency;
    if (!changed && favoriteQuoteIsFresh(quote, favorite, currency, now()) &&
        quote.updatedAt + FAVORITE_MAX_AGE_MS - 30000 > now()) { await acceptQuote(quote); return; }
    if (!changed && request?.token === revision) return request.promise;
    const token = ++revision;
    await clearQuote(favorite ? "Updating quote" : "No favorite", token);
    await state(async () => {
      if (token !== revision) return;
      if (!favorite) { await alarms.clear(FAVORITE_REFRESH_ALARM); return; }
      const alarm = await alarms.get(FAVORITE_REFRESH_ALARM);
      if (token === revision && alarm?.periodInMinutes !== 5) await alarms.create(FAVORITE_REFRESH_ALARM, { periodInMinutes: 5 });
    });
    if (token !== revision) return;
    if (!favorite) {
      if (preferences.favoriteCoinId != null) {
        // Re-read before normalizing an invalid synced selection; don't clear a
        // newer selection that arrived while this worker was starting.
        const current = await callStorage(storage.sync, "get", FAVORITE_DEFAULTS);
        if (token === revision && current.favoriteCoinId === preferences.favoriteCoinId && !getFavoriteAsset(current)) {
          await callStorage(storage.sync, "set", { favoriteCoinId: null });
        }
      }
      return;
    }
    if (favoriteQuoteIsFresh(cached, favorite, currency, now()) && cached.updatedAt + FAVORITE_MAX_AGE_MS - 30000 > now()) await acceptQuote(cached, token);
    else await refresh(!!cached);
  }
  function start() {
    if (!initialization) initialization = (async () => {
      const [stored, cached] = await Promise.all([
        callStorage(storage.sync, "get", FAVORITE_DEFAULTS),
        storage.session ? callStorage(storage.session, "get", FAVORITE_QUOTE_KEY).catch(() => ({})) : {}
      ]);
      preferences = { ...stored, ...pendingChanges }; pendingChanges = {};
      await configure(cached?.[FAVORITE_QUOTE_KEY]);
    })().catch(() => { initialization = undefined; return paint("", defaultTitle); });
    return initialization;
  }
  function settingsChanged(changes) {
    const values = Object.fromEntries(Object.entries(changes).filter(([key]) => key in FAVORITE_DEFAULTS).map(([key, value]) => [key, value.newValue]));
    if (!Object.keys(values).length) return Promise.resolve();
    if (!preferences) { Object.assign(pendingChanges, values); return start(); }
    Object.assign(preferences, values);
    return configure().catch(() => { void clearQuote("Settings unavailable"); });
  }
  async function alarmFired(alarm) {
    await start();
    if (!favorite) return;
    if (alarm.name === FAVORITE_EXPIRY_ALARM) {
      if (quote && now() < quote.updatedAt + FAVORITE_MAX_AGE_MS - 30000) return;
      await clearQuote("Quote expired");
      await refresh(true);
    } else if (alarm.name === FAVORITE_REFRESH_ALARM) {
      if (!favoriteQuoteIsFresh(quote, favorite, currency, now())) await clearQuote("Quote expired");
      await refresh(true);
    }
  }
  return { start, settingsChanged, acceptSnapshot, alarmFired, idle: async () => { await initialization; await stateQueue; await displayQueue; } };
}
