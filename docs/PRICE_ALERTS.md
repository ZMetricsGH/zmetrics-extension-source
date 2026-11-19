# Price Alerts - implementation and historical validation

Current release preparation: see `RELEASE_1.5.1.md`. The version is now 1.5.1 in
the release branch at the owner's request. The unchanged-version/private-package
statements below describe the earlier Price Alerts development snapshot and its
executed evidence, not the 1.5.1 artifact. The owner has since authorized public
1.5.1 source publication before the Store release; the earlier hold below is
historical. Store availability is not confirmed. Real Windows toast appearance
was subsequently recorded for the English 1.5.1 promotional video using synthetic
provider example prices and the unmodified extension. See RELEASE_1.5.1.md.

Base: private validated 1.5.0 candidate `c75280539ec5313563546041c1b182c07b4b6db3`.
Production manifest/package versions remain 1.5.0. This branch is NOT a released
version. Its builds must not be uploaded to the Store under the existing version.
The original validated ZIP and the public source repository are not modified.
Vercel Git deployment is disabled for `codex/price-alerts` in both configurations.

## Contract

- At most ten active alerts, with USD/EUR fixed separately for each definition.
- Worker-owned local-device storage, not Sync. UI sends validated commands only.
- First fresh observation establishes a baseline. Creation, edits, reactivation,
  browser-session restoration, failed checks and long gaps never manufacture a
  crossing from an already-satisfied condition.
- Evaluate only finite nonnegative prices with explicit fresh provider timestamps
  and strictly newer provider/request ordering. Never interpret a missing quote as
  zero. Provider responses are shared with the existing favorite and open views.
- A crossing is durably marked Triggered before any native notification attempt.
  A durable attempted marker precedes the OS call. This chooses at-most-once
  delivery attempts: a crash between that marker and the OS call can lose a
  notification, but cannot cause a replay after restart. No claim of an atomic
  transaction between Chrome storage and the operating system is made.
- Native notification restrictions, offline periods, API limits and sleep can
  prevent delivery or observation. Monitoring is approximate, about every five
  minutes while Chrome runs. Brief between-check threshold touches may be missed.
- Hiding a watchlist asset does not stop alerts. Removing it pauses affected
  alerts without deleting history. Reactivation requires a supported asset.
- No accounts, backend, telemetry, tracking or remote executable code.

## Interface and implementation

The header bell opens Options > Price alerts. The Watchlist tab retains the
existing settings. An asset selector, direction, fixed USD/EUR currency and exact
target create an active alert. Rows provide Edit, Pause/Reactivate and Delete.
Editing preserves Active/Paused/Triggered status but clears the baseline and old
delivery details; a Triggered/Paused alert still needs manual Reactivate. The
How alerts work disclosure explains baseline and sampling limitations. Very small
values retain their digits; extreme values use explicit scientific notation.
Targets that would silently round to another representable value are rejected.

`price-alerts.js` owns validation, transitions, storage and notifications in the
worker. `price-alerts-ui.js` sends commands and renders DOM text, never HTML from
provider strings. `background.js` unions same-currency IDs for alerts, favorite
and views before using the existing in-flight/cache service. The market service
retains the raw provider timestamp separately from the existing display clamp.
It rejects network retries during HTTP429 Retry-After, including forced refresh;
the worker persists the retry deadline locally before returning the failure.

Chrome local storage contains alert definitions, baseline/order, state/check
metadata and notification markers. Session storage contains a browser-session
boolean; it survives worker suspension. Browser restarts reset active baselines.
The alert alarm is created/recreated only for active alerts with accepted terms,
and removed when none remain. Favorites keep their existing independent schedule.

## Chrome Web Store disclosure preparation

This is a PRIVATE development build. Manifest/package remain 1.5.0 deliberately.
The feature package is named `zmetrics-1.5.0-price-alerts-private.zip`, marked
`private-feature-test-only`. Do not upload this artifact as the 1.5.0 release.

Permission justification for the next approved release:

- `notifications` (new): displays native notifications for user-created price
  alerts after a locally observed crossing; click opens extension alert settings.
- `storage` (existing): saves local alert targets/state and existing preferences.
- `alarms` (existing): approximate five-minute monitoring while Chrome runs.
- CoinGecko host (unchanged): fetches selected asset IDs and quote currencies.
  No additional host, tabs/history/content-script or unlimitedStorage permission.

Suggested single-purpose extension wording: "Track cryptocurrency prices and
watchlist movements in Chrome, with an optional favorite-price badge and local
price alerts." Notifications are optional to use but declared in the manifest;
Chrome may show a new permission prompt or disable an existing install pending
approval during an eventual Store update. Test that upgrade before release.

Website policy update to prepare as a SEPARATE approved website change:

> Optional Price Alerts store asset IDs, target prices, fixed currencies,
> conditions, observed baseline prices, statuses and notification delivery state
> locally on your device, not Chrome Sync. Alerts fetch asset IDs and currencies
> from CoinGecko about every five minutes while Chrome runs. Targets and alert
> state are not sent to ZMetrics or CoinGecko. Chrome/OS native notifications may
> show the asset, target and observed price according to your notification and
> lock-screen settings. Delete or pause alerts in Options. No accounts, usage
> tracking, server-side monitoring or additional third-party service is introduced.

The bundled privacy page and PRIVACY.md cover these details. No website file has
been changed. Review the Store Privacy practices declarations against the final
provider-request disclosures; do not claim that all data stays on device because
asset IDs, currencies and normal network metadata still reach CoinGecko. There
are no user profiles, cookies or session identifiers for this feature.

## Reproduce local validation

Use Node 24, with no extension dependencies to install:

```
npm run check
npm test
npm run package
npm run verify
```

Build output is immutable. If dist/extension exists, use a fresh output sibling
via the exported `packageRelease({ output: absoluteFreshDirectory })` function
instead of deleting or overwriting earlier artifacts. Load that extension folder
unpacked into a disposable Chrome profile, accept terms and open the bell.

`dev/price-alerts-browser-qa.js` is a playwright-cli run-code fixture for an
isolated Chrome profile with unsafe extension debugging enabled. Adjust only its
local extensionPath, load the branch/build, then run the fixture. It intercepts
CoinGecko at the worker's network boundary, not extension logic, and uses real
Chrome runtime, storage, notifications, windows and alarms APIs. No personal
profile, credentials or user market data is used.

## Release boundary

No Store submission, main merge, website deploy or public-source update is
authorized by this feature implementation. Preparing a release additionally
requires user approval, a new production version, reconciled website policy and
Store declarations, and final native-notification/upgrade QA.

## Executed evidence - October 31, 2026

- Node 24.13.1 on Windows: `npm run check` passed (57 source / 26 payload files).
  `npm test`: 154 passed, zero failures/skips. Includes the original 122 tests and
  new engine/controller/worker integration tests for both directions, exact target
  equality, precision, ten-active limit/concurrent writers, CRUD, independent quote
  currencies, grouped queries, stale/missing/future/duplicate/out-of-order quotes,
  invalid targets, changed assets, terms, storage failures, cooldown persistence,
  browser/session and worker restoration, and crash windows around native delivery.
- A corrupt alert schema is preserved and disables alert processing without
  disabling the existing market tracker. Invalid market request shapes remain
  rejected before merging the alert/favorite asset sets.
- Real Chrome for Testing 155.0.8059.84, disposable persistent profile: first-use
  acceptance, create/edit/delete/pause/reactivate, USD >= and EUR <= crossings,
  tiny XRP target `$0.00000002 USD`, shared view/favorite/alert query and alert
  deep link in the floating view all passed. Chrome APIs and clocks were real;
  public market-shaped synthetic quotes were intercepted at the worker network
  boundary. No real user data, accounts or credentials were involved.
- Native `notifications.create` succeeded and `notifications.getAll` returned the
  matching notification ID. Delivery persisted as `shown`. This proves acceptance
  by Chrome, NOT that a Windows toast was seen by a person.
- An actual, unmodified five-minute `zmetrics:alerts-check` alarm fired with both
  extension views closed and with no favorite selected. Scheduled time:
  1793476170479.642; observed event: 1793476170482 (epoch milliseconds). It fetched
  `bitcoin,ripple` and advanced the alert baseline. No simulated clock, direct
  controller invocation or shortened alarm was used for this observation.
- Native `ServiceWorker.stopWorker` plus an extension-message wake cleared a
  deliberately set worker-global sentinel while preserving the Triggered alert
  and delivery marker. Chrome 155 can retain the same Playwright Worker wrapper;
  wrapper identity/close events are not used as proof of a runtime restart.
- Reopening the same isolated Chrome profile preserved the Triggered alert and
  its delivery ID/status without replay. Active rebaselining on browser restart
  is covered automatically; a full native active-alert browser-restart check
  remains in the manual list below.
- A true native action popup (not just popup.html in a tab) was opened with the
  Extensions debugging API. Captured dimensions: width 399, viewport height 600,
  document scroll width 384; no horizontal overflow. Bell: 26px, round radius
  999px. Alert panel and saved row were visible. The panel scrolls vertically
  within Chrome's native popup-height limit. The resulting screenshot was read
  visually after capture; the bell matches the existing header controls.
- Local artifacts: `output/playwright/price-alerts-options.png`,
  `price-alerts-native-popup.png`, `native-popup-results.json`,
  `final-node-tests.txt` (same directory). These are ignored QA artifacts, not
  part of the extension payload or public source.
- The original validated release ZIP retains SHA-256
  `af543fcd58af3f906f545e343b93058b872bbddd0c552cef0e230f026520aae3`.
  Version fields remain 1.5.0. The public source repository is untouched.

### Still manual / not claimed as executed

- Windows/macOS toast appearance, lock-screen behavior, clicking the actual OS
  notification, disabled system notifications and Do Not Disturb. Notification
  routing is covered by worker tests and the real `window.html#alerts` UI check.
- Active-alert full browser close/reopen, long sleep/resume and genuinely
  unattended worker suspension/wake without an attached debugger. Native alarms
  were observed with views closed, but CDP attachment can keep a worker alive.
- Store-installed upgrade/permission approval, platform-specific notification
  settings and macOS/Linux UI. No Store upload was made.
- The new alert flow was not tested against continuously live market changes;
  deterministic provider fixtures are intentional for reproducible crossings.

### Recommendation

GO for preparing a private next-release candidate. NO-GO for public publication
until the remaining native/upgrade checks are completed, the user approves, a
new production version is chosen and website policy/Store disclosures are
reconciled. Approximate sampling and at-most-once notification attempts are
product limitations, not a continuous or guaranteed financial alert service.

Chrome references: [alarms](https://developer.chrome.com/docs/extensions/reference/api/alarms),
[notifications](https://developer.chrome.com/docs/extensions/reference/api/notifications),
[storage](https://developer.chrome.com/docs/extensions/reference/api/storage).
