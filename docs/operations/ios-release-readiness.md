# iOS release readiness — foundation
This branch prepares the existing 1.x Expo app for a first iPhone release. It does not publish to Apple, change Android commerce, enable hidden 2.0 features, or deploy backend changes.

## Validate without an Apple membership
From the repository root, `cd apps/mobile`, then:
- `pnpm install --frozen-lockfile`
- `node tests/ios-release-foundation.cjs`
- `npx eas-cli build --platform ios --profile ios-simulator` (requires Expo account; no Apple signing credentials).
- Alternatively use the iOS native validation GitHub workflow, which compiles an unsigned simulator Release build on macOS with staging environment values.

The first native run passed Expo prebuild but failed CocoaPods: AppCheckCore's GoogleUtilities and RecaptchaInterop dependencies lacked modular headers. Exclude the Android-only Nitro Google sign-in package from iOS autolinking instead of globally changing CocoaPods headers. Android autolinking and Google login remain untouched. CI now also attempts to boot a simulator, install the unsigned Release app, check process survival after launch and retain a startup screenshot. These are smoke checks, not gameplay or real-device validation.

A passing compile is not a device or App Store acceptance test. The simulator profile must not be submitted to TestFlight; it intentionally inherits staging rather than production.

## Blocking gates before external TestFlight/public submission
- Verify iOS startup, auth deep links, email/password recovery and guest upgrade, notch/safe areas, keyboard, touch, audio/suspend/resume, offline claims, chat, multiplayer, and real-device performance. Verify native icon alpha and privacy manifests from actual generated app.
- Current release gate queries platform 'other' for iOS; audit backend policy and transport enforcement, create independent iOS policy and a real App Store update URL before rollout. Do not copy Android minimum version into iOS blindly or bypass the gate.
- Google sign-in and Play Games remain Android-only; implement secure Apple identity linking if needed, without reassigning or duplicating existing account progress. Existing email/guest authentication is available.
- Implement StoreKit purchase/restore with server-authoritative signed Apple transaction verification, verified appAccountToken/account binding, environment and bundle/product validation, idempotency, revocation/refunds and subscription lifecycle handling. Preserve account-wide VIP/VIP+/Supporter entitlement projection and prevent cross-store duplicate grants. No new iOS checkout until verification is complete.
- Audit promotional code redemption against App Store rules; do not allow external paid unlock mechanisms in the iOS build. Review all user-facing purchase text.
- Implement and validate online account deletion (local save reset is not account deletion), safe handling of subscription cancellation, privacy disclosures, chat reporting/blocking/moderation/contact, and reviewer credentials.
- Configure Apple Developer membership, App Store Connect app (bundle ID com.elroybenjamins.veldryn), products, contracts/tax/banking, age rating, trader status, screenshots, support/privacy URLs and signing. Use Xcode 26/iOS 26 SDK or newer per current Apple minimum. Verify requirements again at submission.
- Signed production build: `npx eas-cli build --platform ios --profile production`; submit only after all blocking gates pass, using `npx eas-cli submit --platform ios --profile production`. Do not automatically submit simulator/staging artifacts.

## First iPhone gameplay smoke
The opt-in iOS native validation job runs a pinned Maestro UI test against the same unsigned staging simulator build. Only the dedicated same-repository `ios/gameplay-smoke` PR or a manual dispatch with `gameplay_smoke=true` may create a guest. The job checks the fixed staging project and co-op URL and uses one disposable guest per run. It asserts account entry, character creation, first hunt, reward collection, mining start, and session restoration. It does not claim full story tutorial completion, gathering reward settlement, email confirmation, multiplayer, Apple purchases, or device acceptance. Do not retry repeatedly if staging is unavailable; these tests leave a synthetic staging guest for later authorized cleanup. No production data is intentionally touched.
