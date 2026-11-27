# Customizable price columns — private integration candidate

Based directly on completed sparkline commit
`e7e9949f6a75055b37f61811d4bf0f4516aca2b9`, on private branch
`codex/customizable-price-columns`. The sparkline commit is an ancestor, not
reimplemented or cherry-picked. Existing worktrees, unrelated development,
release ZIPs, public source and production version 1.5.1 are preserved.

## UX and persistence

One subtle Columns button in the prices view opens a native nonmodal popover.
It contains the five metrics, visibility checkboxes, drag handles and Reset to
default. The grip is the only reorder activator. Escape and outside click use
Chrome's native light dismissal. Choices save automatically through Chrome Sync
under a single versioned `priceColumns` key; other preference fields are untouched.
The list is vertical; its order maps directly to horizontal table columns.

### Full-row dragging, 27 November 2026

The old implementation made the grip itself HTML-draggable, so Chrome's default
drag preview contained only that element. Pointer Events now lift the original
row, including its checkbox and label, into a fixed position inside the popover.
A same-sized placeholder marks the destination, neighboring rows animate into
place, and the row settles after release. No drag library or dependency is added.

Only the grip accepts drag gestures. It has a 30 by 32px hit target, pointer
capture and touch-action suppression. Mouse and trackpad use mouse pointer
events, and touch uses the same controller. A small movement threshold avoids
accidental lifting. The list automatically scrolls near its edges. Keyboard
users can pick up the focused grip with Space or Enter, move the placeholder
with arrow keys, and drop with Space or Enter. Escape cancels. Reduced-motion
preferences suppress settling and neighbor animations.

Drops save immediately through the existing Sync path. Cancellation, panel
closure and external column updates clean up the temporary drag state without
writing an order. Failed saves restore the previous configuration.

The updated controller and shared-view tests cover full-row movement,
insertion positions, visibility independence, cancellation, save rollback,
external updates, reopening and reset. The browser fixture additionally checks
real mouse input, CDP-emulated touch, automatic scrolling in a constrained list,
table headers and cells, and synchronization with a real floating popup window.
Native Chrome side-panel dragging was also checked through its CDP target.
Order and visibility survived a full restart of the isolated Chromium 148 profile.
The final automated suite passes 189 tests; source validation and diff checks pass.
Browser checks use deterministic market fixtures. Physical touchscreen and
trackpad hardware were not exercised.

Asset is always first and sticky while scrolling. Default remains Asset, Market
Cap, Price, 24h %, 7d Graph, with Volume hidden. Every subset and order is valid,
including Asset alone. Hidden metrics retain their relative positions so showing
them again is predictable. Unknown IDs/duplicates are discarded; missing IDs
are appended to the configuration list; missing/malformed or unknown-version
preferences use defaults. Explicit empty visibility is honored. A save error
rolls back the optimistic change and displays a small retry message.

Table rows retain readable 12px text and a 42px minimum height. Minimum metric
widths are shared by header and rows. The standard default fits the 340px inner
popup width. All six columns need 420px; overflow stays inside a keyboard-focusable
table region with a thin scrollbar and directional hint. Selected metrics are
never silently hidden at responsive breakpoints. Floating windows can grow up
to a 680px panel, allowing every metric to fit comfortably. Popover and settings
do not inherit the table's horizontal overflow.

## Data and efficiency

[CoinGecko markets reference](https://docs.coingecko.com/reference/coins-markets)
includes `total_volume`. It was already normalized as `volume24h` and consumed
by Radar. The new display uses that same field/snapshot and quote currency.
Nonfinite, negative, missing or nonnumeric volume becomes unavailable; genuine
zero displays `$0` or `€0`. Existing compact money formatting is reused.

Live inspection on 2026-11-15 confirmed currency behavior: BTC total_volume
55891685275 USD / 50704601532 EUR and LINK 434220997 USD / 393922684 EUR in the
paired requests. These are captured observations, not fixed expected quotes.
History keeps the existing explicit USD label, including when prices/volume
are EUR, because the provider returns USD sparklines in both quote currencies.

No endpoint, request parameter, polling interval, permission, dependency or API
payload is added beyond the sparkline baseline. Column-only Sync events now
skip background favorite/alert refresh checks, so opening, toggling and ordering
columns cannot trigger market requests. Mixed changes still follow existing
background behavior. Shared caching/deduplication/freshness remain unchanged.

Rendering calls only selected metric formatters; a hidden graph never reads its
history or computes SVG geometry. Table comparison projects only visible metric
values, skipping serialization of hidden history arrays. Normalized provider
history stays in the shared worker cache so another open view can display it
without a separate cache variant or request. Volume cannot be removed from the
shared pipeline when hidden because Radar already needs it.

## Executed checks and evidence

- `npm run check`: JavaScript syntax, credential scan, CSP/import/manifest and
  allowlist validation. No standalone ESLint or TypeScript check exists here.
- `npm test`: 166 passing tests, zero failures. Includes all 32 visibility
  subsets × 120 orders, configuration repair, volume validity/zero/currency,
  default/custom assets, lazy graphs, real popover-controller handlers, drag,
  keyboard alternatives, reset/save failure, Sync, reopen and both UI modules.
  Existing sparkline, cache/deduplication, Radar, favorite, alert-crossing and
  background tests pass. An active-alert worker test confirms column-only Sync
  changes neither fetch nor change its alert state.
- `npm run build`: exact 29-file production payload, same manifest version,
  no additional permissions. Packaging regression tests compare independent
  temporary ZIP builds; they do not overwrite release ZIPs.
- `git diff --check`: passed.
- Headed Google Chrome 157, isolated persistent profile, actual unpacked MV3
  extension and live market data. Native action popup captured via its CDP
  target: width/document 384px, inner table 340px. Default fits; full selection
  scrolls over a 420px table; Asset stays fixed. Minimal selection has no SVG.
- `scripts/columns-browser-qa.js` executed against both the extension page and
  an actual Chrome popup-type floating window. It exercises checkbox changes,
  reload persistence, keyboard move, real HTML5 drag/drop, Escape/outside click,
  EUR data, reset and 240/280/320/384/640px widths. All selected metrics remain
  present, numerical cells fit, Asset stays sticky and the document never has
  horizontal overflow. `scripts/sparkline-browser-qa.js` was updated to honor
  this feature's scrolling policy instead of expecting responsive hiding.
- Real floating window confirmed by `chrome.windows.getCurrent().type ===
  'popup'`, 650px outer width; all metrics, custom LINK volume/history, BTC
  favorite and toolbar badge `59K` observed. The private profile contains five
  assets and EUR quotes in the final customized screenshots.
- Full isolated Chrome close/reopen preserved the custom order/visibility and
  currency. Debug-loaded unpacked extensions need to be reattached with
  `Extensions.loadUnpacked` after restarting this automation profile; no storage
  was reseeded. An existing CoinGecko HTTP429 cooldown initially withheld data.
  After the saved deadline expired, one normal UI refresh recovered all five
  graphs and LINK volume (€396.74M at capture). No cooldown was cleared/bypassed.

Local ignored screenshots: `output/playwright/popup-default.png`,
`popup-columns.png`, `popup-minimal.png`, `popup-custom.png`,
`popup-custom-scrolled.png`, `floating-real-custom.png`, `floating-minimal.png`
and `floating-narrow-scrolled.png`. Browser profiles, CDP capture helpers,
snapshots and images are QA artifacts, excluded from production/source exports.

## Recommendation and limits

GO for review and integration into the next candidate, subject to owner approval.
Chrome Sync across the two views and profile persistence were tested; actual
Google-account sync across separate physical devices was not. macOS, OS toasts,
Store-installed upgrade and prolonged unattended background checks were not
rerun. Existing automated coverage is not a claim that those native release
checks were executed. No merge, publication or deployment is part of this task.
