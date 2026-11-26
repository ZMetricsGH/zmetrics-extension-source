# Seven-day price sparklines — private integration candidate

Baseline: `eee99cd0a4289e109f7eaee5abca52b820d2ad5b`, the clean 1.5.1
candidate containing Favorite Price, Smart Market Radar and Price Alerts.
Work is isolated on `codex/7-day-sparklines` in the private extension repository.
The experimental root checkout and all existing feature/release worktrees are
preserved. Manifest/package remain 1.5.1. No existing release ZIP is overwritten.

## Provider contract and currency

[CoinGecko markets reference](https://docs.coingecko.com/reference/coins-markets)
documents `sparkline=true` and `sparkline_in_7d.price`. The existing worker adds
that flag to its batched market request; no per-asset endpoint, polling schedule,
permission, dependency or persistent history store is introduced. The 55-second
memory cache, in-flight coalescing, benchmark inclusion, retry/backoff and
currency/selection race guards are retained.

Live inspection on 2026-11-15 returned 168 chronological samples per asset.
USD and EUR queries returned identical historical arrays, while current prices
changed currency (BTC: USD 65494 / EUR 59416; history endpoints identical:
75848.98452402532 and 65072.58610697661). Therefore both views explicitly label
the chart `7d · USD`, including in EUR mode. Do not relabel it EUR or append the
current EUR quote to this history. Its color/accessible percentage compare the
first and last historical samples, independently of the current/24-hour quote.
Provider history has no timestamps: the UI describes available provider samples,
not guaranteed hourly coverage or an exact seven-day return for newly listed coins.

## Rendering and defensive behavior

Native SVG, 62 × 26 CSS px, one path, no animation/axes/decorations. All provider
points are retained; rounded joins/caps soften the line without interpolating
new prices or overshooting extrema. Flat histories are centered and neutral.
Negative, nonnumeric and nonfinite samples become gaps at their original x
positions. Missing endpoints, fewer than two points, oversized arrays (>2048)
or no drawable adjacent points show an accessible unavailable dash. Valid zero,
subnormal and extreme finite prices are supported. No provider strings enter
SVG markup; only fixed labels and finite numerical coordinates are inserted.

Geometry is memoized by normalized history array with a WeakMap. Repeated UI
updates with identical table data preserve existing DOM. A fixed chart cell
keeps valid/missing charts from changing row dimensions. Standard popup rows
remain 42px. At narrow viewport/container widths, market cap is hidden first;
then charts are hidden on very narrow views. Price, symbol and 24-hour movement
remain available. Container queries also account for vertical scrollbar width.

## Executed validation

- `npm run check`: syntax, credential scan, manifest/CSP/import/inventory checks.
- `npm test`: 160 passed, zero failures. Includes extraction, gaps, invalid
  history, sign/flat normalization, XSS-shaped input, default/custom assets,
  USD/EUR separation, covering-cache reuse, in-flight deduplication, performance,
  both real UI modules, Radar, favorites and alerts. Existing packaging tests
  also verify deterministic isolated ZIP builds; temporary test ZIPs are not
  release artifacts.
- `npm run build`: production inventory updated to 27 files including
  `sparkline.js`; version remains 1.5.1. A fresh output is used for each build.
- `git diff --check`: passed. No standalone lint/typecheck scripts exist in this
  dependency-free JavaScript extension; the project's check script validates JS
  syntax and production constraints. No TypeScript or ESLint success is claimed.
- Real installed Google Chrome, headed isolated persistent profile, actual
  unpacked MV3 extension and live CoinGecko responses. No provider interception
  was used for the market screenshots. Native action popup opened through
  `chrome.action.openPopup`, inspected/captured through its own CDP target:
  viewport 384 × 352, document scroll width 384, four real charts, 42px rows.
- Real floating Chrome popup window: six assets, custom LINK/USDT, BTC favorite,
  EUR prices, positive and negative USD charts. All six coin images decoded.
  Favorite toolbar badge returned `59K`. Covering worker cache RPCs returned the
  same snapshot ordering stamp (4.4ms for both calls during the measured run).
- Responsive browser assertions at 384/360/320/280/240px: no document or row
  horizontal overflow; expected column visibility. Reusable CLI fixture:
  `scripts/sparkline-browser-qa.js` (pass its contents to Playwright CLI run-code
  on an accepted extension window.html in a disposable profile). Performance
  fixture uses synthetic values only to benchmark computation, not UI market data.
- Real UI regression: created BTC USD 1000000 alert, observed saved/active state
  and baseline check, then paused it successfully in the disposable QA profile.
  Live prices refreshed during QA. Existing one-shot crossings, background
  timers/restart guards and notification commands passed automated regressions.

Local ignored evidence: `output/playwright/native-popup.png`,
`floating-window.png`, `floating-narrow.png`, browser snapshots/profile and
native-target capture helper. No profile, screenshot or local artifact is added
to the extension payload or private source commits.

## Impact and remaining release gates

Six-asset live response: 4795 bytes without history / 23545 with history
(uncompressed JSON, +18750 bytes, about 3.1KB per asset). Same number of calls;
background-only market batches also carry histories to preserve shared-cache
semantics. No separate history refresh loop. Response size depends on assets.
Normalized data retains only the needed arrays, not full provider responses.

Measured 250 × 168-point charts: Node 27.3ms initial / 0.05ms cached; Chrome
21–27ms initial / 0.1ms cached. Typical six-row work is much smaller. Cache still
has its existing eight-entry bound, and histories have a defensive sample limit.

No full browser restart, OS toast, macOS, Store-installed upgrade, unattended
sleep/resume or prolonged rate-limit endurance test was rerun for this feature.
The checks above do not establish those release properties. The USD-history
label is intentional provider behavior, not an unresolved conversion bug.

Recommendation: GO for owner-reviewed integration into the next extension
candidate. Public release remains gated by the normal native/upgrade checks and
explicit approval. No merge, Store upload, public source push, website/backend
deployment or production version bump is part of this task.
