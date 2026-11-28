# ZMetrics v1.5.4 privacy

The complete version-specific explanation is bundled as `privacy.html` in the
extension package. CoinGecko receives market asset IDs, currency and parameters,
including a hidden BTC benchmark; search text goes to CoinGecko search as you
type, after a brief pause, or immediately on Enter/Search. Coin images
may load from CoinGecko hosts. Providers receive normal request metadata.
Clicking an asset symbol opens its CoinMarketCap currency link in a new tab;
CoinMarketCap receives that visit only when activated. These links suppress the
referrer and do not add a market-data provider or new host permission.
Chrome Sync can synchronize watchlist/currency/custom-asset/favorite preferences.
Local storage retains Radar viewed-state and the accepted public terms version;
it also retains Price Alert definitions (asset, target, fixed quote currency,
condition and status), the last baseline/ordering values, check/error state and
notification delivery markers. Alerts stay on this device and are not Chrome
Sync preferences. Targets, conditions and notification state are not sent to
CoinGecko or ZMetrics. Alert requests send the required asset IDs and quote
currency to CoinGecko, sharing requests with the favorite and open views where
possible. The local provider Retry-After deadline avoids immediate retries after
HTTP 429, including worker restarts. Session storage also holds a boolean browser
session marker so active alerts rebaseline after a browser restart.
Session storage caches the favorite quote and floating-window ID (local fallback
for window ID). Selected favorites can refresh in the background while views are
closed, approximately every five minutes or on early expiry/startup/settings changes.
No favorite means no favorite-price requests/alarms. Active alerts independently
use an approximately five-minute Chrome alarm while Chrome is running. No favorite
and no active alerts means no background market monitoring. The new notifications
permission shows local price-crossing notifications. Notification text may be
visible to others through OS notifications/lock-screen settings. Pause or delete
alerts in Options; deleting removes their stored definition and monitoring state.
All alert storage is retained until deletion, extension data removal or uninstall
subject to Chrome behavior. There is no additional provider-retention promise.
Requests require local terms
acceptance. Fonts and legal pages are bundled. There is no AI, telemetry, content
script, browsing-history access or backend dependency in the production payload.
Do not claim that no data leaves the device. Website privacy and Store dashboard
statements must be reconciled before publication; see docs/RELEASING.md.
