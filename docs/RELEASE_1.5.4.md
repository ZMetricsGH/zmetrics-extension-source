# ZMetrics 1.5.4 — local release candidate

Prepared November 27, 2026 from the combined 1.5.3 source, including full-row
column dragging. This package has not been submitted to Chrome Web Store.

## Changes

- Extension name updated November 28, 2026 to Crypto Price Tracker – ZMetrics.
- Refresh is the first header action in every extension surface.
- The header bell closes alerts when they are visible, and opens them from a
  closed panel or another Options tab.
- Search starts with one character while typing, after a 250 ms pause. Edits
  immediately invalidate old responses; clearing input clears results and the
  scheduled request. Enter and Search submit immediately.
- Asset symbols open CoinMarketCap currency links in a new tab, with visible
  hover/keyboard focus styles and no referrer. Common CoinGecko/CMC slug aliases
  are mapped explicitly; other assets use their encoded CoinGecko ID as the slug.
  Unmapped assets whose CMC slug differs can require an additional alias.
- Bundled privacy text describes live search and user-activated currency links.

The package retains floating/side-panel modes, seven-day USD sparklines,
configurable columns, favorite quotes, Radar and device-local price alerts.
The application and package version is 1.5.4. The existing terms acceptance
family remains 1.5. Permissions and the runtime file inventory are unchanged.

## Build and delivery

Use Node.js 24, then run `npm run check`, `npm test`, `npm run package` and
`npm run verify`. Builds require a fresh output directory.

- Upload artifact: `dist/zmetrics-1.5.4-chrome-web-store.zip`.
- Unpacked extension for local testing: `dist/extension`.
- Payload/source hashes and package metadata: `dist/FILES.sha256`,
  `dist/SOURCE.sha256`, `dist/SHA256SUMS` and `dist/release.json`.

The ZIP stores manifest.json at its root and includes only the 32 explicitly
listed production files. Tests, Git history and development tools are excluded.
Build tests verify that two independent source exports produce identical ZIPs.
The package verifier checks inventory, source correspondence and hashes.

Earlier native/platform validation limits remain in RELEASE_1.5.3.md. A local
package does not establish Store submission, approval or Store-installed testing.
