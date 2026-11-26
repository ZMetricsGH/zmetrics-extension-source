# Dual display modes — QA and integration decision

Date: 2026-11-15, Europe/Madrid. Private review only.

**Decision: NO-GO for unconditional integration/release.** The shared UI and transitions work on actual Chrome 120 and 148, but a deliberately exercised cold-hydration race falls back to Floating instead of directly opening the saved panel. Native physical shortcut and Windows display-scale QA also remain unverified. This is not full completion of the original production acceptance criteria.

## Source and isolation

- Implementation commit: `a56429d64eb621c66613a3be44767589f241e5cb`.
- Baseline: `eee99cd0a4289e109f7eaee5abca52b820d2ad5b` (committed 1.5.1 candidate).
- Private repository: https://github.com/ZMetricsGH/zmetrics-extension
- Branch: `codex/dual-display-modes`.
- Worktree: `C:/Users/Marc/.codex/worktrees/dual-display-modes/zmetrics-extension-main`.
- Final review payload: this worktree's ignored `dist/dual-display-review`, 29 files, version 1.5.1. No release ZIP was published or overwritten.
- Existing worktrees remained separate. The concurrent sparklines branch advanced independently and a `codex/customizable-price-columns` worktree appeared during this task. Neither was merged or copied. No website/backend/public-source changes or deployment occurred.

Architecture, compatibility details and integration hunks: [DUAL_DISPLAY_MODES.md](DUAL_DISPLAY_MODES.md).

## Automated validation actually executed

| Check | Result |
| --- | --- |
| `npm test` | **168 passed**, 0 failed, 0 skipped |
| `npm run check` | Passed; 62 approved source files, 29 payload files; JS syntax, imports, permissions, CSP and asset checks |
| `npm run build` | Passed into a fresh local output; the final byte-preserving review copy was also built through the same `buildRelease` function into a fresh directory |
| `git diff --check` | Passed after preserving each tracked file's baseline newline convention |
| `npm run lint` | Attempted; this baseline has no `lint` script |
| `npm run typecheck` | Attempted; this JavaScript baseline has no `typecheck` script |

New tests cover first-install default, single-flight commands/switches, native activation call ordering, source preservation on API errors, rollback on failed preference persistence, stale/foreign window IDs, session/preference recovery, panel document-to-window mapping, modern/legacy close strategies, shared manifest/UI wiring, and hidden-view polling suppression with cache reuse on return. Existing market, Radar, badge, alert, onboarding and deterministic build suites also passed. No OpenAI calls were made.

## Actual browser runs

Windows Chrome for Testing **120.0.6099.109** and **148.0.7778.96**, each in a dedicated disposable profile under ignored `output/playwright`. Setup and most UI checks used controlled CoinGecko HTTP responses at the real worker network boundary. Screenshot prices are synthetic QA values, not live quotes.

| Scenario | Executed result / scope |
| --- | --- |
| Floating → native Side Panel | Passed on 120 and 148 using actual header clicks; source floating window closed; saved mode became Side Panel |
| Side Panel → Floating | Passed on 120 and 148; actual existing tracker UI used; modern native close and legacy disable/re-enable strategies exercised |
| Warm command-controller toggle/reopen | Passed on 120 and 148 from genuine extension clicks bridged to the actual worker controller; temporary panel state alternated closed/open correctly |
| 20 overlapping command-controller calls | One operation executed; 19 returned busy; no duplicated floating destination |
| Cold controller hydration | **Exception reproduced on both browsers**: accessible floating fallback and saved panel preference retained. This is a known acceptance gap, not a passing direct-panel launch |
| Full browser restart | Passed on 148: saved Side Panel preference, watchlist order, favorite and stable alert fields/ID remained. Alert armed-time/baseline reset followed the pre-existing browser-restart policy. A provider rate limit was handled without deleting the alert |
| Service worker stop and message wake | Passed on 148: Chrome reported stopped; a heap marker disappeared; saved mode/order/favorite and the same fresh session badge quote were restored; open panel document remained available |
| Multiple normal windows | Passed on 148: undocking and docking targeted the last-used normal window; one visible destination, floating source closed |
| Tab switching and webpage interaction | Passed on 148: the same global panel document remained while switching to a normal data-URL webpage; text input beside the panel worked |
| Native toolbar action popup / badge | Passed on 148 using `Extensions.triggerAction`: 384px popup, 384px scroll width, four rows, no new mode button; badge `96K` from the controlled quote |
| Watchlist, Radar, favorite | Passed on both browsers: Chrome storage updates reflected in reordered rows, favorite star/badge and Radar; Options/Alerts section and Radar expansion transferred between modes |
| Actual alert across both mode changes | Passed on 148: one saved test alert kept the same ID in the panel and the returned floating Alerts view |
| Narrow panel widths | Passed on 120 and 148 at emulated CSS widths 280, 320, 360, 440px; no horizontal overflow; price rows 12px |
| Render scales | Passed on 148 at emulated DPR 1.25 and 1.5 with a 320px CSS viewport; no horizontal overflow; rows remained 12px |
| Unnecessary quote requests during transitions | Fresh setup observed one market request before and after docking. Responsive/Radar/undocking flow also stayed at one request. The feature adds no polling timer, and hidden retained views do not poll |
| API/storage destination failure | Covered by automated injected failures. Actual Chrome gesture rejection was also investigated; existing source stayed accessible. Exhaustive real OS/window failure injection was not performed |

A native closed panel may briefly retain a hidden document. `getContexts().length` alone is therefore not the active-view count. The controller records visibility separately and uses document identity to distinguish reopening from an already-open view.

## Explicitly unverified or limited

- The **physical Ctrl+Shift+Z accelerator** was not injected through Windows. Both native desktop helpers failed to bind the isolated Chrome window (`window ... no longer belongs to Chrome; current owner is Chrome`). The original shortcut identifier and suggested keys are preserved, its registered values were read, and the actual background listener is covered by unit tests. The genuine-click bridge verifies Chrome activation/API behavior but is not an OS shortcut test.
- The first physical shortcut immediately after full browser/worker restart has not been validated end to end. The forced cold race demonstrates why unconditional direct-panel compliance must not be claimed.
- Real Windows 125%/150% display-setting changes, monitor movement, and other OS/platform combinations were not tested. DPR/viewport emulation is separate evidence.
- Chrome 121–140 and 141–147 were not individually installed. The endpoints 120 and 148 and feature-detected branches were tested; legacy multi-window global closing was unit-tested, not exhaustively exercised with two real Chrome 120 windows.
- Sparklines, configurable columns, volume and their combined narrow layouts were not integrated or tested.
- Unsaved alert form edits are not transferred; saved alert records and the functional Alerts section are preserved.

## Local evidence

Folder: `C:/Users/Marc/.codex/worktrees/dual-display-modes/zmetrics-extension-main/output/playwright` (ignored, not pushed).

| Artifact | Meaning |
| --- | --- |
| `floating-window.png` | Actual floating window content, controlled prices |
| `side-panel.png` | Actual native panel content |
| `side-panel-280.png`, `side-panel-320.png`, `side-panel-360.png`, `side-panel-440.png` | Panel responsive states in Chrome 148 |
| `side-panel-120-280.png` through `side-panel-120-440.png` | Responsive Chrome 120 evidence |
| `side-panel-dpr-1.25.png`, `side-panel-dpr-1.5.png` | Emulated render scales |
| `toolbar-popup.png`, `toolbar-results.json` | Native action popup and badge |
| `browser-review-final.log`, `browser-120-final.log` | Native docking checks |
| `command-final.log`, `command-120-final.log` | Real-activation controller checks and cold exception |
| `responsive-results.json`, `responsive-results-120.json`, `scale-results.json` | Measured widths, overflow, row font and scale |
| `lifecycle-qa.log`, `restart-before.log`, `restart-after.log` | Worker and browser restart evidence |
| `windows-qa.log`, `alerts-switch-qa.log` | Browser-window/tab targeting and saved alert transfer |
| `unit-tests.log`, `final-build.log`, `lint.log`, `typecheck.log` | Validation evidence, including missing-script limitations |

These are renderer captures of real extension surfaces; a full native browser-chrome screenshot was not available because of the desktop helper failure. No screenshot was represented as proof of a physical accelerator or native OS scaling test.

## Integration gate

Review/resolve the cold-start shortcut behavior, complete physical shortcut QA, then perform a controlled merge with completed columns/sparklines commits and rerun combined layout/state tests. Expected conflicts are limited to the manifest, background adapter, window header/hooks, the small visibility-poll integration, and build inventories; surface styles remain separate. Do not promote this private candidate as production-ready on the evidence above.
