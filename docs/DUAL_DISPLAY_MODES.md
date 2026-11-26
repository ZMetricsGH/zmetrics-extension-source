# Dual display modes — private integration candidate

Status: implementation available for private review; **NO-GO for unconditional integration or release** until the cold-start shortcut exception below is accepted or resolved and native shortcut QA is completed. No merge or publication is authorized by this report.

## Isolation and baseline

- Stable baseline: `eee99cd0a4289e109f7eaee5abca52b820d2ad5b`, the committed 1.5.1 candidate.
- Branch: `codex/dual-display-modes`.
- Worktree: `C:/Users/Marc/.codex/worktrees/dual-display-modes/zmetrics-extension-main`.
- Verified private GitHub repository: `ZMetricsGH/zmetrics-extension`. Existing remotes were not changed.
- The experimental root, the 1.5.1 release worktree, and `codex/7-day-sparklines` were inspected read-only. Their pending work was not copied, merged, cherry-picked, reset, or edited.
- Manifest/package remain 1.5.1; Chrome minimum remains 120. No validated ZIP, website, backend, public repository, or Web Store submission was modified.

## Experience and ownership

The header has one accessible button: **Dock to side panel** in the floating window, **Open floating window** in the native panel. The action popup remains unchanged. Chrome controls the native panel position; the extension does not force right or left.

Both presentations load the same `window.html`, `popup.js`, styles, alerts, Radar, and market-data services. `display-mode-ui.js` owns surface detection, the button, local notices, and transfer of the current Options/Alerts section, Radar expansion and scroll position. Saved watchlist, order, currency, favorites and alert records stay in their existing stores. Unsaved form edits are not transferred.

`display-modes.js` owns window discovery, the local display preference, temporary session state, single-flight transitions, shortcut behavior, and notification navigation. It does not fetch quotes or add a polling loop. The small `popup.js` integration skips hidden-view polls and refreshes on visibility return through the existing shared worker cache. Alert and favorite background alarms remain independent.

The source is never closed before the destination API succeeds and preference persistence succeeds. A preference-write failure rolls back a newly opened destination. API failures leave the source available with an inline status. Overlapping operations are rejected, rather than queued after their activation expires. Notifications continue to open the existing Alerts view in a floating window without changing the preferred display mode.

Preference: local `zmetrics_display_mode_v1`, default `floating`. Window IDs, document-to-window mappings and panel visibility use `storage.session`. Chrome can retain hidden panel documents, so document existence alone is not treated as visibility. Native events, when available, and UI visibility messages update temporary state. A local document identity works around panel `MessageSender.documentId` being absent and `runtime.getContexts()` reporting panel `windowId: -1`; no tabs/history permission is requested.

## Compatibility and the remaining exception

Official reference: https://developer.chrome.com/docs/extensions/reference/api/sidePanel

- `sidePanel.open()` requires a real user action. The header sends its request before any asynchronous work; the worker opens the panel before storage or discovery awaits.
- A warm shortcut invokes `open()` in its original event stack, then resolves toggle/cleanup work. It reopens a new document after a manual close instead of mistaking stale document IDs for an open panel.
- **Cold-start exception:** if the shortcut arrives before asynchronous preference hydration finishes, the worker cannot synchronously know the persisted mode and retain Chrome's activation. It opens/reuses a floating window with a short notice, retaining the saved panel preference. The user can click Dock. This is an explicit deviation from the requested guarantee that every first shortcut after restart directly opens the preferred side panel. It must not be represented as complete compliance.
- A rejected shortcut panel opening similarly falls back to an accessible floating window without overwriting the panel preference.
- Chrome 141+ uses feature-detected native `close({windowId})`. `onOpened` (141+) and `onClosed` (142+) are optional, not assumed.
- Chrome 120–140 closes by disabling and immediately re-enabling the extension's global panel after the floating destination exists. This closes ZMetrics panels in all normal windows. It does not disable other extensions. If restoration fails, the floating destination remains available, but panel availability needs review/retry.
- Shortcut toggling is per normal browser window; deliberately opening a panel in another browser window can produce one per window. Switching to Floating closes all discovered ZMetrics panels. Modern docking closes panels in other windows; legacy docking leaves deliberately opened panels in other windows because its only close fallback is global.
- The manifest uses plain `window.html`, not a URL with a query. Chrome 120 checks `default_path` as an actual file path. The shared UI detects its actual context and adds its identity after loading.

## Integration with columns/sparklines (not performed)

Apply only completed commits during a later controlled integration. Do not take the concurrent branch's working files.

- `manifest.json`: union the new `sidePanel` permission and global `side_panel` entry with the other branch's intentional edits. Retain action popup, host permissions, minimum Chrome 120, and release-version policy.
- `background.js`: keep the display-controller import/adapter and replacement of old floating-window handlers. Preserve the other branch's completed market-service changes separately.
- `window.html`: retain the single mode button, inline status, viewport metadata, stylesheet and module hooks when integrating new columns. No table markup was changed here.
- `popup.js`: preserve the captured-document visibility guard around the existing poll and the visibility-return refresh. This is the only tracker-controller integration; it does not depend on table fields.
- `styles.css` is untouched. `display-mode.css` owns panel layout. Under 330px container width the current cells become readable cards. New volume/sparkline cells and reordered/hidden columns need explicit narrow-card label, order, overflow and layout QA. Their combined behavior has not been tested or claimed.
- `scripts/release-files.js`, its validators, `package.json`, `.gitattributes` and build tests must include the union of approved runtime/test files and the correct inventory count. Never copy an earlier ZIP over a validated artifact.

## Reusable QA workflow

Use an isolated Chrome for Testing profile only. The files under `dev/dual-display-*-qa.js` run with `playwright-cli run-code --filename`. The browser setup fixture uses the DevTools Extensions domain on modern Chrome; Chrome 120 must be launched with `--load-extension=<isolated worktree>` and without Playwright's default `--disable-extensions` flag. Keep viewport null for native surfaces. Change the explicit extension path only when deliberately testing another isolated candidate.

Setup uses controlled HTTP market responses at the actual worker network boundary. Screenshot prices are synthetic QA values, not live market claims. Browser tooling, profiles, logs and screenshots stay under ignored `output/playwright`; no testing bridge or fixture is included in the extension payload.

The command fixture temporarily obtains the actual controller through the debugger and invokes it from genuine extension clicks, preserving Chrome activation. It verifies the controller path and API behavior; it is **not** a physical OS shortcut test. Do not describe synthetic DevTools `Runtime.evaluate(userGesture:true)` in a worker as equivalent: Chrome rejects even a direct side-panel open through that route.

For worker restart, prove `ServiceWorker.stopWorker` reaches stopped and that a heap marker disappears after message wake. A retained DevTools Worker wrapper alone does not prove a worker stayed alive. Preserve byte line endings when editing this checkout: reviewed source exports intentionally use `-text` attributes.

Executed results and remaining gates: [DUAL_DISPLAY_QA.md](DUAL_DISPLAY_QA.md). The concurrent `codex/customizable-price-columns` worktree also requires a later controlled integration.
