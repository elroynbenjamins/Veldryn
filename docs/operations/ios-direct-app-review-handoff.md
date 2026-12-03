# Direct App Review handoff (no TestFlight)

Use this checklist for the first public iOS release. The signed release candidate, version and deployment decision must be explicitly identified. This checklist does not make the 1.2.0 candidate the Veldryn 2.0 build; if the intended release version or content changes, re-pin and repeat exact-binary checks.

## Stop/go evidence before an upload

| Gate | Required evidence |
| --- | --- |
| Candidate and deployment | Exact approved SHA and release version, green required checks, regenerated Edge bundle parity, and reviewed candidate-to-production backend/schema compatibility. Record the effective iOS launch policy and App Store URL; check Android remains unaffected. |
| Signed native | On a physical iPhone, verify a signed release-equivalent build with Apple capability and expected bundle/version/build, using an authorized method. An unsigned simulator, development client, or differently signed artifact is not App Store acceptance evidence. Verify EAS production provenance and archive entitlements separately when the store artifact cannot be sideloaded. If there is no authorized way to obtain the required device evidence without TestFlight, record the gap and stop; do not silently substitute a developer build. |
| Accounts and privacy | Verify Apple sign-in, restoration/account linking without replacing progress, and protected end-to-end account deletion including Apple authorization handling where applicable. Request-only UI, mocked proof and rollback-only SQL are not successful deletion. Provide a clear support and privacy URL and verified chat moderation/report/block paths. |
| Purchases | Keep unverified iOS purchase products disabled and exclude them from the advertised release scope. If purchases are in scope, require verified StoreKit sandbox purchase and restore plus server settlement/revocation evidence, appropriate App Store Connect product configuration, and accurate reviewer notes. Do not send real charges or payment credentials as evidence. |
| Reviewer access | Verify the review backend is reachable; include a fully working demo account when needed or a full-featured demo mode only with prior Apple approval. Prepare a short path to representative gameplay, account deletion, moderation and any included purchase feature. Do not store reviewer credentials, Apple tokens or real-player data in Git or issue comments. |

## Owner steps after approval

1. Build the approved version from a clean checkout using the existing iOS **production** store profile, without auto-submit: `npx eas-cli build --platform ios --profile production` from `apps/mobile`.
2. Verify the resulting build's source SHA, distribution, bundle identifier, marketing version, remote build number, signing team and intended backend. Record the exact EAS build ID. If any evidence differs, stop.
3. When separately authorized to upload that exact build to App Store Connect, use `npx eas-cli submit --platform ios --profile production --id BUILD_ID`, using its exact build ID rather than `--latest`. Uploading for processing does not submit for App Review and does not require adding a tester or selecting an external beta review.
4. In App Store Connect, resolve applicable processing questions and required metadata, then attach that exact build to the app version. Review notes, screenshots, support/privacy details, ratings and any included IAP must describe that build only. **Add for Review** creates a draft submission; **Submit for Review** actually sends it to Apple. Require a separate release decision before the latter; choose manual release if a public rollout should not happen automatically after approval.

## Evidence boundary

The combined iOS candidate [#2306](https://github.com/elroynbenjamins/Veldryn/pull/2306) at `7d0b7567` passed [native simulator CI](https://github.com/elroynbenjamins/Veldryn/actions/runs/47138917656): generated Apple entitlement, unsigned Release compilation, startup and read-only guest entry. The authenticated staging guest job was intentionally skipped. Remaining hosted runtime validation, exact signed physical evidence, App Store processing and release approval are separate.

Apple references: [Submit an app](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app), [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), [Expo iOS submission/upload](https://docs.expo.dev/submit/ios/).
