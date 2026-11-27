# ZMetrics 1.5.3 — combined local candidate

Combines private columns/sparklines commit
`904f4b12521ad611ce579cfd523e7ce9289aa224` (including sparkline ancestor
`e7e9949f6a75055b37f61811d4bf0f4516aca2b9`) and dual-display branch tip
`1f061d6` (implementation `a56429d`). Version 1.5.3 was explicitly requested.
The old feature and release worktrees and their ZIPs are preserved.

Includes dock/undock between Floating and Chrome Side Panel, seven-day USD
sparklines, configurable horizontal columns, volume in the selected currency,
Favorite Price, Smart Market Radar, local Price Alerts and shared market cache.
The toolbar action popup retains its existing compact layout.

Integration uses one shared window.html and tracker. The original side-panel
card reflow is removed: narrow panels use the configured horizontal table,
sticky Asset and scroll hint, preserving chosen columns/order. Column-only Sync
changes still skip background refresh; hidden view polling stays suppressed.
Manifest/package/build metadata are 1.5.3; the payload includes all 32 runtime
files and the sidePanel permission. The terms-family acceptance revision remains
1.5 intentionally; it is not the application version.

## Testing update — November 26, 2026

The cold-start command now reads the saved mode using a fresh Chrome storage
callback initiated by the command, and opens the panel inside that callback.
Chromium restores the extension interaction there; awaiting the unrelated startup
Promise had lost it. Regression tests cover cold panel startup, callback ordering,
read failure and the existing accessible fallback for an actual API rejection.
Chrome 148 confirmed a real extension click reaching the worker, then the native
storage callback successfully opening the real panel. This mechanism check and
the controller regression are not a physical OS shortcut test.

The no-results search text is escaped before HTML rendering. Source export now
canonicalizes junction ancestors as the package builder already did; release
metadata version is checked before opening any ZIP. New regression tests cover
output aliases and path-bearing metadata. SECURITY.md reflects this candidate.

The full updated suite passes 186 tests with zero failures or skips. A fresh
Chrome 148 run confirmed docking and undocking, the shared fresh market snapshot,
four graphs, EUR volume, column visibility/order persistence and narrow widths
280/320/440px without document overflow. The browser fixture now waits for the
native popover to open and for the saved column selection to render, rather than
clicking the still-hidden checkbox before the native toggle event completes.

Physical native keyboard shortcut,
Windows scaling, macOS and Store-installed upgrade checks are not inferred from
automated/controller tests. See the historical [dual-display QA](DUAL_DISPLAY_QA.md).
This task authorizes a combined local review candidate, not public release.

## Combined validation

- `npm run check`: 74 source-export files, 32 runtime payload files, version
  1.5.3; JS syntax, credentials, imports, assets, CSP and permissions validated.
- `npm test`: the full union of display-mode, sparkline, columns, market, Radar,
  favorite, alert and build tests, including a new combined-layout regression.
- Local package generation and `npm run verify` validate the ZIP inventory,
  CRCs, all source/payload SHA-256 values and correspondence to this checkout.
  Package tests also compare two independent source-export builds byte-for-byte.
- `git diff --check`: passed. Newly export-listed files use explicit byte
  preservation; CRLF checkout conversion was normalized where necessary in
  this isolated worktree. Existing feature worktree files were not edited.
- This dependency-free JS project has no separate lint/typecheck scripts;
  no ESLint/TypeScript success is claimed. No live OpenAI calls were made.

Real headed Chrome 157, disposable profile, live CoinGecko data:

- Genuine Floating → Side Panel click opened the actual native panel and closed
  the source floating window. Genuine native-panel undock returned to Floating.
- Both destinations showed 1.5.3, four real seven-day graphs, EUR prices/volume,
  the same custom order (Price, Volume, Graph, 24h, Market Cap) and BTC favorite.
  The native badge was `59K` during the run.
- Before/after market snapshot ordering stamps were identical, proving this
  transition reused the same fresh shared snapshot instead of refetching it.
- Panel viewport checks at 280/320/440px kept all six columns present and 12px
  row text. The document did not overflow horizontally; only the 420px inner
  table scrolled. Asset stayed fixed at the region's left edge.
- The panel's Columns control hid the graph immediately; restoring the selection
  and undocking preserved the chosen order and all four graphs.

Reusable combined fixture: `dev/release153-browser-qa.js`, run through the
Playwright CLI in the disposable accepted profile. Ignored local captures:
`output/playwright/153-floating.png`, `153-panel.png`,
`153-returned-floating.png`. They are real extension surfaces with live quotes,
not a claim of a physical OS accelerator or native display-scaling test.

Recommendation: suitable for local review as the combined 1.5.3 candidate.
Public release remains gated by the physical shortcut check and the normal
native/Store checks. No Store submission, production deployment, public-source
push or merge into main is performed.

## Public source review branch

The owner explicitly authorized publishing this extension-only snapshot on
`codex/release-1.5.3` for review before Store release. This supersedes earlier
source-publication holds for this branch. Public main remains on 1.5.1. The initial
November 26 snapshot's 32 production files matched that day's testing ZIP byte for byte, SHA-256
`eb03f63fd718895dca70191075ea1645775102ad3d335126ede48b76a877a329`. Private repository history and local artifacts are excluded.

The November 27 source update adds full-row column dragging, removes ordering
buttons and preserves visibility, Sync ordering and reset. It passes 189 tests,
source validation and browser checks described in PRICE_COLUMNS.md. This update
changes the source beyond the November 26 testing package.
