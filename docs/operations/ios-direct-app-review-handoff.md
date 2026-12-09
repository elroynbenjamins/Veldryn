# Direct App Review handoff (no TestFlight)

Veldryn **2.0.0** is the first public iOS release. Do not upload or submit 1.2.0 for iOS, and do not distribute a TestFlight beta. Pin the exact signed 2.0.0 candidate and repeat release checks on that source; the existing 1.2.0 iOS branch is a source of separately reviewed fixes, not a release candidate to promote.

## Stop/go evidence before an upload

| Gate | Required evidence |
| --- | --- |
| Candidate and deployment | Exact approved SHA and release version, green required checks, regenerated Edge bundle parity, and reviewed candidate-to-production backend/schema compatibility. Record the effective iOS launch policy and App Store URL; check Android remains unaffected. |
| Signed native | On a physical iPhone, verify a signed release-equivalent build with Apple capability and expected bundle/version/build, using an authorized method. An unsigned simulator, development client, or differently signed artifact is not App Store acceptance evidence. Verify EAS production provenance and archive entitlements separately when the store artifact cannot be sideloaded. If there is no authorized way to obtain the required device evidence without TestFlight, record the gap and stop; do not silently substitute a developer build. |
| Accounts and privacy | For the approved iOS 2.0 scope (email/password and guest only), verify that third-party sign-in is unavailable in production, that account login/guest access works, and that in-app deletion intake and the owner-operated fulfillment process work end-to-end. Sign in with Apple requires verified provider revocation before any future activation. Request-only UI, mocked proof and rollback-only SQL are not successful deletion. Use [the manual fulfillment procedure](account-deletion-manual-procedure.md) for the approved release and record a disposable populated-account rehearsal; keep [the full erasure evidence contract](ios-v2-erasure-evidence.md) for future Apple login/automation. Provide a clear support and privacy URL and verified chat moderation/report/block paths. |
| Purchases | Keep unverified iOS purchase products disabled and exclude them from the advertised release scope. If purchases are in scope, require verified StoreKit sandbox purchase and restore plus server settlement/revocation evidence, appropriate App Store Connect product configuration, and accurate reviewer notes. Do not send real charges or payment credentials as evidence. |
| Reviewer access | Verify the review backend is reachable; include a fully working demo account when needed or a full-featured demo mode only with prior Apple approval. Prepare a short path to representative gameplay, account deletion, moderation and any included purchase feature. Do not store reviewer credentials, Apple tokens or real-player data in Git or issue comments. |

## Owner steps after approval

1. Build the approved version from a clean checkout using the existing iOS **production** store profile, without auto-submit: `npx eas-cli build --platform ios --profile production` from `apps/mobile`.
2. Verify the resulting build's source SHA, distribution, bundle identifier, marketing version, remote build number, signing team and intended backend. Record the exact EAS build ID. If any evidence differs, stop.
3. When separately authorized to upload that exact build to App Store Connect, use `npx eas-cli submit --platform ios --profile production --id BUILD_ID`, using its exact build ID rather than `--latest`. Uploading for processing does not submit for App Review and does not require adding a tester or selecting an external beta review.
4. In App Store Connect, resolve applicable processing questions and required metadata, then attach that exact build to the app version. Review notes, screenshots, support/privacy details, ratings and any included IAP must describe that build only. **Add for Review** creates a draft submission; **Submit for Review** actually sends it to Apple. Require a separate release decision before the latter; choose manual release if a public rollout should not happen automatically after approval.

## Evidence boundary

The combined iOS candidate [#2306](https://github.com/elroynbenjamins/Veldryn/pull/2306) at `7d0b7567` passed [native simulator CI](https://github.com/elroynbenjamins/Veldryn/actions/runs/47138917656): generated Apple entitlement, unsigned Release compilation, startup and read-only guest entry. The authenticated staging guest job was intentionally skipped. This is 1.2.0 reference evidence only. Required exact-head 2.0.0 simulator and device evidence, authenticated staging validation, actual account deletion and Apple authorization revocation, App Store processing and release approval are not established. Do not carry forward old 1.2.0 staging pins or change the live iOS or Android version floors as part of this source-only bump.

Apple references: [Submit an app](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app), [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), [Expo iOS submission/upload](https://docs.expo.dev/submit/ios/).
