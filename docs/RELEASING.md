# Release procedure

Current candidate: **1.5.1**. Follow `RELEASE_1.5.1.md` for its feature scope,
permissions, privacy reconciliation, verification and publication status. The
procedure below is retained as historical 1.5.0 evidence, not a statement that
1.5.1 is approved or that its new notifications permission was tested in 1.5.0.

## Current 1.5.1 source publication

The owner explicitly authorized publishing the 1.5.1 extension source before the
official Store release. Earlier instructions to withhold the public snapshot are
historical and superseded for source publication. Store approval and delivery
remain separate and are not claimed by a GitHub update.

Export SOURCE_FILES only, without private Git history. In a fresh extension-only
checkout run `npm run check:source`, `npm test`, `npm run package` and
`npm run verify`. Build an independent export and compare all 26 payload hashes
and the deterministic ZIP SHA-256. The package must match the candidate used for
the English 1.5.1 video. Keep the generated ZIP, FILES.sha256, SOURCE.sha256,
SHA256SUMS and release.json for the official Store submission. Generated output
stays outside the source tree committed to GitHub.

Public source: https://github.com/ZMetricsGH/zmetrics-extension-source.
Update main without rewriting its earlier public history. The prior 1.4.8 Store
verification applies only to that historical snapshot. After Store approval,
compare the signed delivered payload to the new FILES.sha256 before claiming
verified delivery of 1.5.1. Follow RELEASE_1.5.1.md for outstanding Store checks.

## Historical 1.5.0 procedure

1. Export only SOURCE_FILES to a fresh extension-only source directory. Keep
   All Rights Reserved notices and third-party licenses. Do not export web/backend,
   browser QA profiles, private experiment modules or development infrastructure.
2. From that directory run check, tests, package and verify. Repeat in another
   fresh directory and compare ZIP bytes/SHA-256. The build copies source verbatim.
3. Inspect the exact ZIP with an independent ZIP reader, test CRCs, reject duplicate/
   unsafe paths, confirm 1.5.0/MV3/Chrome120, storage+alarms and CoinGecko-only host
   access. Extract that exact ZIP and run real-browser checks on the extraction.
4. Retain FILES.sha256, SOURCE.sha256, SHA256SUMS and release.json. Pin the private
   release commit and source snapshot hash in the final local validation report.
5. Owner reviews bundled Terms/Privacy, support identity and release notes. The live
   website privacy policy currently describes 1.4.8: before distribution add the
   favorite preference/session quote, background refresh/alarms and local acceptance
   version described in privacy.html. The matching website update is already committed on private branch
   codex/privacy-1.5.0 and validated in preview; deployment still requires approval.
6. In the Store dashboard reconcile storage/alarms/host justifications and privacy
   practices. Submit only the verified final ZIP for the existing extension ID
   ipihfpalipjpdoboegoemfhfldcpdeke. Submission/publication needs separate approval.
7. After actual Store approval/delivery, verify the downloaded signed package against
   FILES.sha256, allowing only Google's documented manifest/metadata additions.
   Record actual delivery identity and public release date. Do not label a candidate
   Store-verified or reuse 1.4.8's verification evidence for 1.5.0.
8. Only after approval publish this extension-only source snapshot and matching
   v1.5.0 release/checksums. No public repository operation is authorized now.

Source builds are technically reproducible; build instructions are not a copyright
license. Owner-confirmed current-free-use CoinGecko entitlement is retained.
Provider attribution/user-agreement obligations remain; no future commercial API
entitlement is implied. Terms acceptance is explicit and local, not retrospective
proof that earlier users accepted terms. Legal effectiveness merits owner review.

The owner confirmed express CoinGecko authorization for the Options-only credit
on October 18, 2026. Retain that confirmation privately; do not infer equivalent
permission for other products or future commercial use.
