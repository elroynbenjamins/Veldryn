# iOS 2.0 backend reconciliation — 2026-12-06

Base: `origin/main` at `2d22a9593`. Work branch: `claude/ios-2-0-backend-reconciliation-a8a542` (local, not pushed, no PR).

Owner decisions recorded 2026-12-06:
- iOS 2.0 ships with purchases on; Sign in with Apple is not in 2.0.
- Build the production purchase path now.
- Account deletion is fulfilled by a manual process.
- Staging may be read and changed; production may only be read.
- Later the same day the owner approved: the deletion terms (30 days, 7-day wait, co-op hand-over), the
  production purchase path, and `sandboxOnProduction` for the App Review period. Production purchases
  go live after the staging test script (section 10) has passed.

**Production (`nyjwigipamnvpdvpauuv`) has not been changed in any way.** It was read (function list,
three function definitions, foreign keys, row counts).

## 1. Where things stand

| Requirement | State |
|---|---|
| Purchases on staging | Live and open on staging since 2026-12-06: secrets, role logins and the worker schedule are set. Not yet proven by a real sandbox purchase. |
| Purchases on production | Source is ready on the branch. Nothing is applied. Needs the owner's review and go-ahead. |
| Sign in with Apple | Off for production builds; code kept. iOS offers email/password and guest only. |
| In-app account deletion | Request is on in the app with a 30-day promise; fulfilled by a manual procedure. |
| Release policy for iOS | Header regression fixed; iOS stays on the `other` row (section 9). |

## 2. Branch inventory (unchanged from the first pass)

Method: `git merge-base`, `git rev-list --count`, `git diff <merge-base> <branch>`,
`git merge-tree --write-tree origin/main <branch>`, `git cherry origin/main <branch>`.

- **40 of 45 branches are already in `main`.** 14 are ancestors: `feat/ios-account-context-grants-20261203`,
  `feat/ios-erasure-provider-revocation-20261202`, `feat/ios-storekit-server-context-20261202`,
  `feat/ios-storekit-session-reconnect-20261202`, `feat/ios-testflight-staging`,
  `review/ios-apple-provider-bounds-20261203`, `review/ios-auth-erasure-dispatch-hardening-20261203`,
  `review/ios-client-policy-20261203`, `review/ios-erasure-effective-acl-20261203`,
  `review/ios-erasure-session-revocation-20261203`, `review/ios-hosted-db-reconciliation-20261203`,
  `review/ios-independent-staging-smoke-20261203`, `review/ios-maestro-startup-recovery-20261203`,
  `test/ios-erasure-proof-binding-20261202`.
- 26 merge into `main` as a no-op (only a tip merge commit differs): every `feat/ios-notification-*`,
  `feat/ios-erasure-commerce-serialization-20261202`, `feat/ios-interactive-serial-gate-20261203`,
  `feat/ios-interactive-writer-grants-20261203`, `feat/ios-payment-erasure-integration-20261203`,
  `feat/ios-permanent-writer-grants-20261203`, `feat/ios-supporter-writer-grants-20261203`,
  `feature/account-deletion-request-foundation-20261119`, `review/ios-1.2.0-combined-acceptance-20261203`,
  `review/ios-1.2.0-main-reconciled-20261203`, `review/ios-erasure-reservation-fence-20261203`,
  `review/ios-erasure-session-executor-20261203`, `review/ios-session-proof-regression-20261203`,
  `review/ios-unified-release-candidate-20261203`, `test/ios-notification-concurrency-privileges-20261202`.
- **5 branches hold commits not in `main`**, all older and mostly superseded:

| Branch | Not in `main` | Disposition |
|---|---|---|
| `review/ios-platform-opt-in-20261202` | 34 commits, 10 conflicting files | Took the iOS header selector `main` had lost. The rest is gameplay latency profiling, not iOS. |
| `feat/ios-release-policy-server-preparation` | 8 commits (subset of the above) | Code already on `main`; took the missing store-routing test. |
| `feat/ios-apple-signin` | 27 commits | Superseded; 15 of 17 files fully on `main`. |
| `feat/ios-development-client` | 6 commits | Developer tooling, needs `expo-dev-client`. Left out. |
| `feat/storekit-product-mapping` | 1 commit | Test tweak asserting purchases are off; contradicts the owner decision. Left out. |

## 3. What this branch contains

| Commit | What |
|---|---|
| `f02c4704c` | `x-app-platform` follows the shared policy-lane selector again (lost in `1017540de`). |
| `370973896` | Test for App Store / Play store-listing routing. |
| `0fb6441a1` | Sign in with Apple held back from production (section 5). |
| `73922819a` | 22 Apple purchase migrations promoted from the reviewed candidates (section 7). |
| `6f8c2fe4f` | Three Apple Edge functions and their host module (section 4). |
| `816975b28` | Staging-only "request VIP refund" button, so the refund path can be tested. |
| `fab915085` | Production purchase path: deployment allow-list, per-environment verifier and API client, migration 23. |
| (this commit) | Deletion request on, 30-day copy in eight languages, manual deletion procedure and script, this document. |

Checks run: mobile and backend typecheck pass. Library tests 158 of 158 pass, including
`verifier.test.mjs` run against Apple's real root certificate (fingerprint checked). Backend tests 82 of 82 pass. Both generators' `--check`
pass. Mobile tests for the release gate, Apple sign-in hold, purchase UI and deletion UI pass.

## 4. Purchases

### Edge functions

| Function | Caller | Does |
|---|---|---|
| `apple-billing` | The iOS app | `context` (account token, owned benefits, availability) and `settle` (one signed transaction; restore sends several). |
| `apple-notifications` | Apple (App Store Server Notifications V2) | Verifies the signed payload and stores it durably before answering 200. |
| `apple-notification-worker` | A scheduler, with the `x-veldryn-worker-secret` header | Processes stored notifications: refunds, renewals, expiry, receipt recovery. |

No purchase logic was written for hosting. `_shared/apple-edge-host.mjs` reads configuration, opens one
PostgreSQL pool per restricted role and passes them to the library, which `tools/build-apple-edge.mjs`
copies from `backend/apple-signed-data` into `_shared/apple-signed-data`. With no secrets set all three
answer 503; each capability turns on only when its attestation is listed in `APPLE_COMMERCE_ATTESTATIONS`.

### Production purchase path (new, needs review)

The library used to refuse everything except the staging project and Apple's Sandbox, in 22 modules. That
constant is replaced by one list, `backend/supabase/functions/_shared/apple-deployment.mjs`:

| Project | Apple environments accepted |
|---|---|
| staging | Sandbox |
| production | Production. Sandbox as well only while the attestation `sandboxOnProduction` is listed. |
| anything else | none; every entry point answers "disabled" |

What changed in behaviour:

1. **Verifier.** One Apple `SignedDataVerifier` per accepted environment (Production uses app ID
   `6841435363`). Signed data from an environment the project does not accept fails verification.
2. **App Store Server API.** One client per accepted environment. When the environment is known from
   verified data it is asked directly; when it is not (a stored notification), Production is asked first.
   An answer labelled with a different environment than the one asked is refused.
3. **Consistency.** A notification, its transaction, its renewal info and Apple's API answer must all
   carry the same environment.
4. **Ledger SQL.** Migration 23 changes one condition in one function so the ledger accepts `Production`
   as well as `Sandbox`. The live staging function was compared with the new text: identical apart from
   that condition.

Things a reviewer should weigh:

- **Sandbox purchases on production are free.** App Review buys with a Sandbox account against the
  production backend, and so do TestFlight builds. With `sandboxOnProduction` listed, such a purchase
  grants real VIP on a production account. List it for the review period and for TestFlight rounds, and
  remove it afterwards. Without it App Review cannot complete a purchase and will reject the build.
- **The ledger does not record the environment.** A Sandbox grant on production looks like a paid one in
  the tables. If that matters for accounting, an `environment` column is a follow-up; it touches
  column-level grants and row-security policies in six migrations, so it was not done here.
- **The candidates carry a note** saying not to extend the ledger to production by accepting a
  caller-selected environment. Migration 23 overrides it deliberately and explains why in its header: the
  environment comes from data Apple signed, read by a verifier built only for the listed environments.

### First evidence from staging

- The three functions deploy and boot under the Supabase Edge runtime and answer 503 as designed. Apple's
  library and `pg` load there.
- Not yet exercised: a purchase or a notification signed by Apple. That is the sandbox test in section 10.
- With all secrets set (2026-12-06) the functions first stayed closed with `trust_configuration`. Cause:
  the Edge runtime (supabase-edge-runtime 1.79.1, Deno 2.1.4 compatible) does not implement
  `X509Certificate` `raw`, `toString()`, `verify()`, `infoAccess` or `fingerprint256`, and names curves
  `p256` where Node says `prime256v1`. Apple's library needs all of these. Fix:
  `_shared/apple-x509-shim.mjs` supplies exactly those members (the signature check itself stays with the
  runtime's `crypto.verify`), and the root pin hashes the certificate bytes directly.
- Measured on staging through a temporary function, since deleted: Apple's library verified a test
  certificate chain and signed transaction, refused a forged one and a wrong root, checked Apple's real
  intermediate certificate against Apple's root, got a "good" answer from Apple's live revocation service,
  and signed and checked an ES256 token.
- After the fix the functions answer as designed without credentials: `apple-billing` 401
  `APPLE_SESSION_REQUIRED`, `apple-notifications` 400, `apple-notification-worker` 401.
- A function that stays closed now logs one line, `[apple] <function> is closed: <code>`, with the error
  code only.
- The database connections need a direct or session-mode connection string. The library requires
  `current_user` to be the capability role and `session_user` the login role, so the host issues
  `SET ROLE` per connection; the transaction-mode pooler does not keep that.

## 5. Sign in with Apple: off for production

- `eas.json` `production` sets `EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED=false`.
- `apps/mobile/src/online/apple-signin.ts` refuses the production channel even if the flag is set.
- `apps/mobile/scripts/assert-ios-testflight.cjs` fails a production iOS build that sets the flag.
- `apps/mobile/app.config.js` removes `ios.usesAppleSignIn` and the `expo-apple-authentication` config
  plugin for production builds only, so the App Store archive carries no Sign in with Apple entitlement.

Sign-in methods reachable on iOS production: email and password, confirmation or magic-link email, and
guest. Google sign-in and Play Games are Android-only in code. No third-party login is reachable on iOS,
so guideline 4.8 does not require Sign in with Apple. An account that linked Google on Android shows a
"Google linked" card on iOS; it is not a login button.

## 6. Account deletion: manual process

- `ONLINE_ACCOUNT_DELETION_REQUESTS_RELEASED` is now `true`. **This affects Android as well as iOS.**
- The panel now says, in all eight languages: the account and its data are deleted within 30 days of the
  request, and the request can be withdrawn until deletion starts.
- Requests are fulfilled with `docs/operations/account-deletion-manual-procedure.md` and the script next
  to it. The script is one transaction and refuses the unsafe cases (guild owner, unfinished shared co-op
  run, staff account).
- The intake migration `20261119183000_online_account_deletion_requests_v1.sql` is applied on staging and
  on production (production ledger version `20261206205546`, applied by another session). Its four
  functions are identical on both databases and no request exists yet.

Facts read from production on 2026-12-06: 737 accounts, 571 of them guests; 3 guilds; no storage buckets;
172 foreign keys cascade on deleting an account, 20 are set to empty, 11 block (two concern players).

Not done, and no longer needed for 2.0: the automatic erasure worker and Apple token revocation. The
worker candidates stay unpromoted for the reasons recorded earlier (function bodies pinned per database,
Player Market tables absent on production, failed staging preflight on 2026-12-03, never run).
`tools/ios-v2-erasure-evidence.mjs` still describes the automatic worker with an Apple-linked account and
does not fit the manual process; it should be retired or rewritten before anyone relies on it.

## 7. Migrations

`tools/promote-apple-commerce-migrations.mjs` generates
`backend/supabase/migrations/20261206210100…20261206212300_apple_commerce_NN_*.sql` from the candidates in
`docs/operations`; `--check` proves each file still matches its candidate.

Three files are not a whole reviewed candidate:

- **01 `erasure_write_fence_registry`** keeps the fence table and assert function and drops the
  md5-pinned rewrite of ten gameplay functions. Purchases need the table, not the rewrite.
- **05 `commerce_reader`** keeps the Apple projection table but writes the entitlement function to
  `main`'s rule (VIP and VIP+ independent) plus Apple as a third source. Checked against the live
  databases: **production already has the independent rule**, so 05 only adds the Apple source there.
  Staging still had "VIP+ implies VIP"; 05 brought staging in line with production.
- **23 `production_environment`** is new (section 4).

**08 `supporter_badge`** replaces two live functions. On both databases the live definitions matched the
repository's latest (one differs by a comment only), and 08 applied cleanly on staging.

Not promoted: `apple-notification-observer-role` (optional monitoring) and the three `commerce-replay-*`
candidates (need a key, a quiesced cutover and a backfill). Purchases work without them.

## 8. Apply list

Never `supabase db push` or `backend/deploy-supabase.sh`. One file at a time.

### Staging (`iqfmmpvwanvvmxcftfxw`)

Done on 2026-12-06:

- Migrations `20261119183000` and `20261206210100` … `20261206212300` applied in order, each in one
  transaction, each recorded in `supabase_migrations.schema_migrations` under its file version.
  Result: 9 Apple tables, 26 Apple functions, 10 login roles (none can log in yet).
- `apple-billing`, `apple-notifications`, `apple-notification-worker` deployed from commit `fab915085`.

Still to do, owner only:

1. Enable login on the ten login roles with generated passwords (`alter role … login password …`):
   `veldryn_apple_context_login`, `veldryn_apple_interactive_permanent_login`,
   `veldryn_apple_interactive_supporter_login`, `veldryn_apple_notification_ingress_login`,
   `veldryn_apple_notification_reader_login`, `veldryn_apple_notification_queue_login`,
   `veldryn_apple_notification_preflight_login`, `veldryn_apple_permanent_writer_login`,
   `veldryn_apple_supporter_writer_login`, `veldryn_apple_notification_recovery_login`.
2. Function secrets (names only):

   | Secret | Value |
   |---|---|
   | `APPLE_COMMERCE_ENABLED` | `true` |
   | `APPLE_COMMERCE_ATTESTATIONS` | comma-separated list, see step 4 |
   | `APPLE_IAP_KEY_ID`, `APPLE_IAP_ISSUER_ID`, `APPLE_IAP_PRIVATE_KEY` | App Store Connect In-App Purchase key (`.p8` contents) |
   | `APPLE_ROOT_CA_G3_BASE64` | Apple Root CA G3 certificate (DER, base64). Public; the code checks its fingerprint. |
   | `APPLE_DB_URL_CONTEXT`, `APPLE_DB_URL_INTERACTIVE_PERMANENT`, `APPLE_DB_URL_INTERACTIVE_SUPPORTER` | connection strings, one per login role, for `apple-billing` |
   | `APPLE_DB_URL_NOTIFICATION_INGRESS`, `APPLE_DB_URL_NOTIFICATION_READER` | for `apple-notifications` |
   | `APPLE_DB_URL_NOTIFICATION_QUEUE`, `APPLE_DB_URL_NOTIFICATION_PREFLIGHT`, `APPLE_DB_URL_PERMANENT_WRITER`, `APPLE_DB_URL_SUPPORTER_WRITER`, `APPLE_DB_URL_NOTIFICATION_RECOVERY` | for `apple-notification-worker` |
   | `APPLE_WORKER_SECRET` | random, at least 32 characters |

3. Schedule `apple-notification-worker` about once a minute with the `x-veldryn-worker-secret` header.
4. Turn capabilities on by adding attestations in this order, testing between each:
   - context: `contextIdentityVerified`, `interactiveIdentityVerified`
   - verification and ledger: `verifierReady`, `providerVerified`, `ledgerVerified`
   - notifications: `ingressReleased`, `inboxReady`, `ingressIdentityVerified`, `readerIdentityVerified`,
     `workerReleased`, `queueIdentityVerified`, `preflightVerified`, `writerIdentityVerified`,
     `permanentSettlementVerified`, `receiptRecoveryVerified`, `recoveryIdentityVerified`,
     `notificationWorkerReady`
   - checkout: `restoreReleased`, then `checkoutReleased`
   - Supporter: `supporterConfirmed`, `subscriptionSettlementVerified`

### Production (`nyjwigipamnvpdvpauuv`) — nothing applied; needs the owner's go-ahead

1. `20261119183000_online_account_deletion_requests_v1.sql` — already present (checked 2026-12-06).
2. `20261206210100` … `20261206212300`, in order. Do this after the staging test script has passed.
3. The same role, secret, deploy, schedule and attestation steps as staging, with production values.
4. For the App Review period add `sandboxOnProduction` to the attestations; remove it after approval.

### App Store Connect (owner only)

- Products per `docs/operations/storekit-product-mapping.md`: `vip` and `vipplus` (non-consumable),
  `Supporter` (auto-renewable, 1 month), each with price, localisation and review screenshot, attached to
  version 2.0.0.
- Paid Apps agreement, tax and banking active.
- An In-App Purchase key (Users and Access → Integrations → In-App Purchase).
- App Store Server Notifications, Version 2. Sandbox URL:
  `https://iqfmmpvwanvvmxcftfxw.supabase.co/functions/v1/apple-notifications`. Production URL:
  `https://nyjwigipamnvpdvpauuv.supabase.co/functions/v1/apple-notifications`. Once production is hosted
  and `sandboxOnProduction` is listed, the Sandbox URL should also point at production during review.
- A Sandbox tester account.
- In the review notes: account deletion is under Settings → Data & Privacy → Online account deletion and
  is completed within 30 days.

### Flags

| Flag | Now | Note |
|---|---|---|
| `APPLE_NATIVE_PURCHASES_RELEASED` | `true` | Availability is decided by the server's attestations. |
| `EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED` (`production`) | `false` | Stays off for 2.0. |
| `ONLINE_ACCOUNT_DELETION_REQUESTS_RELEASED` | `true` | Needs the intake migration on production first. |
| `EXPO_PUBLIC_IOS_RELEASE_POLICY_V1` | unset | Only if iOS gets its own policy row (section 9). |

## 9. Open for the owner

1. Approved 2026-12-06: the production purchase path, the deletion terms and `sandboxOnProduction`
   during App Review. Production is changed only after the staging test script passes.
2. **Staging credentials.** Login passwords for the ten roles, the function secrets and the worker
   schedule are not set yet.
3. **Release-policy row.** Keep iOS on the `other` row (works today; raise it to 2.0.0 at release) or add
   an `ios` row, which needs the production `CHECK (platform in ('android','other'))` extended, a one-line
   change in `selectReleasePolicyPlatform`, and the EAS variable.
4. **Privacy policy** should state the 30-day deletion period and that purchases cannot be restored after
   deletion.

## 10. Sandbox test script (physical iPhone, staging)

Preparation:
- Finish the staging steps of section 8 and the App Store Connect setup.
- Build a staging iOS app for a registered device: `npx eas-cli build --platform ios --profile staging`
  from `apps/mobile`.
- On the iPhone sign in to the Sandbox tester under Settings → Developer → Sandbox Apple Account.
- In the app create an account with email and password and confirm the email. Guest accounts are refused
  for purchases by design.
- Use disposable staging accounts only. Sandbox purchases are free.

| Step | Do | Expect |
|---|---|---|
| 1. Context | Open the membership panel. | Prices load; Buy and Restore are enabled. If the panel cannot load, a secret, a role password or an attestation is wrong. |
| 2. Purchase | Buy VIP. | "Delivered"; VIP is active after the app refreshes. One row in `private.apple_transactions_candidate`. Buying again reports already owned. |
| 3. Restore | Delete the app, reinstall, sign in to the same Veldryn account, tap Restore purchases. | VIP returns without a new charge. |
| 4. Other account | Sign in to a second Veldryn account with the same sandbox Apple ID, tap Restore. | Not delivered. The purchase stays with the first account. |
| 5. Subscription | Buy Supporter and leave the app for 15 minutes; a monthly sandbox subscription renews every few minutes. | `DID_RENEW` rows in `private.apple_notification_inbox_candidate`; after the worker runs, the Supporter expiry moves forward. |
| 6. Expiry | Cancel under Settings → Developer → Sandbox Apple Account → Manage and wait for the period to end. | `EXPIRED` is processed and Supporter is removed. |
| 7. Refund | Tap "Staging test: request VIP refund" in the membership panel and confirm in Apple's sheet. | A `REFUND` notification arrives; after the worker runs, VIP is removed. |
| 8. Deletion request | Settings → Data & Privacy → Online account deletion; type the confirmation. | The panel shows the request and the 30-day text. A row in `private.online_account_deletion_requests_v1`. Withdrawing it works. |
| 9. Deletion | Submit the request again, then run `account-deletion-manual-procedure.sql` on staging for that account. | The script commits. The app can no longer sign in to the account; signing up again starts empty and Restore does not bring VIP back. |

Record for each step the date, the staging account ID and the result. Do not put Apple tokens, receipts or
credentials in the repository.

## 11. Evidence not established

No purchase, restore, refund, renewal or notification has run end to end. No database connection has been
made through a restricted role. No real account has been deleted with the manual script. No iOS build or
device run was made here. Production has not been changed by this work.
