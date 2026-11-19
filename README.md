# ZMetrics v1.5.1 — Public Source Code for Transparency

## Release candidate

This is the 1.5.1 source candidate, combining the validated 1.5.0 work and
local, device-only Price Alerts. Use the header bell, or Options > Price alerts,
to create up to ten active USD/EUR alerts. Checks run approximately every five
minutes while Chrome runs and can miss brief between-check movements.
See [the 1.5.1 release notes](docs/RELEASE_1.5.1.md) for included features and
publication status, and [the alert notes](docs/PRICE_ALERTS.md) for behavior and
earlier QA evidence. This source snapshot matches the extension used in the English
1.5.1 promotional video, including its real native Chrome notification. Source
publication does not establish Chrome Web Store submission, approval or delivery.
Check the [official Store listing](https://chromewebstore.google.com/detail/zmetrics/ipihfpalipjpdoboegoemfhfldcpdeke)
for the currently installable version.

Public repository: [ZMetricsGH/zmetrics-extension-source](https://github.com/ZMetricsGH/zmetrics-extension-source).
The current owner account is ZMetricsGH; earlier copyright notices retain the
owner's former GitHub name, VJMChatGPT.

## Base version

**Public Source Code for Transparency — All Rights Reserved.**
Copyright 2026 VJMChatGPT (ZMetrics). No general permission to reuse, modify,
redistribute or commercialize project-owned source is granted. Third-party fonts
retain SIL OFL 1.1; see COPYRIGHT.txt and THIRD_PARTY_NOTICES.md.

The previous public-source snapshot contained 1.4.8, which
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
The owner has authorized publishing this extension-only source before the Store
release. The production package contains 26 files copied verbatim from this tree;
the website, backend, private history and video recordings are excluded. No Store
submission or approval is claimed.
