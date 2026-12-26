# Party formation production candidate: selected-only normal Android route, not deployment

This work does not deploy anything, enable any database feature, change required app versions, or replace `coop`. It prepares a **separate** function named `party-formation` for the production project. The existing private staging rehearsal still rejects production, and the canonical gameplay, co-op, Choice and World Boss artifacts have not changed. The new function is disabled in `supabase/config.toml`, absent from standard deployment workflows and explicit deployment function lists. An owner-approved separate release is required.

## Exact transport boundary

The generated function pins `SUPABASE_URL` to the production project origin and refuses startup on staging/other projects. It also refuses incoming requests whose host is neither that project nor `edge-runtime.supabase.com` (with or without a region in front): a hosted function does not receive the public `https` origin, it sees one of those hosts, usually over `http`. The app sends `x-region: eu-west-2`, which gives `eu-west-2.edge-runtime.supabase.com`, so the hosted check after deployment must send that header too. The live gateway smoke must still call `capability` once after deployment, before anything is opened. It uses the repository's existing Supabase Auth `/auth/v1/user` and app-release policy verifier with the server-only service role. Only `/party-formation/v1/{capability,status,start,loadout,strategy,test}` (with the normal `/functions/v1` gateway prefix also accepted) is reachable. No generic co-op handler is bundled or dispatched. Unknown paths fail before Auth/RPC. Only the exact Party RPCs are allowed; current event reads are fenced by the requested versioned B event before simulation or loadout freeze. There is no client-supplied compiler flag. Raw stats and hidden seed/guard metadata never leave the service projection.

- `GET capability` is **read-only**, using the stable SQL status and formation source. It advertises the version and whether new B starts are available. When creation is paused, an already-reserved B event still routes to the dedicated service while its authority and selected account scope remain active.
- `GET status?eventId=…` may perform the existing deterministic missing-loadout refresh, daily path encounter or finale settlement, scoped to that current immutable B event. It will not process an unrelated single-boss event. A concurrently changed event fails closed.
- `POST start` requires the exact B version and existing selected-member, party-size and leader SQL checks. `loadout` and `strategy` are scoped to the current B event; existing revision, custody and strategy CAS rules apply. Selection retries use the saved-snapshot CAS and exact no-op receipt. The serialized B start returns the existing event for the same story/difficulty (ignoring a newly planned seed or order list); an incompatible or changed intent is denied. Canonical Start cannot replace an active B or start a legacy event while selected B admission is enabled. Never use Start as a tester reset. Existing rewards and replay rows retain their historical ruleset.
- Enrollment, donations, daily votes, reward claims, rankings and shop remain on canonical co-op. Daily one-enemy combat is resolved by dedicated status but uses the existing daily encounter rules; B Ward/Penetration policy applies only to the new versioned formation finale. Donations and shop continue to use their existing durable request journal on the same canonical route; no duplicated cross-route mutation occurs.
- Dedicated tester controls default **off**. Existing tester commands such as next day or finale again are not automatically idempotent. Explicitly enabling them for a controlled rehearsal requires status read after uncertain response before a human retry; do not enable them on the production candidate until an atomic server receipt is added and verified. They are unnecessary for real-time selected-party events.

The normal production Android profile explicitly sets `EXPO_PUBLIC_PARTY_FORMATION_ROUTE_V1=true` in Android platform env only. iOS and staging remain off; the optional internal track can use the same selected-only routing. It can derive only the exact production sibling of the configured canonical `coop` URL. With the opt-in unset, existing older-client and private staging transport remain unchanged. The opted-in client only requests Party status after explicit positive server selection and current party membership (or an earned historical claim). Dedicated capability contains a read-only B lobby only for the authorized, eligible party with no existing event; existing immutable B status stays scoped. An absent, disabled, unreachable, old, denied or legacy-only capability hides the mode; no legacy status or Start fallback. Explicit B Start carries its version, with no second-route mutation after a timeout/404. Test action failures require authoritative status read before another test action. This public switch is only routing metadata; the server and database still independently authorize every operation.

## Preparation commands (offline, no deploy)

From the full exact repository checkout and frozen backend/mobile lockfiles:

```sh
node tools/build-party-formation-production.mjs I_UNDERSTAND_PARTY_FORMATION_PRODUCTION_CANDIDATE_ONLY
node tools/build-party-formation-production.mjs I_UNDERSTAND_PARTY_FORMATION_PRODUCTION_CANDIDATE_ONLY --check
node tools/verify-gameplay-edge.mjs
node tools/verify-choice-edge.mjs
node tools/build-world-boss-edge.mjs --check
node tools/tests/party-formation-production.test.mjs
node tools/tests/party-event-private-edge.test.mjs
node tools/run-mobile-core-tests.mjs --match party-formation --match party-event
```

Run the strict backend online compiler, the disposable `backend/tests/party-event-selected-lineup-v2.mjs` fixture and the independent real PostgreSQL locking/retry audit. The build tool emits the dedicated bundle and prints exact SHA256/byte size; it contains no credential handling beyond the normal runtime configuration and performs no network/deployment work. The test verifies pinned project and inbound origin, wrong-project denial, old version, Auth, gate off, selected denial, scoped status, hidden intel, default-disabled tester controls and no canonical byte changes. The disposable selected-lineup fixture loads the actual generated dedicated artifact, mocks Auth only and runs service RPCs against PostgreSQL. It advances fixture time through the ordinary path-open/finale-due workers with player tester controls off; enrollment, donation receipt replay, daily encounter and reward repeat exercise the real split transport.

## Normal production Android AAB (selected features remain private)

The normal `production` profile retains the real project, application ID, production release channel and Google linking. Its Android environment enables the dedicated Party route and disables dotenv. The Android-only `party-formation-play-internal` profile is an optional additional **store AAB** test track, not a required second build.
If using the optional additional internal test track, do not confuse Google Play Internal testing with EAS internal distribution
(APK); the latter may have an upload/signature incompatible with an existing
Play-installed app. The marketing version remains unchanged, and there is no separate automatic submission for the optional internal profile. iOS,
including the first public iOS release, remains unchanged. This is not a
TestFlight invitation or iOS build instruction.

No command below starts a signed build unless explicitly approved. On the exact
reviewed private commit (verify clean checkout, combined source SHA, and the
private Party tree/artifact), run these local checks first after installing the
existing frozen dependencies:

```sh
node tools/tests/party-formation-internal-profile.test.mjs
node tools/run-mobile-core-tests.mjs --match party-formation --match party-event
node tools/tests/party-formation-production.test.mjs
node tools/build-party-formation-production.mjs I_UNDERSTAND_PARTY_FORMATION_PRODUCTION_CANDIDATE_ONLY --check
node tools/validate-app-build.mjs
```

With owner-approved Expo and Play Console access, verify the existing EAS
project/application ID and signing credentials (do not create a replacement
keystore), current EAS remote Android version code, and highest version code
already assigned or uploaded on **all** Play tracks.
The next auto-incremented code must exceed both. The marketing version remains
2.0.7; do not modify any public required/minimum release policy. Use only a
read-only version check before owner approval for the build:

```sh
cd apps/mobile
npx eas-cli@23.2.0 whoami
npx eas-cli@23.2.0 build:version:get --platform android --profile production
```

If the remote counter lags Play, stop and have the owner approve reconciling
it; do not overwrite or guess a build code. Check build quota, expected
production environment and profile resolution before submitting an EAS job.
Only after separate approval and a clean exact checkout, issue an Android
build without automatic submission:

```sh
npx eas-cli@23.2.0 build --platform android --profile production --non-interactive
```

Record EAS build ID, exact commit and built native version/code, signed AAB hash,
and confirm the embedded source fingerprint and route opt-in. A completed EAS
build is not a Play test release. After explicit approval, upload that exact AAB only to the owner's approved Play track and verify the resulting track/release. No automatic submission or publication; public distribution of the ordinary app is separate from activating selected modes. Distribution and
server authorization are independent: even someone obtaining this binary must
pass the existing selected account and party gates, private formation switch,
authenticated dedicated service, and prospective mitigation policy.

After installing the exact signed candidate from an authorized Play track, verify the signed app
build details, selected leader/member and non-selected account status, release
policy, auth and production-host gateway registration; a hosted GET capability
must reach the real dedicated route. Verify ordinary Party and World Boss flow, existing authorized Market goods custody/claim rules, and no new mode entry, preview or polling for denied users. Keep tester reset controls off,
verify regular live-time daily paths/replay/claims, do not advance production
time artificially. Monday's timer is only safe after exact hosted migration,
function and client evidence and separately approved intended selected scope.
The existing migration and drain steps below still apply. If the gateway
or signed smoke fails, leave formation creation off and do not start a timer
that needs this unverified client.

Play testers with a higher internal version code generally cannot downgrade
in place when leaving the test; wait for a later eligible public code to catch
up, and finish/safely drain active B events before leaving the internal lane.
Do not uninstall the app as a rollback or revoke tester scope mid-event
without confirmed server synchronization and separately approved recovery.
No signed EAS build, Play upload, profile promotion, live migration, function
deploy or flag mutation was performed in this preparation.

References: [Expo build profiles](https://docs.expo.dev/build/eas-json/),
[Android AAB vs APK](https://docs.expo.dev/build-reference/apk/),
[Android store submission](https://docs.expo.dev/submit/android/).

## Ordered rollout, only after further owner approval

1. Consolidate and verify the exact private Party candidate, canonical parity, signed client build and independent real PostgreSQL migrations/locking audit. Keep public feature activation separate from the normal 2.0.7 binary and the selected-only server gate; an additional internal AAB is optional. Assess the exact deployed DB migration chain, including `20261226130621_party_event_selected_lineup_v2.sql`, `20261226131728_party_event_formation_strategy_v1.sql`, `20261226152000_party_event_mitigation_policy_v1.sql`, their pre-existing Party Event foundation/tester gates, and the real multi-session lock-order repair `20261226152100_party_event_start_strategy_lock_order_v1.sql`, and the serialized old-client/B admission fence `20261226162303_party_event_formation_start_admission_v1.sql` and the final `20261226220000_party_event_immutable_selected_party_scope_v1.sql`. See [the PostgreSQL migration, race and soft-drain runbook](../../backend/supabase/release-candidates/party_event_formation_production_readiness.md). Confirm the selected members' gate/window will remain active throughout the trial and reward claim period. No migration or flag activation is authorized by this document.
2. Separately approve reviewed migrations and the **dedicated** Edge artifact; standard deploy automation must stay unchanged. In a reviewed release checkout/config, explicitly enable only `[functions.party-formation]` and deploy only that function to the pinned production project using the repository-pinned Supabase CLI and exact approved artifact. Do not copy the staging artifact to production, replace `coop`, or deploy all functions. Verify deployed source/artifact hash and endpoint Auth policy. No runtime secrets are committed.
3. Set the server-only dedicated `PARTY_FORMATION_AUTHORITY_V1` (default false) and explicit positive `PARTY_FORMATION_TREE_ACTIVE_FROM_MS` only once the dedicated service is verified. `PARTY_FORMATION_KEYSTONE_AUTHORITY_V1` is independently default false. Leave `PARTY_FORMATION_TEST_CONTROLS_V1` false. Existing generic co-op skill/authority switches are not used by this function.
4. Keep database formation and mitigation switches false until the selected app build can actually reach the dedicated, authenticated production endpoint. Smoke with selected and nonselected accounts, verify no public exposure, correct selected roster and saved loadouts, path votes/full daily encounter, reconnect/retry, finale/reward and historic single-boss compatibility. Only then enable new formation for the intended selected accounts/party (existing SQL gate) and independently approve prospective mitigation. The mitigation flag applies only at new B event creation.
5. The first approved selected-only Monday plan is in [the operator checklist](selected-monday-20261228.md). Keep existing clients on canonical co-op. Only the verified opted-in native app uses the dedicated route. Old clients cannot request B creation or execute B-only combat; shared safe transactions remain canonical.

## Drain and rollback

To pause **new** B creation, disable the private database formation creation setting, not the dedicated compiler/route, selected tester/access scope, tree timestamp or app routing. Existing B events need the same engine, saved snapshot policy and selected account scope until their outcomes can settle, and old results/rewards must remain claimable. Ensure the tester window is long enough; expiring the access gate midweek can strand an event despite the dedicated artifact. Do not turn off authority or deploy a stub while active or unsettled B exists. First inspect active B events, roster lock/attempts, pending path/finale records, rewards and receipts; finish/drain them, or perform a separately approved event cancellation/refund plan. Never roll back by re-running a B result through the single-enemy engine, changing its version/seed or auto-falling back after unknown mutation outcome. Retain the dedicated reader until the new app can safely display historical results; canonical reward receipts remain valid. Roll back the dedicated artifact only after verified drain and approved rollback-source capture. The default co-op artifact is not a rollback target for an active B event.

Reference: [Supabase function routing](https://supabase.com/docs/guides/functions/routing), [per-function configuration](https://supabase.com/docs/guides/functions/function-configuration). This is local implementation and rehearsal evidence, not a live gateway, deployment, signed native client or production migration receipt.
