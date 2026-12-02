# Independent iOS update policy — server preparation (release hold)

The current mobile client reports Android as android and every other OS as other. The existing app_release_policy table permits android and other only. The iOS update action previously had no store destination; this branch adds the owner-supplied App Store ID 6841435363. Do not copy Android minimum versions to iOS.

This PR prepares the iOS store destination and the server-side policy selection for explicit ios requests. An explicit ios request requires an ios row and fails closed when absent. Android and other retain their current lane; unclassified/legacy requests retain the existing non-iOS policy evaluation. Headers are compatibility metadata, not trusted device attestation. Do not treat this as an authorization control.

## Ordered rollout (not performed)
1. Validate this PR against current main, including backend release-gate tests and Android regression checks. Deploy the reviewed server compatibility change to staging only, confirming all gated Edge transports use the intended implementation. No production deployment until separately reviewed.
2. Inventory actual staging and production schema constraints and existing rows read-only. Generate a new migration via the project's Supabase migration tooling; extend the platform constraint and insert a separately approved iOS policy with an initial minimum that does not block the first reviewed build. Preserve existing rows and grants. Do not apply a migration or raise a minimum as part of this PR.
3. Add a reviewed iOS-specific client flag, cache key, version header and startup query; do not activate until the corresponding staging row and server are present. Validate policy rejection receipts match the client's lane. Existing Android, web, development and staging behavior must not be changed inadvertently.
4. Owner supplied numeric App Store Connect ID 6841435363. The mobile action opens the native App Store URL with HTTPS fallback (https://apps.apple.com/app/id6841435363); if both fail the existing screen remains available for another attempt. Actual listing availability and on-device routing are unverified. A clearer localized failure/support experience remains to be validated. Never force updates before a downloadable version exists.
5. Test staging on physical iPhone: startup, normal/required update, maintenance, cached policy, missing row, network loss, rollback, and gameplay/co-op rejection. Verify Android and unclassified legacy requests do not inherit an iOS minimum or maintenance flag. Validate no stale cached policy crosses platforms or environments.
6. Review production schema/transport parity and deploy in the same order with owner approval. Do not use version headers as proof of platform identity or as a security boundary. Keep a documented rollback for each stage.

The first public release still requires actual in-app account deletion, commerce compliance and review metadata. StoreKit PR #2072, notification inbox #2076, deletion intake #1452 and Apple revocation foundation #2071 are separate release dependencies. The existing ios-testflight profile remains staging-only. No migration, deployment, account deletion, live purchase, App Store submission or production feature activation in this PR.


## 2 December schema and selection follow-up (review only)

Read-only inventory: staging is channel-keyed (15 columns, no platform CHECK), with staging/android and preview/other + production/other rows. Production is platform-keyed (9 columns, CHECK android/other). Neither has an ios row. Staging and production migrations must therefore be independently reviewed; do not copy DDL between environments.

The client disambiguates a platform query returning PGRST116 by requiring the same platform AND configured release channel. A missing matching row or persistent ambiguity fails closed; service errors never trigger alternate policy reads. Existing missing-column fallback (42703) remains for legacy channel-only schemas. This does not resolve a genuinely absent staging/other policy or align the server's existing all-matching-row enforcement; those are rollout prerequisites, not reasons to silently choose another channel.

Before explicit iOS activation: establish one authoritative row per platform within each environment (or a reviewed channel/platform contract consistently enforced by all transports), preserve Android and other behavior, then add a separate iOS policy at the approved minimum. Use an opt-in client platform selection shared by startup, cache and Edge headers. Verify missing rows, rejected requests and physical devices. No feature flag or database change in this follow-up.


### Isolated schema rehearsal — passed 2026-12-02

`backend/supabase/review/ios-release-policy-isolated-schema-rehearsal.sql` was executed on staging using temporary tables only and rolled back. It copies actual staging policy rows into a fixture, adds a unique `staging-ios` channel, and verifies byte-equivalent preservation of all existing rows. It separately models the production platform-keyed CHECK, proves the old constraint rejects ios, extends only the fixture constraint, and checks that duplicate/unknown platform insertions fail. Both temporary tables were removed. The 0.1.0 iOS value is for rehearsal only, not a release approval.

Read-only comparison confirmed the two staging other rows differ in update_title and update_message (excluding channel/updated_at); their enforcement fields agree. Do not silently deduplicate or overwrite these messages. The ios-testflight EAS profile inherits the staging release channel; adding a unique ios row alone does not resolve existing staging/other ambiguity while clients still send other. Establish a canonical staging other row or a reviewed channel-specific selection contract first. Staging RLS is enabled, anon/authenticated have SELECT and no UPDATE, and read policies remain unchanged. Production is unchanged. Actual migration, server-first deployment, client lane activation and device validation are separate release steps.
