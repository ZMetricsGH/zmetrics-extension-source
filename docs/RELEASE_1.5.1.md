# ZMetrics 1.5.1 release candidate

Prepared October 31, 2026 at the owner's request to combine the finished extension
work in version 1.5.1. Based on validated 1.5.0 candidate c752805 and Price Alerts
15caf62. This is not a claim of Chrome Web Store submission, approval or delivery.

## Included features

Compared with the inspected public-source version 1.4.8:

- Favorite asset: select a star in Options; pin ZMetrics to see its abbreviated
  quote in the native toolbar badge. Tooltip includes full price, currency and
  provider time. Background refresh, expiry, stale/error clearing and session
  recovery are included from the validated 1.5.0 work.
- Price Alerts: bell and Options tab, up to ten active alerts, fixed USD/EUR,
  both threshold directions, edit/pause/reactivate/delete, device-local storage
  and native Chrome notifications. Baseline first, one-shot crossing evaluation
  and persisted delivery markers prevent ordinary replay across restarts.
- Shared requests/cache, grouping by quote currency, fresh provider-time guards
  and persisted HTTP429 retry deadlines. Checks run approximately every five
  minutes while Chrome runs; startup, open views and favorite expiry can also
  supply observations. No continuous-monitoring or instant-delivery promise.
- Compact first-use terms acceptance, local fonts and legal pages, stable popup
  width and minimal Options/About attribution from the validated 1.5.0 candidate.

Retained features already in 1.4.8: Smart Market Radar, custom watchlist/search,
add/hide/remove/reorder, USD/EUR, floating window, Ctrl+Shift+Z on Windows/Linux
and Command+Shift+Z on macOS. Do not advertise these as newly invented in 1.5.1.

Excluded: Gemini/AI prototypes, extension telemetry, accounts, backend changes,
unrelated website features and video edits. Existing experimental branches and
the original 1.5.0 ZIP are preserved.

## Package and version

Manifest and package versions: 1.5.1. MV3, minimum Chrome 120. Permission allowlist:
`storage`, `alarms`, `notifications`; CoinGecko API host only. No tabs/history or
content-script permission is added. The terms document family stays 1.5; that
local acceptance key is a terms revision, not the extension version.

Package name: `zmetrics-1.5.1-chrome-web-store.zip`. Its release metadata remains
`unpublished-candidate` until actual Store approval/delivery is verified. Build
output refuses overwrites. Exact payload allowlist: 26 files, copied verbatim.
Local extension-only source export includes tests, notices and release procedure;
it excludes the website, backend, research, QA profiles and credentials.

## Validation

Run `npm run check`, `npm test`, package and verification in the release worktree
and a fresh extension-only export. Build a second clean export independently and
compare ZIP bytes/SHA-256. Extract the exact ZIP and independently check version,
permissions, paths, duplicate entries, CRCs and source/payload hashes.

Earlier Price Alerts evidence is in PRICE_ALERTS.md: 154 tests and real Chrome
checks of CRUD, crossings, notification API acceptance, the natural five-minute
alarm, native popup dimensions and restart persistence. This historical evidence
is not represented as a rerun of the exact 1.5.1 ZIP.

The browser automation tool stopped this preparation turn because it could not
verify the Windows Chrome URL confidently. No further browser/desktop operation
was attempted after that stop. Exact-1.5.1 browser QA and Store operations remain
pending rather than bypassing that access restriction.

Remaining native checks before public release: actual Windows/macOS toast and
click, disabled notifications, active-alert full browser restart, unattended
worker wake/sleep/resume, and Store-installed upgrade/permission approval. No
claim of continuous live-market QA or guaranteed notification delivery is made.

## Store and website preparation

Existing Store item: `ipihfpalipjpdoboegoemfhfldcpdeke`. Keep that item so users
receive an update rather than installing a separate extension.

Permission justifications ready for the publisher dashboard:

- storage: saves watchlist/favorite preferences and device-local alert definitions,
  baselines, check state and one-shot delivery markers.
- alarms: refreshes the optional favorite and checks active alerts approximately
  every five minutes while Chrome is running, including with views closed.
- notifications: displays a native notification after a user-created alert's
  locally observed price crossing; clicking opens the extension's alert interface.
- CoinGecko host: obtains selected asset prices/search results. Alert targets,
  conditions and notification state are not sent to the provider or ZMetrics.

New alarm/notification permissions compared with 1.4.8 may require user approval
on update. Do not promise a silent update. Review actual dashboard Privacy
practices against privacy.html, including provider request metadata; do not claim
that no data leaves the device. No new external notification or tracking service.

Website policy paragraph to add while preserving all current production content:

> Optional Price Alerts store asset IDs, target prices, fixed USD/EUR currencies,
> conditions, observed baseline prices, statuses and notification delivery state
> locally on your device, not Chrome Sync. Active alerts fetch asset IDs and
> currencies from CoinGecko about every five minutes while Chrome is running.
> Targets and alert state are not sent to ZMetrics or CoinGecko. Chrome and the
> operating system display the asset, target and observed price according to your
> notification and lock-screen settings. Manage, pause or delete alerts in
> Options. This feature adds no accounts, usage tracking, server-side monitoring
> or additional third-party provider. Periodic checks may miss brief threshold
> touches, and sleep, network/provider limits or notification settings can delay
> or prevent an alert.

The version-specific bundled privacy page already includes the full disclosure.
The live website policy still needs verification/update before Store submission.
Do not deploy the entire historical release branch over newer website production.
Vercel Git deployment is disabled for this release branch in both configurations.

Suggested Store update text:

> New: favorite-price toolbar badge and local Price Alerts. Choose your asset,
> USD/EUR target and direction, then receive a Chrome notification after an
> observed crossing. Alerts check periodically while Chrome runs and are saved
> on your device. Includes background freshness handling, shared requests and a
> compact Options interface. Existing Radar, watchlist and floating window remain.

## Publication and video

The owner has explicitly authorized updating the public extension-only repository
to this 1.5.1 candidate before the official Store release. This supersedes the
earlier source-publication hold; it does not establish Store submission or approval.
The public source contains the same 26 production files as the local candidate
used in the English promotional video. Private repository history, website,
backend, recordings and browser profiles are excluded.

Complete the native
checks and policy reconciliation, upload this verified ZIP to the existing item,
review and submit through the publisher account. If approval is required, wait
for it and verify delivery before announcing public availability.

The public source may be inspected and built ahead of Store availability. Preserve
the package checksums for the official upload and compare the signed delivered
payload after approval. Source publication alone is not evidence that Store users
already have 1.5.1. No research/private repository history is pushed to the public
source repository; its previous 1.4.8 snapshot remains in its Git history.

During promotional capture, the unmodified 1.5.1 candidate displayed an actual
Windows/Chrome toast over a Wikipedia browsing page with the extension popup
closed. The provider boundary supplied synthetic example prices; the alert engine
and native notification were real. This adds evidence for toast appearance on
Windows, not for live-market delivery, macOS, notification clicks or Store upgrade.

For the promotional video, use version 1.5.1 and real product recordings. Favorite
selection and toolbar price form one scene; watchlist adding is a separate scene.
Price Alerts may use "Set a price. Get notified." with a legible periodic-check
disclosure. Do not label 1.5.1 as available until the Store version is confirmed.
No video composition is modified by this release-preparation change.
