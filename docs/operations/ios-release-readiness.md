# iOS release readiness — foundation

> **Current first-public-release plan:** [Veldryn 2.0.0 direct App Review](ios-direct-app-review-handoff.md), without TestFlight distribution. The older build history and beta examples below are not release instructions for 2.0.0.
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
- Signed production build: `npx eas-cli build --platform ios --profile production`; submit only after all blocking gates pass, using `npx eas-cli submit --platform ios --profile production`. Never submit simulator or generic staging artifacts; only the separately reviewed signed ios-testflight profile may be manually uploaded for internal testing.

## First iPhone gameplay smoke and cleanup
The first staging gameplay attempt failed waiting for character creation after guest tap; the staging auth database had zero new anonymous users during the run, and no matching test character. This does not establish a server-side cause.
PR validation now builds the iOS app and checks the guest entry UI without creating any accounts. The write-enabled scenario is available by manual dispatch of iOS native validation on main with gameplay_smoke=true. It requires the existing supabase-staging environment's SUPABASE_ACCESS_TOKEN with database query access. A privileged preflight must pass before any guest is created; a random run correlation marker is compiled only into that staging iOS binary. A separate staging job receives the exact unsigned simulator artifact, runs guest onboarding, first combat and mining, then stops the simulator and removes the matching anonymous user even on test failure. It refuses to delete pre-existing, linked, nonanonymous or multiple matching users and verifies removal of the user, character, gameplay state and sessions. The marker is not an authorization claim; it is only a correlation value for the trusted CI runner.
A forced runner termination can prevent cleanup; use the exact run marker and creation timestamp to inspect staging and clean up manually if necessary. Never delete ordinary anonymous users by age or name alone. No production credentials or production writes are needed. Full tutorial, gathering reward settlement, email confirmation, multiplayer and real-device QA remain outstanding.

Cleanup is covered by offline regression tests using a mocked management API, including no-match, exact single-user deletion, wrong project, missing credentials, linked or ambiguous identities, pending email/phone changes, delete races, API failures and residual records. The workflow runs these tests before native compilation. Auth identities are also checked after deletion. These offline tests do not create or delete real accounts.

## Reward settlement extension
The staged gameplay scenario additionally waits for a ready collection action, checks the actual settled reward modal, verifies a positive Copper Ore loot entry, and checks that the active mining target is restored after app restart. Test IDs are stable across languages and do not change game mechanics. This extension does not prove account linking or multiplayer, and is only verified end to end by an explicit staging gameplay dispatch with cleanup enabled.

## EAS archive preflight and size audit

This monorepo has a Git-root `.easignore` as well as an app-local ignore file. Expo uses the Git-root archive exclusions; do not assume the app-local list alone reduces upload size. The Git-root file now excludes server-only `backend/*` while explicitly preserving `backend/src/**` and package metadata that the mobile bundler may need. Preserve `packages/guild-shop/src` and all mobile runtime assets.

Inspect the exact iOS TestFlight archive **without starting a cloud build**, from `apps/mobile`, before relying on any size improvement:

- **Windows PowerShell:** `npx eas-cli@latest build:inspect --platform ios --profile ios-testflight --stage archive --output "$env:TEMP\\veldryn-eas-ios-archive" --force`
- **Linux/macOS:** `npx eas-cli@latest build:inspect --platform ios --profile ios-testflight --stage archive --output /tmp/veldryn-eas-ios-archive --force`

Check that the inspected archive includes `backend/src`, `packages/guild-shop/src`, `apps/mobile/assets`, `apps/mobile/app.json`, and the committed dependency lock. Measure its total size and biggest directories locally, then perform a signed cloud build and inspect the resulting app behavior. No archive-size reduction, native build success or TestFlight acceptance is claimed until these checks actually run. Never exclude runtime assets or shared source solely to suppress the archive warning.

## Internal TestFlight (signed staging build; not public release)

The dedicated `ios-testflight` EAS profile inherits staging, uses store distribution, the preview EAS environment, a physical-device archive and remote automatic build-number increments. Its post-install guard checks the actual EAS environment against staging and refuses production endpoints, Android builds or automated guest markers. New checkout remains unavailable in the existing iOS commerce panel. This profile does not implement StoreKit or authorize public release.

Owner prerequisites: active Apple Developer membership, App Store Connect app record for `com.elroybenjamins.veldryn`, access to the existing Expo project, and the proper Apple team/signing and submission permissions. Review the Expo preview environment for conflicting variables; do not put Apple credentials in Git or chat.

Before starting a cloud build, record the candidate commit and freshly verify the **staging** minimum version returned by the exact policy lane the intended iOS client uses. If the independent staging iOS lane is off, verify the `other` fallback; do not substitute the Android floor or assume staging matches production. Stop if the policy or its lane cannot be verified. From `apps/mobile`, run:

```sh
node scripts/ios-testflight-preflight.cjs <verified-staging-ios-minimum>
```

Replace the placeholder with the verified three-part numeric version. The command checks Expo/package version agreement, the supplied floor, App Store bundle identity, signed staging profile and local environment fence. It is read-only and makes no service calls. A pass does not prove that the supplied floor is current, that signing or App Store processing works, or that the exact binary passes iPhone QA. Do not start a build on failure or bypass the version policy.

From a clean checkout of the reviewed main commit, run in `apps/mobile`:

```sh
npx eas-cli@latest login
npx eas-cli@latest whoami
npx eas-cli@latest build --platform ios --profile ios-testflight
# After successful build, copy the exact EAS build ID from its detail page.
npx eas-cli@latest submit --platform ios --profile ios-testflight --id YOUR_EAS_BUILD_ID
```

Complete Apple's signing prompts locally and select the correct App Store Connect app. Verify the exact build profile, commit, version, build number and staging configuration before submitting; do not use --latest or auto-submit. In App Store Connect > VELDRYN > TestFlight, resolve processing/compliance prompts accurately, create an internal group of authorized users, add the specific build and invite testers. Do not select App Store review or external beta review. Do not assign staging builds to any automatically distributed group intended for production builds. See https://docs.expo.dev/submit/testflight/ and https://docs.expo.dev/submit/ios/.

Physical QA: cold start, guest onboarding, tutorial, combat/collection, gathering/restart, chat and multiplayer, Frostfall, safe areas, keyboard, audio/background/resume, account linking and deletion. Use disposable staging-only credentials, never a player's production account. Record staging user ID and test run dates and clean up only the exact authorized test identity after QA; the automated simulator cleanup cannot delete human testers. Do not test real purchases until the StoreKit path is implemented. No build, upload, or real-device pass is claimed by this configuration change.

## Native Apple sign-in (staging TestFlight only)

Apple capability and the native bundle audience must be enabled in the staging Supabase Apple provider, with nonce verification on and manual identity linking enabled. No OAuth web secret is used by this native ID-token flow. Native UI is available only in the signed staging TestFlight profile, never Android or production. The Apple native button follows the OS language. Existing guests and signed-in accounts use linkIdentity against the exact existing UUID, never a fallback sign-in; account conflicts are surfaced without replacing the session. Apple relay email is accepted without requiring a personal email or overriding the player's public name.

Dependency gate: Expo's installed SDK compatibility check requires ~58.0.3, so package.json pins expo-apple-authentication 58.0.3. The dependency lock review workflow must resolve and verify the corresponding lockfile before merge. Frozen installation, Expo compatibility and native/regression CI must pass. Verify native Apple entitlement in the signed archive and regenerate provisioning after enabling the capability. Test real iPhone sign-in, cancellation, guest link, email-account link, duplicate identity conflict, account switching, relaunch, relay email, and exact staging account cleanup. No production provider activation or account deletion/revocation implementation in this pass. Account deletion and Apple token revocation require a separately designed secure server flow (Apple authorization code/refresh-token handling); do not ship publicly before that is verified.

## Direct App Store release (owner-selected route)

TestFlight distribution is optional and is not a release prerequisite. Target the signed production archive, with the current first-public-release plan linked above, after the account-erasure, StoreKit, Apple identity, independent iOS version policy, privacy and native QA gates are satisfied. The EAS post-install production guard rejects incorrect production endpoints, mismatched configured public values, automated staging smoke markers and premature Apple identity enablement on iOS. Android and optional staging profiles are unchanged. Reconcile this guard explicitly when production Apple sign-in is approved; it is not evidence that the approval gates have passed.

From the reviewed clean source, run `npx eas-cli@latest build --platform ios --profile production` in apps/mobile. Verify the resulting signed artifact, build provenance, version, production configuration, privacy manifests and native behavior before uploading its exact ID with `npx eas-cli@latest submit --platform ios --profile production --id YOUR_BUILD_ID`. Select the processed build in App Store Connect and submit for App Review; no TestFlight tester group or beta review is required. Do not auto-submit or release an unverified artifact. No Apple upload or production deployment is performed by this change.
