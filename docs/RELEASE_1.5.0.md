# ZMetrics v1.5 — 1.5.0 upload candidate

Prepared October 18, 2026. Not submitted, approved or published by Chrome Web Store.
Public Source Code for Transparency — All Rights Reserved. No general reuse license.

## Included since published 1.4.8

- Synced favorite selection and native compact toolbar price; full decimal price,
  quote currency, provider time and provider credit in the tooltip.
- Background refresh and expiry through Chrome alarms, including with both views
  closed. The repeating schedule is approximately five minutes, with startup,
  preference and expiry refreshes and fresh-cache/in-flight reuse.
- Stale/missing/error quote clearing, obsolete async response protection, restored
  base/custom favorite fixes, enable/remove/disable consistency and session recovery.
- Bundled Terms/Privacy, explicit local first-use acceptance and no market/search
  requests or remote asset image elements before acceptance.
- Stable native popup width, compact first-use notice and minimal Options / About
  containing legal links and CoinGecko credit, without a main-view footer.

Smart Market Radar, hidden BTC benchmark, viewed-state, percentage-point help,
watchlist, USD/EUR, floating window/shortcut and local fonts are retained from 1.4.8,
not introduced in 1.5. No website/backend, AI experiments or private configuration.
Manifest V3, Chrome 120+, storage/alarms and CoinGecko API host access only.

## Validation evidence and scope

The final local report pins the private commit, source snapshot, exact ZIP and
SHA-256. Run check, all 122 tests, package and verify from an isolated export;
repeat the build independently and compare exact ZIP bytes. Source builds copy
explicitly allowed files verbatim, without private stripping or secret inputs.

Existing real Chrome for Testing 155 Windows QA covered favorite selection/removal,
USD/EUR, floating synchronization, stale/offline/429/async recovery, session worker
restart and a full browser restart. This functional evidence predates the last
HTML/CSS-only iteration; the executing JavaScript, terms version, legal pages and
permissions are unchanged. Do not describe these as newly rerun checks.

The approved UI iteration was separately checked in native action-popup targets,
without viewport emulation: first opening 384x180, tracker 384x352, Options 399x510
including its scroll area, without horizontal clipping. Explicit acceptance,
no pre-acceptance market requests, local-only version persistence, existing-profile
reopening and zero runtime exceptions were verified. Narrow floating-window checks
covered 384/320/280px, keyboard/legal links and Options-only credit. The final
packaged payload must be linked byte-for-byte to this evidence or tested anew.

A later controlled unpacked 1.4.8 -> 1.5 upgrade verified preference and Radar-state
preservation and the new worker context. This is not a signed Store delivery test.
Actual Store upgrades, other OS display scales and computer sleep/wake remain
manual checks. Chrome scheduling is approximate and cannot guarantee expiry
while Chrome or the computer is suspended.

## Owner confirmations and submission checkpoints

The owner confirms original code/graphics ownership, deletion of the exposed
Gemini key, current-free-use CoinGecko entitlement and, on October 18, 2026,
explicit provider authorization for credit solely in Options. Third-party notices
and user terms still apply; no future commercial API entitlement is inferred.
These are owner confirmations, not an independently inspected provider contract.

The privacy policy update is committed separately on private branch
codex/privacy-1.5.0 and has a tested Vercel preview. Owner approval is still needed
before merging/deploying that website update. Verify the real public privacy URL
before submission and apply the prepared Store permission/privacy declarations.
This release branch disables Vercel deployments and never changes main or the site.

Only after Store approval/delivery should the matching extension-only source and
checksums be published. Historical 1.4.8 and earlier 1.5 candidate artifacts remain
untouched. Do not call this package Store-verified or reuse an older ZIP checksum.
