# Online-account deletion — request-only foundation and erasure release hold

**Status: DRAFT / NOT ENABLED / NO AUTH USER DELETION.** Related to #1057. Separate from character removal and offline "Delete local save".

## Delivered on the isolated branch

- A dedicated, compact **Data & Privacy → Online account deletion** disclosure, showing the signed-in identity and a localized request date. The request controls fail closed until the status lookup succeeds, and require refresh after ambiguous network failures.
- Explicit warnings about all characters, inventory, account-wide entitlements, guild membership, payments and App Store / Google Play subscriptions.
- While `ONLINE_ACCOUNT_DELETION_REQUESTS_RELEASED=false`, the UI links to the existing Privacy Policy/support process; it never exposes an unconfigured write button.
- A future authenticated request/cancel/status RPC contract. It writes only a pending **review request** for an authenticated linked or guest account; it never calls `auth.admin.deleteUser`, deletes characters, or impersonates account owners.
- Single active request per account (PK + conditional UPSERT). Duplicate active submissions **do not update the row**, preserving its ID and timestamp; a cancelled request may be reopened. Cancellation is allowed only while pending.
- Guard verifies `auth.uid()`, the active `auth.sessions` JWT session and an existing `auth.users` account. An expected account ID is accepted only to prevent stale-account UI races and must exactly match server-derived `auth.uid()` for submit/status/cancel; it is never an authorization target. No service-role key in the mobile app or direct authenticated table access.
- RLS on the private queue, no anon/authenticated table grants. Public RPCs are deliberately owner-scoped and authenticated-only; the internal guard is not executable by a mobile role.

## Production Auth FK audit (read-only, 19 Nov 2026)

Among references to `auth.users` from the `public` and `private` schemas: **157 CASCADE**, **20 SET NULL**, and **11 NO ACTION** foreign keys. The 11 NO ACTION dependencies are:

| Table | Reference | Decision required |
| --- | --- | --- |
| `public.guilds` | `owner_account_id` | Transfer leadership or dissolve/reassign consistently |
| `public.event_dungeon_completions_v1` | `account_id` | Purge personal reward evidence or retain strictly anonymized aggregates |
| `private.reward_gift_campaigns_v1` | `actor_id` | Separate operator/admin audit from player ownership |
| `public.ops_alerts` | `acknowledged_by`, `resolved_by` | Preserve operational action trace without retaining the deleted identity |
| `public.ops_remote_config` | `updated_by` | Protect global config and operator history |
| `public.ops_remote_config_revisions` | `actor_account_id` | Evaluate immutable revisions and retention policy |
| `public.ops_reset_definitions` | `updated_by` | Protect reset definitions and operational audit history |
| `public.ops_support_cases` | `assigned_to`, `created_by` | Review support retention and ownership |
| `public.ops_support_notes` | `created_by` | Review support retention and lawful basis |

These are only **direct FK blockers**; inspect child tables, guild leadership, active dungeon/live-party transactions, Play Billing and refunds, Storage ownership, replay receipts, chat and backups before designing a destructive handler. Hidden World Boss/Market/Party Event schemas need an additional audit before their release.

## Release gate to enable *request intake only*

1. Generate/review the committed SQL migration via the project's migration CLI and check migration history order. Apply **staging only** after approval. Production migration stays blocked.
2. Test with disposable **linked** and anonymous staging users: unauthenticated, forged user IDs (none accepted), revoked `session_id`, expired JWT, malformed confirmation, duplicate request ID, concurrent submits, second-character retries, cancel/re-request, status scoped to owner, and RLS grants. No deleteUser calls.
3. Verify `auth.uid()` and `auth.sessions` checks still enforce auth on PostgREST/SECURITY DEFINER and anonymous sign-ins. Run Supabase security advisors.
4. Eight-language screen strings are authored in the branch; **verify on Android** (keyboard, large font, screen reader, scroll, locale layouts). Review error-message translations and confirm the Privacy Policy contact/support inbox workflow before enabling intake.
5. Explicit approval before setting `ONLINE_ACCOUNT_DELETION_REQUESTS_RELEASED=true`; confirm staging and production parity and monitor request intake.

## Verified in a rollback-only staging database exercise

- 19 November 2026: executed the exact branch migration with the outer `BEGIN/ROLLBACK` transaction; PostgreSQL accepted all statements and confirmed RLS, no direct authenticated table INSERT, authenticated-only submit RPC access, and no direct execute grant on the internal definer guard.
- Repeated after changing UPSERT to avoid duplicate updates: SQL compilation and privilege assertions passed.
- Negative runtime probes within the same rolled-back staging transaction confirmed `AUTH_REQUIRED` without a subject and `ACTIVE_SESSION_REQUIRED` when a fabricated JWT subject/session did not correspond to an active `auth.sessions` row.
- Follow-up schema queries confirmed the private queue, submit RPC and definer guard did **not** exist after rollback. No migrations, users, player states, or production services were changed.
- **NOT verified:** a real linked-user request, cancellation/re-request under concurrency, current-role RLS in a live PostgREST request, any Android device flow, staging migrations history, and GitHub CI on final PR head.

## Separate irreversible deletion release gate — NOT IMPLEMENTED

- Require fresh reauthentication at the moment of approval (password/one-time code or verified equivalent, not simply refreshed JWT), deliberate typed confirmation and recoverable status.
- Define policy for guild leadership, account-wide purchases/subscriptions and Google Play obligations, stored files, chat, moderation, financial/legal records, retention periods and anonymization.
- Use a **server-only** idempotent erasure orchestrator with explicit state transition, session blocking/revocation, dependency-safe transaction design and manual recovery on partial failure.
- Verify deterministic account/character deletion, identity unlinking, active JWT behavior, no orphaned references or asset ownership, retries, interrupted requests, and complete staging delete of **disposable accounts**.
- Never silently call `supabase.auth.admin.deleteUser` from the mobile app or assume cascading FKs alone perform legally sufficient erasure.
- Do not conflate "request received" with "account erased." Support/privacy processing must remain available until final self-service erasure is approved.

### Authoritative references

- Supabase user data / deleting users: https://supabase.com/docs/guides/auth/managing-user-data
- Supabase Auth sessions: https://supabase.com/docs/guides/auth/sessions
- Supabase Auth Admin deleteUser (server only): https://supabase.com/docs/reference/javascript/auth-admin-deleteuser

## 1 December 2026 — iOS release dependency review (read-only)

Apple sign-in PR #2069 is a separate staging-only integration. Do not merge this older deletion branch wholesale into current main without reconciling its release flags, UI and migration history. It is an intake foundation, not a completed erasure implementation.

### Current staging schema evidence

Read-only catalog queries against staging project iqfmmpvwanvvmxcftfxw on 1 December found 202 direct foreign keys to auth.users across public/private/storage: 172 CASCADE, 20 SET NULL, 10 NO ACTION, zero RESTRICT/SET DEFAULT. The ten NO ACTION constraints are the earlier list excluding guilds.owner_account_id. A separate catalog read found no foreign keys declared on public.guilds in staging; this is NOT evidence that guild ownership is safe to ignore. Audit guild leadership explicitly, and re-run the schema inventory against current production before approving a release (the previous production count was a different environment/date). No personal records were read.

Blocker policy decisions still needed:
- event_dungeon_completions_v1.account_id: erase personal completion records and retain only justified non-identifying aggregates.
- reward_gift_campaigns_v1.actor_id and all ops actor/assignee columns in the earlier list: preserve legitimate operational history without retaining unnecessary personal data; do not cascade entire campaigns or support history by default. Design and review the retention/anonymization contract first.
- Also audit indirect relations, unkeyed account references, Storage ownership, guild leadership, external receipts, and current feature schemas. A foreign-key inventory alone is not proof of erasure completeness.

### Native Apple sign-in erasure contract

Apple's App Review Guideline 5.1.1(v) requires in-app account deletion. For Apple-linked accounts, revoke the associated Apple tokens using the Apple REST API. See https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple and https://developer.apple.com/documentation/signinwithapplerestapi/revoke-tokens. The current native Apple ID-token login does NOT acquire/store a server-side Apple refresh token; this is a public-release blocker, not solved by unlinking the Supabase identity.

Proposed sequence (not implemented):
1. User initiates deletion inside Settings > Data & Privacy, sees irreversible consequences and subscription-management guidance. Capture exact current account UUID and request a fresh provider-appropriate reauthentication plus typed confirmation. Include guest account deletion; do not require a guest to create a permanent account solely to delete it. Do not use a client-supplied target UUID as authorization.
2. For Apple-linked accounts, collect a fresh Apple authorization code when feasible, transmit to an authenticated server-only endpoint, verify token signature/audience/issuer/expiry/nonce and subject against the account's existing verified Apple identity, and exchange the one-use code with Apple. Never log codes, tokens or secrets; keep the Apple signing key and any necessary encrypted revocation material server-side. A native ID token alone cannot revoke authorization. Design the retry and one-use code failure paths explicitly.
3. Persist an idempotent deletion job and fence new gameplay writes and account access, then revoke Apple credentials, revoke Supabase sessions, remove owned Storage objects and resolve dependency policies. Verify server-side outcomes before hard deletion. Existing JWTs can remain valid until expiry: sensitive operations must enforce the deletion fence/live session, not only JWT signature. No arbitrary admin deletion endpoint exposed to clients.
4. Distinguish retryable external failures from permanent lack of revocable Apple tokens. Apple's TN3194 requires fulfilling deletion even if tokens/code cannot be obtained; document the fallback, provide Apple's manual authorization-management guidance, and do not indefinitely block account erasure behind the provider. Keep minimized, non-secret audit receipts only as justified.
5. Verify the exact account's erasure and absence of residual ownership; only then report completion, clear local credentials/cache, and return to account entry. Subscription cancellation remains a separate store-managed action. Preserve no active entitlement on a deleted account without an explicit restoration/retention policy.
6. Test on disposable staging accounts only: Apple-linked, email, Google and anonymous users; wrong subject, stale session, cross-account code, duplicate code, cancel, expiry, provider timeout, interrupted retries, active guild owner, purchase records, storage ownership, and old JWT requests. Require review of all data dependencies, recovery tests, native QA and privacy text before release.

No Apple secret, authorization code, user record, migration, destructive function, account deletion, or provider setting was changed during this audit. Actual erasure and Apple token revocation remain unimplemented.

## 2 December 2026 — reconciliation and iOS request-intake corrections

- Reconciled the original request-only branch with current main; preserved the disabled release flag and original migration name. Migration ordering still needs review before any application.
- Authenticated guest accounts can request deletion without account linking. Existing active-session and server-derived owner checks remain mandatory; unauthenticated callers still cannot submit. The earlier rollback-only checks above predate this change and must be repeated with disposable linked and guest identities.
- Cancellation racing against review returns the full current request receipt instead of an incomplete active status. Test the transition in a concurrent staging transaction.
- Added separate store subscription guidance and native-platform subscription-management links in all eight UI languages. Deleting a VELDRYN account does not cancel subscriptions.
- Updated source-contract tests (including quoted locale property parsing). These are not a substitute for staging RPC, native UI or concurrency tests.
- Apple review guidance: https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion . Guest accounts must also support deletion. A manual fulfillment process can be acceptable when users are told the expected completion time and receive confirmation of actual deletion; the disabled support-only panel is not release-ready. Completion service, retention decisions, provider revocation, completion timing and confirmation remain required.

No production deployment, data erasure or migration application was performed.

## 2 December 2026 — erasure dependency audit and disposable SQL validation

Catalog-only checks of current staging and production show 205 direct Auth FKs (175 CASCADE / 20 SET NULL / 10 NO ACTION) and 201 (170 / 20 / 11) respectively in public/private/storage. Production has a non-nullable guild owner FK absent in staging. Both environments have guild owner/member columns, event completion owner and Storage owner/owner_id columns. Storage ownership is not represented by direct Auth FKs in either environment. The two environments are not interchangeable for erasure testing.

Of the ten shared NO ACTION constraints, six operational actor/assignee columns permit NULL; four required non-null columns are gift campaign actor, event completion account, support case creator and support note creator. Production's additional guild owner column is non-null. Never blanket-cascade campaigns, support history or guilds; retention, ownership transfer and event reward settlement need explicit reviewed policy. No actual user rows were read.

The intake guard now lives in the private schema, checks explicit session not_after expiry, and denies direct execution by anon/authenticated/service_role; service_role receives only queue SELECT even under broad default grants. The isolated PostgreSQL 17 CI test uses synthetic Auth tables/claims only and exercises roles, request ownership, expired/revoked/cross-owner sessions, guest requests, duplicate receipt, cancellation/reopening, review race outcome, and preservation of both test users. It does NOT validate signed JWTs, real Supabase PostgREST integration, concurrent scheduling, fresh reauthentication, or permanent erasure. No migrations applied, no production or staging data changed. Require exact-head CI and migration-order review before further work.

## 2 December 2026 — guild departure reference and CI correction

The initial disposable SQL test failed because the session guard's regular expression erroneously required a sixth UUID segment. Corrected to canonical 8-4-4-4-12, without relaxing owner or expiry checks; fresh CI required.

The existing social succession migration (20261018000120_social_departure_succession.sql) uses server-authoritative activity within 21 days, officer priority and oldest joined member/UUID tie-break. The new isolated reference model in backend/tests/fixtures/guild-erasure-plan.mjs applies that ranking to account departure, excluding missing or deletion-pending successors and failing closed on inconsistent ownership, duplicate membership or missing activity evidence. Ordinary members leave without changing ownership; sole-member guilds and guilds with no eligible active successor go to review, never automatic disband. This conservative fallback requires an operational policy that resolves the request promptly; it must not become an indefinite barrier to account deletion.

The model does not mutate guilds or approve erasure. A future database worker must use a server-approved job, fence account writes, lock guild and membership rows, revalidate all assumptions and perform transfer/departure in a transaction compatible with every current guild mutation path. Audit party leadership, bank, quests, projects, invitations, pending rewards and leadership-history retention. The current history FK cascades when either named account is deleted; preserving justified history needs a separate reviewed retention design. No reason-code changes, live migration, actual transfer, or user deletion in this pass. Tests are synthetic.

## 2 December 2026 — transactional guild-departure prototype

Previous deletion-intake SQL and guild reference CI passed on 5966935b. This follow-up adds disposable PostgreSQL-only transaction fixtures, not a migration or deployed worker. An approved and write-fenced synthetic job is mandatory; the function derives its actor from the job, selects an active successor under a fixture-wide writer lock, updates owner and role, removes the departing member, cancels only their pending invitations and inserts an idempotency receipt in the same transaction. The synthetic tests cover rollback, replay, officer ranking, active/deleting candidate exclusion, invitation isolation, ordinary departure, missing membership, and preserving all guild XP/bank gold/accounts. The coarse table lock is deliberately only for disposable CI; it is not appropriate for production traffic. The synthetic job does not implement a real authorization or write fence. No production lock contract, concurrency race proof, data retention decision, active party/dungeon settlement or actual account erasure is provided. Sole/no-successor cases require timely reviewed resolution, never automatic disband. Require fresh CI, production lock-order audit, authoritative account/party/bank/reward handling, and staging rehearsal before deployment.

## 2 December 2026 — account-wide party and dungeon preflight

Guild transaction CI passed on 822ee58c, including both reference and PostgreSQL jobs. A catalog-only comparison found 55 matching relevant public foreign keys in staging and production. Critical shared-data risks: parties.leader_account_id and expedition_runs.created_by both cascade from auth.users, while contracts, party reward entitlements, co-op reward entitlements and many other run projections cascade from their shared parents. expedition_runs.controller_account_id is nullable/SET NULL, but created_by is non-null and CASCADE. Both leader_character_id and party_members.character_id have restrictive character FKs. Historical parties and completed hosted runs can still own other players' reward receipts; active membership alone is not sufficient.

Added the parameterized read-only account-wide query backend/online/account-erasure-social-preflight.sql, with synthetic CI covering account and alternate-character associations, historical and active parties, hosted/controlled/echo-source runs, deduplication, other-player claimed/unclaimed rewards, live queue tickets, ready checks and slots. It emits aggregate counts/status histograms, not row contents. It does not authorize or execute deletion, and is not mounted as an RPC. Both a non-existent account and an empty snapshot are not proof of readiness; future worker must authenticate its job, fence writers and revalidate under correct locks. CI fixture demonstrates a hosted-run reward cascade in a rolled-back disposable transaction only.

Party departure must preserve leader/account/character integrity, using the existing oldest remaining member succession rule and excluding accounts already undergoing deletion. Historical shared parties with no safe successor must use a reviewed ownership/retention strategy instead of hard-deleting their parents. Active runs and outstanding claims require authoritative settlement or safe handoff, not fabricated rewards or blanket cancellation. For completed hosted runs, design privacy-preserving owner detachment or archival that retains other-player reward claims and idempotency receipts; do not arbitrarily assign historical creation to another player. Existing character_delete_coop_guard_server_v1 and online-coop/party-account lock namespaces are starting points, not proof of full account fencing. Audit all additional indirect FKs, chat, logs, hidden features and write paths. No live query execution against player rows, database modifications, migrations or actual cleanup in this pass. Fresh CI and staging integration remain required.

## 2 December 2026 — dungeon creator retention candidate

Social preflight CI passed on 35df3f7d. Current staging and production both confirm non-null expedition_runs.created_by with ON DELETE CASCADE and statuses active/completed/failed/abandoned. The reviewed SQL candidate (docs/operations/account-erasure-dungeon-retention-candidate.sql, intentionally outside migrations) changes that FK to RESTRICT and permits creator detachment only for terminal runs. It is intentionally not ON DELETE SET NULL: direct Auth deletion must fail until a trusted worker explicitly reconciles each run. Active runs and reactivation of detached runs remain blocked. Never reattribute historical creation to another player.

Disposable PostgreSQL test checks exact old FK shape, direct deletion rejection, active detachment rejection, transaction rollback, terminal detachment, and preservation of run IDs plus all other-player claimed/unclaimed reward payloads and idempotency receipts after synthetic creator deletion. This does not authorize or implement a real deletion worker; fixture status transitions stand in for a future authoritative settlement. Before generating a migration, audit null-created_by consumers (legacy read policies, creation/telemetry, rematch, controller/echo, reward settlement, reports, active run recovery), all indirect FKs, and real worker fencing and retention rules. Ensure receipt preservation and privacy minimization beyond the fixture, including JSON payloads, actor references and event completion blockers. Run lock-time/deployment review and rehearse both schemas with disposable data. No live DDL or player deletion performed. New CI pending.
