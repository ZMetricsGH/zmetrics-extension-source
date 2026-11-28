# ZMetrics v1.5.4

## Source review branch

Local 1.5.4 release candidate prepared from `codex/release-1.5.3`, including
the combined features and the November 27 interface changes.
The public `main` branch remains on 1.5.1. For the current feature scope and
validation limits, use [RELEASE_1.5.4.md](docs/RELEASE_1.5.4.md).

## Release candidate

This is the unpublished 1.5.4 candidate, including floating/side-panel
display modes, seven-day USD sparklines, configurable price columns and 24-hour
trading volume, plus the existing favorite, Radar and device-local Price Alerts.
Use Columns to select/reorder metrics and the display button to dock/undock.
Cold-start shortcuts now restore the saved mode through Chrome's interaction-aware
storage callback. See [1.5.3 integration notes](docs/RELEASE_1.5.3.md) for validation
and the remaining physical shortcut/platform checks.
Use the header bell, or Options > Price alerts,
to create up to ten active USD/EUR alerts. Checks run approximately every five
minutes while Chrome runs and can miss brief between-check movements.
Refresh is the leftmost header action; the bell toggles the alerts panel. Coin
search updates while typing from the first character. Asset symbols open their
CoinMarketCap currency links in a new tab.
See [the 1.5.4 release notes](docs/RELEASE_1.5.4.md) for included features and
publication status, and [the alert notes](docs/PRICE_ALERTS.md) for behavior and
earlier QA evidence. Store approval and public availability are not yet confirmed.

## Base version

**Public Source Code for Transparency — All Rights Reserved.**
Copyright 2026 VJMChatGPT (ZMetrics). No general permission to reuse, modify,
redistribute or commercialize project-owned source is granted. Third-party fonts
retain SIL OFL 1.1; see COPYRIGHT.txt and THIRD_PARTY_NOTICES.md.

The public-source repository inspected during preparation contains 1.4.8, which
already included Smart Market Radar. The 1.5.0 base adds a synced favorite, native
price badge/full quote tooltip, background freshness handling and provider/legal
transparency. See CHANGELOG.md. Chrome 120+; Manifest V3.

## Build and test

Use Node.js 24. No npm install or private configuration is required.

```powershell
npm run check
npm test
npm run package
npm run verify
```

Builds refuse existing output directories. Use a fresh clone/directory for each
validation, or an explicit fresh external output through exported build functions.
For a public-source export, also run `npm run check:source` there to reject any
unexpected source files. Export with `npm run export:source -- <fresh-directory>`.
The ZIP contains only the explicit production allowlist. No source transformations,
AI stripping, backend, web code or secret inputs are involved.

For local installation, load `dist/extension` unpacked at chrome://extensions.
Review and accept the compact bundled terms notice on first use. Legal links and
a small CoinGecko credit are available in Options / About. In Options, use a star to select
or remove a favorite. Pin the extension to see the native price badge. Radar and
normal prices remain usable with no favorite. Native alarms can be delayed by
sleep/suspension; always check the tooltip's last quote timestamp.

See docs/RELEASING.md for source/package correspondence and publication boundaries.
The owner authorized this source review branch ahead of Store release. Source
publication does not establish Chrome Web Store submission, approval or delivery.
