# Changelog

## 1.5.4 — release candidate (unpublished)

- Extension name: Crypto Price Tracker – ZMetrics.
- Refresh is the leftmost header action in the popup, floating window and side panel.
- Clicking the alert bell again closes the visible alerts panel.
- Coin search updates while typing from the first character, with a 250 ms
  debounce, immediate Enter/Search submission and protection against stale results.
- Asset symbols link to CoinMarketCap in a new tab, including provider slug
  aliases for XRP, BNB, Avalanche and Toncoin.
- Retains the combined 1.5.3 features and full-row column dragging.

## 1.5.3 — combined local candidate (unpublished)

- Shared floating-window and native Side Panel modes with dock/undock controls.
- Real seven-day USD price sparklines through the existing market-data request.
- Synced visibility/order for five price metrics, including trading volume in
  the selected currency; horizontal scrolling keeps Asset fixed on narrow views.
- Combined build preserves Radar, Favorite Price, alerts and hidden-view polling
  guards. Narrow panels preserve the configured horizontal column order.
- Known limit: a shortcut during cold preference hydration can open Floating
  instead of the preferred panel. This is a review candidate, not Store approval.

## 1.5.1 - release candidate (unpublished)

- Local price alerts with fixed USD/EUR, both crossing directions, up to ten
  active definitions, pause/edit/delete and manual reactivation.
- Native notification bell and compact Options tab; full-precision targets.
- Durable one-shot delivery markers, fresh baselines, timestamp/order guards,
  approximate five-minute monitoring and shared CoinGecko queries/cooldown.
- New notifications permission and corresponding local privacy/limits disclosures.
- Includes the favorite badge/background monitoring and interface improvements
  from the validated 1.5.0 candidate listed below. Smart Market Radar, watchlist
  management, USD/EUR and the floating window remain available.
- No AI prototype, extension telemetry, new backend or account system.
- Version is prepared for submission; no Store approval or publication is claimed.

## 1.5.0 — release candidate (unpublished)

### New
- Select one favorite cryptocurrency and show its approximate price in Chrome's
  native toolbar badge, with a full decimal price, currency and provider time in
  the tooltip. Compact SI formatting preserves tiny prices without rounding to zero.
- Optional background refresh/expiry via Chrome alarms, including while both views
  are closed. Favorite selection is shared through Chrome Sync.
- Linked CoinGecko attribution, bundled Terms/Privacy and local terms acceptance
  before market/search requests. Acceptance stores only a public version locally.

### Interface
- Stable 384px native Chrome popup width prevents compressed columns and wrapping
  prices; compact, single-action first-use notice preserves explicit acceptance.
- Minimal Options / About section contains Terms, Privacy and the linked CoinGecko
  credit. Main popup and floating window have no legal/provider footer. Keyboard
  focus, dark scroll areas and narrow floating-window layouts remain supported.

### Fixed
- Stale/missing/failed quotes clear the numeric badge rather than presenting an old
  value as current. Obsolete favorite/currency responses cannot replace newer state.
- Restored base assets re-added through search remain valid custom favorites.
- Disabling/removing a favorite clears it; selecting a disabled asset enables it.
- Full-price tooltip now expands scientific notation for very small numeric prices.

### Reliability
- Reuse shared snapshots/cache and in-flight covering queries to avoid duplicate
  favorite fetches. Expiry refresh bypasses recently fetched but stale provider data.
- Restore fresh session quotes on worker recreation; reject disk-persisted quote
  assumptions on browser restart. Serialize native display/storage/alarm writes.

### Retained from published 1.4.8 (not newly introduced)
Smart Market Radar, hidden BTC benchmark, semantic viewed-state, percentage-point
help, configurable watchlist, USD/EUR, floating window/shortcut, bundled Manrope,
strict CSP and safe markup/negative percentage formatting.

Private AI experiments, website updates/SEO, backend and marketing features are
excluded. Chrome alarms are approximate and do not wake a suspended computer;
the tooltip exposes the quote time and the badge is not a real-time trading feed.

## 1.4.8 — previously published
Verified historical Store payload; exact publication date is not inferred here.
