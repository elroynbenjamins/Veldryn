# iOS 2.0 backend reconciliation — 2026-12-06

Status: **source-only. Nothing was applied to production or staging, nothing was pushed, no PR was opened.**
Base: `origin/main` at `2d22a9593`. Work branch: `claude/ios-2-0-backend-reconciliation-a8a542`.

## 1. Headline

The starting assumption was that the iOS backend work lives in about 30 unmerged branches. It does not.

- **40 of the 45 branches are already in `main`.** 14 are plain ancestors of `main`; 26 differ only by a
  tip merge commit and merge into `main` as a no-op (identical tree).
- **5 branches still carry commits that are not in `main`.** They are all older (2026-12-01/02) than the
  reviewed 2026-12-03 candidates that were merged, and almost everything in them was re-landed in a later
  form. Only two small pieces were worth taking (section 4).
- **The real gap is not a merge gap.** The Apple and erasure code in `main` is library code with tests and
  review-only SQL. None of it is hosted: there is no Apple Edge function, no erasure worker, and none of
  the 55 candidate SQL files is a migration.
- **`main` has drifted from its own release-hold documents.** Two commits on 2026-12-05 turned Apple
  purchases and production Apple sign-in on in the client (section 3). The backend they need does not
  exist in the repo. This is the most important finding for the owner.

## 2. Branch inventory

Method: `git merge-base`, `git rev-list --count`, `git diff <merge-base> <branch>`,
`git merge-tree --write-tree origin/main <branch>`, and `git cherry origin/main <branch>`.

### 2a. Ancestors of `main` (ahead 0) — 14 branches, nothing to do

`feat/ios-account-context-grants-20261203`, `feat/ios-erasure-provider-revocation-20261202`,
`feat/ios-storekit-server-context-20261202`, `feat/ios-storekit-session-reconnect-20261202`,
`feat/ios-testflight-staging`, `review/ios-apple-provider-bounds-20261203`,
`review/ios-auth-erasure-dispatch-hardening-20261203`, `review/ios-client-policy-20261203`,
`review/ios-erasure-effective-acl-20261203`, `review/ios-erasure-session-revocation-20261203`,
`review/ios-hosted-db-reconciliation-20261203`, `review/ios-independent-staging-smoke-20261203`,
`review/ios-maestro-startup-recovery-20261203`, `test/ios-erasure-proof-binding-20261202`.

### 2b. No-op against `main` — 26 branches, nothing to do

Each is 1 to 4 commits ahead, all of them merge commits whose content `main` already has; the merge tree
equals `main`'s tree and there are no conflicts.

`feat/ios-erasure-commerce-serialization-20261202`, `feat/ios-interactive-serial-gate-20261203`,
`feat/ios-interactive-writer-grants-20261203`, `feat/ios-notification-atomic-settlement-20261202`,
`feat/ios-notification-durable-ingress-20261202`, `feat/ios-notification-executor-hardening-20261202`,
`feat/ios-notification-gate-first-settlement-20261202`, `feat/ios-notification-ingress-owner-grants-20261203`,
`feat/ios-notification-provider-evidence-20261202`, `feat/ios-notification-queue-grants-20261203`,
`feat/ios-notification-receipt-recovery-20261202`, `feat/ios-notification-recovery-grants-20261203`,
`feat/ios-notification-supporter-settlement-20261202`, `feat/ios-notification-worker-lease-20261202`,
`feat/ios-notification-writer-identity-20261203`, `feat/ios-payment-erasure-integration-20261203`,
`feat/ios-permanent-writer-grants-20261203`, `feat/ios-supporter-writer-grants-20261203`,
`feature/account-deletion-request-foundation-20261119`, `review/ios-1.2.0-combined-acceptance-20261203`,
`review/ios-1.2.0-main-reconciled-20261203`, `review/ios-erasure-reservation-fence-20261203`,
`review/ios-erasure-session-executor-20261203`, `review/ios-session-proof-regression-20261203`,
`review/ios-unified-release-candidate-20261203`, `test/ios-notification-concurrency-privileges-20261202`.

The newest of these, `review/ios-erasure-session-executor-20261203` (`e66346111`), is the last reviewed
iOS state. Section 3 compares it with `main`.

### 2c. Branches with commits not in `main` — 5 branches

| Branch | Tip | Not in `main` | Conflicts with `main` | What it holds | Disposition |
|---|---|---|---|---|---|
| `review/ios-platform-opt-in-20261202` | `c9e7b9ee7` | 34 commits, 18 files | 10 files | iOS policy lane (client selector, server gate, tests) **plus** unrelated gameplay latency profiling and generated Edge bundles | Took the one iOS piece `main` had lost (4a). Rest left out. |
| `feat/ios-release-policy-server-preparation` | `0705e3781` | 8 commits, 7 files | 4 files | Server gate iOS lane, App Store update URL, tests, rollout doc | Subset of the branch above (same 8 commits). Code already on `main`; took the missing test (4b). |
| `feat/ios-apple-signin` | `6b83a9652` | 27 commits, 17 files | 7 files | Native Apple sign-in, staging-only | Superseded: 15 of 17 files are fully on `main`; the leftovers are the staging-only fence the owner removed on 2026-12-05. Left out. |
| `feat/ios-development-client` | `1ccf9e1a6` | 6 commits, 6 files | 2 files | `ios-development` EAS profile and a Metro launcher for a physical iPhone | Not backend and not an App Store requirement; needs `expo-dev-client`, which is not installed. Left out. |
| `feat/storekit-product-mapping` | `f5417b696` | 1 commit, 1 file | 1 file | Test tweak | One assertion already on `main`; the other two assert `APPLE_NATIVE_PURCHASES_RELEASED=false` and the staging fence, which `main` deliberately reversed. Left out pending decision D1. |

Smallest set of tips that carries everything not in `main`: `review/ios-platform-opt-in-20261202`,
`feat/ios-apple-signin`, `feat/ios-development-client`, `feat/storekit-product-mapping`. None needs a
wholesale merge.

## 3. Where `main` differs from the last reviewed iOS state

Diff of `review/ios-erasure-session-executor-20261203` against `main`, iOS files only.

| File | Change on `main` | Commit | Assessment |
|---|---|---|---|
| `apps/mobile/src/online/apple-native-purchase.ts` | `APPLE_NATIVE_PURCHASES_RELEASED` `false` → `true`; staging-endpoint fence removed | `1017540de` (2026-12-05) | **Purchases are on in every iOS build, including production.** See D1. |
| `apps/mobile/src/online/apple-billing-transport.ts`, `components/AppleCommercePanel.tsx` | Staging-endpoint fence removed | `1017540de` | Client now calls Edge function `apple-billing` on production. That function is not in the repo. |
| `apps/mobile/src/online/apple-signin.ts`, `scripts/assert-ios-testflight.cjs`, `eas.json` | Apple sign-in enabled in the `production` profile; production build guard dropped | `f46a18418`, `1017540de` | Apple sign-in in a public build makes Apple token revocation on deletion mandatory. See D2. |
| `apps/mobile/src/online/versioned-fetch.ts` | Shared policy-lane selector replaced by a hard-coded `ios` header | `1017540de` | **Regression, fixed on this branch** (4a). |
| `apps/mobile/src/app-review.ts` | iOS rating link opens the App Store | `b5b6a63bf` | Fine. |
| `backend/online/release-gate.ts` | Two snapshot headers added to CORS | `e260065f9` | Fine. |

`f46a18418` says "Apple in-app purchases and Apple account linking are live in production". Nothing in the
repo supports that for purchases: there is no `apple-billing` function, no Apple settlement migration, and
the verifier is Sandbox-only. Whether an `apple-billing` function was deployed by hand was **not checked**
(this task did not touch either Supabase project). It needs a read-only look before D1 is decided.

## 4. Integrated on this branch

Two commits on top of `origin/main`. Mobile `tsc --noEmit` and backend `tsc -p tsconfig.json --noEmit` both
pass; `tests/app-version-gate.cjs`, `tests/ios-release-foundation.cjs`, `tests/apple-native-auth.cjs` and
`tests/ui-v2-traffic-performance.cjs` pass. No flag was changed.

**4a. `f02c4704c` — restore the shared release-policy lane for `x-app-platform`.**
Reviewed in `review/ios-client-policy-20261203` and `review/ios-platform-opt-in-20261202` (`c9e217fb5`),
then overwritten by `1017540de`. On `main`, every iOS build sends `x-app-platform: ios` while the client's
own gate reads the `other` row. The server gate (`backend/online/release-gate.ts`) requires exactly one
`ios` row for that header and otherwise answers `503 release_policy_unavailable`. Production has no `ios`
row, so with the repo's gate deployed an iOS 2.0 build could not make a gameplay or co-op call.
With the fix the header follows the same selector as the client gate: iOS stays on the legacy `other` lane
unless the build is `staging` and sets `EXPO_PUBLIC_IOS_RELEASE_POLICY_V1=true`. `main`'s network-metrics
capture is kept. Android is unchanged. Regression cases were added to `tests/app-version-gate.cjs`.

**4b. `370973896` — test for App Store and Play store-listing routing.**
Ported from `6c10f746d`. The routing code was already on `main` without a test.

## 5. Left out, and why

| Item | Reason |
|---|---|
| Rest of `review/ios-platform-opt-in-20261202` (`gameplay.ts`, `coop.ts`, `edge.ts`, generated bundles, profiler tests) | Not iOS. It is gameplay latency profiling from 2026-12-01; the 2026-12-03 client-policy review explicitly excluded "profiler or generated bundle imports". Conflicts with current gameplay code. |
| `docs/operations/ios-release-policy-rollout.md`, `backend/supabase/review/ios-release-policy-isolated-schema-rehearsal.sql` | Superseded on `main` by `2026-12-03-ios-production-policy-rehearsal.md` and `backend/supabase/review/ios-production-policy-full-shape-rehearsal.sql`. |
| `feat/ios-apple-signin` leftovers | The only lines not on `main` are the staging-only fence. Re-adding it reverses `f46a18418`; that is decision D2, not a merge. |
| `feat/storekit-product-mapping` | Same: asserts the purchase flag is `false`. Decision D1. |
| `feat/ios-development-client` | Developer tooling, not backend. The handoff document says a development client is not acceptance evidence. |
| Turning `APPLE_NATIVE_PURCHASES_RELEASED` back to `false` | Product decision (D1). Not changed here. |
| Allowing the `ios` policy lane on the `production` channel | Reviewed as staging-only; changing it is decision D3. |

## 6. The three App Store requirements

### (a) In-app account deletion

| Layer | State |
|---|---|
| Client UI and RPC client | **Real.** `OnlineAccountDeletionPanel.tsx`, `online/account-deletion.ts`, eight languages. Off: `ONLINE_ACCOUNT_DELETION_REQUESTS_RELEASED=false`. |
| Request intake | **Real migration, not applied anywhere.** `20261119183000_online_account_deletion_requests_v1.sql`. Request-only: it records a pending request and erases nothing. |
| Erasure worker, write fences, guild/party/market/storage handling | **Candidate SQL only.** 31 `account-erasure-*-candidate.sql` files. Exercised only in rollback fixtures. |
| Session revocation, Auth deletion dispatch, storage removal | **Library modules with mocks only.** `backend/supabase/functions/_shared/*-candidate.mjs`. No function imports them. |
| Apple token revocation | **Library only, and the client cannot feed it.** `_shared/apple-deletion-grant.mjs` and `apple-erasure-revocation-stage.mjs` are hard-wired to staging. `online/apple-signin.ts` requests only the identity token; it never captures the Apple authorization code that revocation needs. |
| **Missing entirely** | An Edge function or other host for the worker; a scheduler; the restricted database roles and their credentials; the Apple Sign-in key (`.p8`) as a server secret; an authorization-code capture step in the client; the retention policy for the 11 `NO ACTION` foreign keys to `auth.users`; any real end-to-end deletion (required by `ios-v2-erasure-evidence.md`). |

### (b) StoreKit purchase and subscription settlement

| Layer | State |
|---|---|
| Client | **Real and switched on.** `ApplePurchaseProvider.tsx`, `apple-native-purchase.ts`, `apple-purchase-bridge.ts`, `AppleCommercePanel.tsx`, three SKUs (`vip`, `vipplus`, `Supporter`). |
| Signed-transaction verification | **Real code, Sandbox-only.** `backend/apple-signed-data/verifier.mjs` (`createAppleSandboxVerifier`) on `@apple/app-store-server-library` 3.1.0. It is a Node 22 package using `node:crypto`; it has never run on Supabase Edge (Deno). No production verifier exists. |
| Purchase handler | **Real, unmounted.** `backend/apple-signed-data/billing-handler.mjs` (`handleAppleBilling`); its database adapters are injected and "still need implementation" per `apple-billing-transport.md`. |
| App Store Server Notifications v2 | **Real, unmounted.** `notification-http.mjs`, worker, inbox, receipt recovery, permanent and Supporter settlement, all with unit tests. |
| Database | **Candidate SQL only.** 21 `apple-*-candidate.sql` plus 3 `commerce-replay-*`. Role names are `NOLOGIN` placeholders. |
| **Missing entirely** | Edge function `apple-billing` (the name the client calls); an `apple-notifications` endpoint and its URL in App Store Connect; a decision on where the Node verifier runs; a production-environment verifier; Apple root certificates, App Store Connect API key, issuer and key IDs as secrets; `config.toml` entries; any Sandbox purchase, restore, renewal or refund evidence. |

### (c) iOS release policy row and client gate

| Layer | State |
|---|---|
| Server gate | **Real, on `main`.** Independent `ios` lane, fail-closed on zero or duplicate rows. Requires the regenerated `gameplay` and `coop` bundles to be deployed; whether the deployed bundles include it was not checked. |
| Client gate | **Real.** `release-policy-platform.ts`, `app-version-gate.ts`. Lane is opt-in and staging-only. Header now consistent (4a). |
| App Store links | **Real.** Update screen and rating both use App Store ID `6841435363`. Listing availability unverified. |
| Database | **Rehearsal SQL only.** Production's `app_release_policy` has a `CHECK (platform in ('android','other'))`; an `ios` row cannot be inserted until that constraint is extended. Staging has a different, channel-keyed table. |
| **Missing entirely** | The migration that extends the constraint and inserts the `ios` row; `EXPO_PUBLIC_IOS_RELEASE_POLICY_V1` in any EAS profile; production-channel support in the selector (D3); an iOS `app_release_notes` entry for 2.0.0. |

## 7. What would have to be applied, in order (do not apply from this document)

Apply to staging first, then production, one migration at a time. Never `supabase db push` or
`backend/deploy-supabase.sh`: the ledgers have drifted
(`docs/2-0/PRODUCTION_MIGRATION_RECONCILIATION_20261206.md`). Staging's `app_release_policy` shape differs
from production's, so a staging pass does not rehearse production for step 1.

**Step 1 — release policy (needed only for D3 option B).**
1. New migration, to be written from `backend/supabase/review/ios-production-policy-full-shape-rehearsal.sql`:
   extend the existing platform `CHECK` to include `ios`; insert one `ios` row with `maintenance_mode=true`.
   Keep the primary key, columns, RLS and grants as they are.
2. Deploy regenerated `gameplay` and `coop` Edge bundles (rebuild, then compare with
   `git diff --ignore-cr-at-eol`; `tools/verify-gameplay-edge.mjs` fails falsely on Windows).
3. Set the `ios` row's versions to 2.0.0 and clear maintenance only at release.

**Step 2 — account deletion intake (required for iOS, harmless for Android).**
4. `20261119183000_online_account_deletion_requests_v1.sql`.

**Step 3 — erasure and Apple settlement.** Every file below is review-only and must first be turned into a
migration. The order is the one the composition fixture
`backend/tests/fixtures/account-erasure-full-composition-managed-test.sql` compiles:

1. `account-erasure-gameplay-fence` 2. `apple-erasure-serialization-gate` 3. `apple-managed-auth-bridge`
4. `account-erasure-begin` 5. `apple-commerce-reader` 6. `apple-permanent-settlement`
7. `apple-subscription-settlement` 8. `apple-supporter-badge` 9. `apple-notification-inbox`
10. `apple-notification-worker` 11. `apple-notification-supporter-atomic`
12. `apple-notification-permanent-atomic` 13. `apple-notification-permanent-writer-grants`
14. `apple-notification-supporter-writer-grants` 15. `apple-notification-queue-grants`
16. `apple-notification-receipt-recovery` 17. `apple-notification-recovery-grants`
18. `apple-notification-ingress-reader-grants` 19. `apple-notification-executor-preflight`
20. `apple-interactive-writer-grants` 21. `apple-server-context` 22. `apple-server-context-grants`
23. `apple-notification-observer-role` 24. `commerce-replay-retention`
25. `commerce-replay-writer-integration` 26. `commerce-replay-backfill` 27. `account-erasure-worker`
28. `account-erasure-apple-grant-vault` 29. `account-erasure-apple-proof`
30. `account-erasure-settings-settlement` 31. `account-erasure-guild-departure`
32. `account-erasure-residual-verification` 33. `account-erasure-market-settlement`
34. `account-erasure-market-worker-gate` 35. `account-erasure-squad-storage`
36. `account-erasure-squad-storage-worker-gate` 37. `account-erasure-receipt-minimization`
38. `account-erasure-auth-handoff` 39. `account-erasure-client-write-policies`
40. `account-erasure-social-actor-fence` 41. `account-erasure-recipient-reminder-fence`
42. `account-erasure-background-notification-fence` 43. `account-erasure-provisioning-acceptance`
44. `account-erasure-push-fairness` 45. `account-erasure-reward-write-fence`
46. `account-erasure-deferred-party-rewards` 47. `account-erasure-session-bootstrap`

(all `docs/operations/<name>-candidate.sql`). Eight candidates are in no composition and have no reviewed
position yet: `account-erasure-bootstrap-fast-path`, `-bootstrap-role`, `-dungeon-retention`,
`-self-bootstrap`, `-session-executor`, `-session-revocation-store`, `-storage-manifest`,
`-storage-removal`. Items 33 and 34 assume Player Market tables, which production does not have.

For purchases alone (D1 option B without deletion automation), the Apple subset is items 2 to 23 in that
order, as compiled by `backend/tests/fixtures/apple-notification-supporter-writer-grants.test.sql`.

**Step 4 — Edge functions, none of which exist yet.**
- `apple-billing`: wraps `handleAppleBilling`; `verify_jwt=false` with its own session check, like `play-billing`.
- `apple-notifications`: wraps `handleAppleNotificationHttp`; no Supabase JWT, verifies Apple's signature.
- An erasure worker host plus scheduler, wrapping the `_shared/*-candidate.mjs` modules.
- `gameplay` and `coop` redeploy (step 1).

**Flags, in the order they would flip.**

| Flag | Now | Flip when |
|---|---|---|
| `EXPO_PUBLIC_IOS_RELEASE_POLICY_V1` (EAS env) | unset | After step 1 on the target project, and only with D3 option B. |
| `ONLINE_ACCOUNT_DELETION_REQUESTS_RELEASED` (`core/release-flags.ts`) | `false` | After step 2 on production and a decided fulfilment process (D2). |
| `APPLE_NATIVE_PURCHASES_RELEASED` (`online/apple-native-purchase.ts`) | **`true`** | Should be `false` until steps 3 and 4 exist and Sandbox evidence is recorded (D1). |
| `EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED` (`eas.json` `production`) | **`true`** | Only with working Apple token revocation (D2). |

## 8. Decisions for the owner

**D1. Does iOS 2.0 ship with purchases?** The handoff document allows shipping with purchases disabled.
- Option A, recommended: purchases off for 2.0. Set `APPLE_NATIVE_PURCHASES_RELEASED=false`, restore the
  three guard-test assertions, and keep IAP out of the App Store Connect version. No backend work needed.
- Option B: purchases on. Requires all of step 3 (items 2 to 23), both Apple Edge functions, a production
  verifier, secrets, and Sandbox purchase/restore/refund evidence. This is substantial new work, not a merge.
- As `main` stands, an iOS production build shows a live purchase panel whose every server call fails.
  First confirm, read-only, whether an `apple-billing` function exists on production.

**D2. Apple sign-in in the public build, and how deletion is fulfilled.**
- Apple sign-in in production obliges Apple token revocation on deletion. The client does not capture the
  authorization code, so revocation cannot work today. Either add that capture and host the revocation
  stage, or ship 2.0 without Apple sign-in (email and guest only) and remove the flag from the
  `production` profile.
- Deletion fulfilment: automatic worker (step 3 items 1, 4, 27 to 47, plus a host) or a staffed manual
  process with a disclosed completion time. Apple accepts the manual route; a request queue nobody works is
  not acceptable. The manual route needs only step 2, a runbook and a named person.
- The retention policy for guild ownership, event completions, gift campaigns and support records is
  undecided and blocks any automatic worker.

**D3. Which release-policy lane does iOS 2.0 use?**
- Option A, simplest: stay on the legacy `other` row. With fix 4a this works on production today with no
  schema change. iOS then shares minimum-version and maintenance settings with `other` (currently 1.0.10),
  so the `other` row would be raised to 2.0.0 at release.
- Option B: independent `ios` row. Needs step 1, a one-line change to `selectReleasePolicyPlatform` to
  accept the `production` channel, and the EAS variable. Gives iOS its own forced-update and maintenance
  switch.

**D4. Confirm the deployed `gameplay` and `coop` bundles.** If production runs a gate without the `ios`
lane, the behaviour described in 4a differs. A read-only check of the deployed function settles it.

**D5. Should fixes 4a and 4b go to `main` now?** 4a matters for any iOS build cut from `main`. This branch
is local only.

## 9. Evidence not established here

No Supabase project was read or written. No iOS build, device run, StoreKit call, Apple API call or account
deletion was performed. The Apple package's own unit tests were not run in this worktree (its dependencies
are not installed here). Line-ending note: this checkout is CRLF; the two changed files were compared with
`git diff --ignore-cr-at-eol`.
