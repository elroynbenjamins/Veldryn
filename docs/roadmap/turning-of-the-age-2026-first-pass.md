# Turning of the Age — 2026/27 Remembrance Festival

Status: revised owner-approved direction; foundation in development. This supersedes the original Chronicle Rite, dungeon and pre-launch teaser plan. The legacy content is intentionally not released. Do not enable the production event until the Remembrance-specific server and mobile release gates pass.

## Approved UTC schedule

- Dec 29, 2026 00:00: shop opens; personal Chronicle is sealed until reveal.
- Dec 31, 2026 00:00: freeze and reveal the 2026 account Chronicle. Statistics exclude activity on Dec 31 and later.
- Jan 5, 2027 00:00: end of festival; claim-only window begins.
- Jan 8, 2027 00:00: all vouchers expire (three claim-only days, Jan 5–7). Chronicle remains privately accessible in Account archive.
- No New Year pre-launch teaser or pet reveal. Calendar dates may remain visible. In-event Chronicle countdown is permitted only from Dec 29 until Dec 31.

## Remembrance Shop

- One pet voucher, one companion voucher, two emote vouchers per account per season. No purchase, currency, grind, character-level gate or previous festival participation required. Accounts created before Jan 1, 2027 qualify for 2026; newly eligible accounts can redeem during the remaining window.
- 2026 eligible origins: The Veilbreak (EVT_ANNUAL_010_2026) and Frostfall (EVT_ANNUAL_012_2026), released collectibles only. Include verified drop-only, milestone, discovery and shop collectibles; exclude unreleased assets, unrelated rewards, consumables, premium-exclusive items not offered by the event, and all old Turning-specific rewards.
- Display every eligible item with its original event, art, name, rarity and details. Owned items visibly locked; choose two distinct unowned emotes. No replacement currency if a category is already complete.
- Future annual catalog should be frozen from that year's actually released event collectible lists, not inferred from planned calendar or all authored assets.
- Authoritative backend must bind account to authenticated identity, verify enabled event and UTC window, verify a season-specific reward allowlist and canonical cross-event ownership, atomically lock the account/season, decrement the appropriate entitlement and grant the canonical account-wide collectible in one transaction. Retry must be idempotent and not consume a voucher on duplicate ownership, failure or concurrent redemption. Never trust a client-supplied count, time, account ID, reward kind or grant payload.

## Adventurer's Chronicle

- Private account-bound recap aggregating all characters with server-verified records. Show account creation date, monsters defeated, ore mined, wood collected, fish caught, herbs gathered and crafting totals only when complete and trustworthy. Optional character counts and favorite activity if verifiable.
- Exclude active days for 2026. Include active days from 2027 once reliable coverage exists. Do not claim exact playtime from presence estimates, or infer idle/inactive time from missing records.
- Build an immutable annual snapshot as of 2026-12-31T00:00:00Z using timestamped authoritative records; no post-cutoff activity. Capture necessary cumulative counters at the boundary if historical records cannot reconstruct them; label partial coverage or omit incomplete metrics. Do not expose data early even through APIs. Archive per account and season with no public ranking.
- Before reveal, show sealed Chronicle, warm celestial theme and server-time countdown. No personal values or hidden payload. After reveal, show actual values or an honest pending state if snapshot settlement is delayed.

## Implementation and gates

1. Retire old teaser UI and old gameplay plan; keep existing schedule and production disabled.
2. Add reusable season and voucher policy, boundary/ownership tests (foundation; policy is not a grant implementation).
3. Audit exact eligible released collectible IDs and canonical account ownership paths; freeze server-side catalog.
4. Implement transactional account-wide entitlements, redemption receipts, authorization and concurrency/retry tests.
5. Verify historical metric sources and implement snapshot generation, private read/reveal gate, archive and missing-data behavior.
6. Build compact two-tab Event UI (Your Year / Remembrance Shop), voucher confirmation, owned locks, sealed countdown, archive entry; localize supported languages and reuse original collectible art.
7. Validate legacy event modules cannot activate: no daily/weekly tasks, currencies, dungeon, new pets/companions/emotes, community projects or shop grind. Preserve Veilbreak/Frostfall ownership and prior claims.
8. Test staging, cutoff boundaries, account switches, duplicates, simultaneous requests, replay, disabled event, future year isolation, small mobile screens and accessibility; only activate after explicit release approval.

Production schedule was verified Dec 1; do not reapply the historical schedule migration against enabled events. No production changes are part of the foundation branch.

## Dec 1 data and integration review (read-only production)

- The online gameplay receipt table currently retains online_game_v1 records from Nov 24 14:41 UTC onward (8,760 at review), not the complete year. The legacy idle_claim_receipts table and private V40/V45 receipt sources were empty. The private realm_deeds_daily_v1 aggregate has October/November history but deliberately stores no account IDs; do not apportion realm totals to accounts.
- The authoritative account state contains combat.total_kills on 362 accounts and profession.actions_completed on 210 at review. The latter is combined gathering/crafting actions, not item quantities; do not label it ore, logs, fish or crafted items. Neither counter alone proves complete yearly coverage.
- Proposed metric collection: freeze a private per-account UTC settlement accumulator sourced from server_action_receipts, backfill retained records before pruning, then capture new unique receipts in the same commit. Reuse/audit private.realm_deeds_extract_online_v1 for primary resource quantities; verify fish IDs explicitly, extend herbs/craft/time only against canonical settled outputs. Count settlement date (not device time); no co-op kill attribution until participant semantics are approved. Never combine overlapping counters/receipts. Store source/coverage; for 2026 display tracked totals honestly or omit them. Retain the immutable snapshot after voucher expiry.
- Snapshot finalizer needs a transactional cutoff: lock ingestion/finalization to exclude settlements at or after 2026-12-31T00:00:00Z, allow delayed materialization from frozen historical inputs, and never reconstruct from mutable post-cutoff live state. Account creation is from auth.users.created_at, not local save creation. Accounts created on Dec 31 may redeem vouchers but have no pre-cutoff Chronicle.
- No event release provenance was found in the queried legacy event_progress/event_drop_receipts or exact-target audit rows. Do not equate configured dates with actual release. Require a reviewed durable server-side source release record for each event before enabling its offers. Frostfall remains pending actual release evidence.
- The server source handler now routes only the strict event_remembrance_redeem intent through existing authenticated receipt replay/versioned gameplay commit when a trusted remembranceAuthority provider is injected. Production edge wiring remains hard off; the provider, durable provenance, generated bundle rebuild and real DB concurrency/staging test remain required.
- The Chronicle private read contract rejects wrong account/year/cutoff and misleading coverage, strips activeDays in 2026, serves sealed metadata without reading snapshots, and retains archive-ready results. Database writer, private repository and UI are not yet integrated.

## Storage implementation candidate

The private SQL draft and disposable extractor tests are under `docs/roadmap/remembrance/`. They are deliberately outside the automated migrations directory. The draft uses receipt-level uniqueness, canonical primary resource allowlists, an insert trigger paired with locked backfill, strict UTC cutoff checks, account/year snapshot uniqueness and an idempotent finalizer. It reports only tracked regional/online settlement outputs as partial; absent metrics are omitted. No active days, estimated time or unverified crafting counts are materialized. Source QA history, actual item-output attribution, cutoff lock contention, service-only read adapter and scheduler still require staging validation. A pre-cutoff capture installation is essential because production prunes receipts. The previous head has nine successful CI workflows and two bundle-parity failures (generated gameplay and co-op bundles must be rebuilt with `node tools/build-online.mjs` after backend dependencies are installed). No generated files were manually modified or production changes applied.

## Private transport and archive pass

- Authenticated gameplay GET views `remembrance` and `remembrance-archive` use the verified bearer identity; ordinary gameplay responses, receipts and memory/disk save caches do not include the Chronicle. Server-side durable release attestation is mandatory before fresh redemptions or private views; expired vouchers do not disable an archived Chronicle.
- Mobile screen-scoped provider is opt-in via `EXPO_PUBLIC_REMEMBRANCE_2026`; Edge authority is independently opt-in via `REMEMBRANCE_2026_AUTHORITY`. Neither is enabled by these commits. Account changes invalidate pending private reads. Account settings displays a verified ready Chronicle.
- Service-only authority/read SQL candidate and disposable PostgreSQL fixture committed under docs/roadmap/remembrance. The fixture tests exact candidate installation, receipt pruning/replay, roles, pre-reveal guards, and uses an explicitly synthetic clock for future-cutoff finalization. It is not production or a full-schema staging test. An actual two-session cutoff/lock and representative load benchmark remain release gates.
- Deployment order: confirm candidate CI, full-schema staging and QA attribution; approve/promote SQL and capture before cutoff; rebuild both generated Edge bundles and verify final SHA; attest actual source festival publication from verified evidence; configure explicit Edge/mobile flags only after integration; attest actual Remembrance publication at launch; finalize after midnight UTC via approved scheduler. No automatic release attestation or production enablement is performed by these files. Keep source and UI disabled if any gate fails.

## Concurrent settlement and redemption validation pass

- Read-only live schema review confirmed `server_action_receipts` has unique key (account_id, action, idempotency_key), non-null created_at/response and an indexed online-game receipt timestamp. The live `commit_online_game_guild_pve_v1` delegates to `commit_online_game_server_v1`, which takes the same account advisory transaction lock and locks the single account state row, validates the account revision and wallet, then persists state and receipt in one transaction. The commerce projection preserves unrelated account JSON properties. This verifies the structural basis of the CAS integration, not a live redemption test.
- At review the retained online-game receipt range was Nov 24 19:41 UTC through Dec 1 20:22 UTC (8,750 records); the earliest retained timestamp has moved since the previous audit. Preserve the remaining receipts promptly once capture passes its release gates. Continue to omit ambiguously attributed or unverified rewards and label all 2026 receipt-derived totals partial.
- No separate Supabase staging branch was returned; default project only. No test writes to production.
- Added a real two-session disposable Postgres test that holds a receipt insert transaction open, checks pg_blocking_pids to prove the finalizer waits, confirms the committed receipt is included exactly once, and tests a synthetic post-cutoff backdated insert and immutable finalizer retry. Also added a mock transport race where two different companion redemptions load the same revision: one CAS commit, one conflict, no second grant on fresh retry and safe receipt replay.
- Latest earlier CI attempts were cancelled by superseding branch commits; new concurrency test execution and generated bundle parity remain unverified. Keep candidate in draft and capture SQL out of automatic migrations until disposable and representative full-schema tests pass. A full production-equivalent database concurrency test still remains a separate release gate.

## December 2 — staging release rehearsal checkpoint

- Merged UI/food-stat integration at 8fceb3aa; exact artwork and nine firework origins included. Hosted staging gameplay v39 and coop v41 deployed; three unauthenticated route probes returned HTTP 401. Production gameplay deployment remains separate.
- Real staging Auth settings request returned HTTP 200, but omitted the anonymous provider indicator. A disposable tagged signup probe returned HTTP 422 `anonymous_provider_disabled` (no session and zero tagged accounts created). This is a verified configuration blocker, not a gameplay exception. The management connector does not expose Auth configuration updates. Enable anonymous sign-ins in the **staging** Authentication provider settings, or use an existing dedicated staging password account. Never change production Auth for this rehearsal.
- Staging EAS profile now compiles `EXPO_PUBLIC_REMEMBRANCE_2026=true` (including inherited staging iOS profiles); production/development/preview unchanged. Edge secret `REMEMBRANCE_2026_AUTHORITY` remains independently controlled and unverified. No source release attestations or live event activation added.
- Optional existing dedicated-account smoke: set `ONLINE_SMOKE_REMEMBRANCE_SEALED=true` alongside the existing staging-only credentials and explicit write confirmation, then run `pnpm --dir apps/mobile test:online-staging-smoke` **before festival publication**. It first verifies both private GET routes return only the authenticated account ID and null view, Cache-Control no-store, and reject POST. Then existing idle-account no-op settings/replay/co-op checks run. This does not prove enabled future redemption or native rendering; do not claim that until separately rehearsed. Never log tokens or use a real player account.
