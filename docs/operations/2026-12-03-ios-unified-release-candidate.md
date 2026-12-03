# Unified iOS 1.2.0 release candidate — 2026-12-03

**RELEASE HOLD.** Review and CI only; do not merge to main, apply migrations, provision database LOGIN roles, activate Apple purchases or online deletion requests, or submit the application based only on this candidate.

## Consolidated source snapshots

- Main snapshot: 2928804aaa0614f54a125f74dd69822cee2e3a84.
- Apple stack, including the corrected Auth/context composition test: fc7c3b69ba7c0daf2327c9cac8758f7455921bab (#2249).
- Account-deletion foundation and gate-first begin: fec09737a02f4a94640ba2a8838d0a8856b2f6b9 (#2201, includes #1452).
- Apple integration merge: 513bbb188e459e7a77fab613fa41a33cdd8f5095.
- Erasure integration merge: d402e5c5c65394d50aa88d074b95fbfa10ab1067.

The two integration commits are genuine two-parent Git commits. Full recursive blob/mode comparisons confirmed no unexpected path changes. Of 153 Apple-side changed files, 150 were carried forward; the three overlapping crafting/chat regression contracts were deliberately preserved from main. App.tsx was reconciled by adding only the Apple provider import, provider wrapper and committed-delivery refresh effect. Of 65 erasure-side changes, 61 were carried forward: SettingsScreen.tsx receives the deletion panel import/render without discarding main layout changes; the byte-identical gate and erasure begin SQL were reused, and main's chat tests retained. No duplicate gate definition. The consolidated tree differs from the checked main snapshot in 211 paths before this note. Main's existing version 1.2.0, bundle identifier com.elroybenjamins.veldryn, Apple sign-in entitlement configuration and native iOS validation workflow are retained.

## Verified parent checks

- #2246: Mobile Core and Apple durable notification ingress passed.
- #2247: Mobile Core, permanent settlement, subscription settlement (including actual interactive/erasure concurrent lock order), durable ingress passed.
- #2248 corrected head: signed verification, subscription and durable ingress passed; Mobile Core was still running when inspected.
- #2249 corrected head: account context (including PostgreSQL restricted role tests and verified Auth composition), signed verification, subscription and durable ingress passed; Mobile Core was still running when inspected.

Parent CI does not validate the unified candidate. Require exact combined-head checks, including unsigned Release iOS simulator compilation/startup and Android regression coverage, before accepting this candidate. CI may trigger other workflows due to the two merged histories. No TestFlight beta distribution is mandated by this plan; signed distribution build and App Store Connect submission remain separate.

## Safety and deployment prerequisites

- APPLE_NATIVE_PURCHASES_RELEASED=false; ONLINE_ACCOUNT_DELETION_REQUESTS_RELEASED=false; existing hidden-market and cosmetic release flags remain off.
- The Apple backend code is Sandbox-only and its candidate SQL in docs/operations is not a deployable migration. Account-deletion intake migration 20261119183000 is included from its reviewed branch; it is request-only and MUST NOT be deployed from this draft. It does not erase an account. Full destructive worker, verified reauthentication, Apple grant revocation and Auth deletion lifecycle remain release blockers.
- Canonical schema migration and actual deployed role/ACL/owner/session-RLS and badge caller audits, gate provisioning, cleanup and credentials remain prerequisites. No production service/configuration change was made.
- Final device purchase/restore/refund/renewal, linked/guest account and deletion verification, production StoreKit configuration, signed App Store distribution build and App Store Connect metadata/review submission remain outstanding. Review-only code is not an App Store-ready product.

Do not close or merge the constituent review PRs until the consolidated candidate passes exact-head checks and the remaining release gates are resolved. Future fixes should target the unified branch rather than extending the old stacked branches.
