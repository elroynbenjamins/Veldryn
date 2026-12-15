# World Boss 2.2 — integration handoff V142

Status: unmounted branch candidate, not approved for staging or production.

## Assembly

`backend/review/world-boss-staging-assembly-v142.ts` is the single
composition point for authenticated point-mode requests, existing-mode
activity fences, normal gameplay gathering bridge, bounded delivery and
operator cycle provisioning. The raw runtime and legacy fixtures are not
the release entrypoint. No public scheduler or gameplay handler is registered.
The assembly requires explicit staging identity and authority; V120 raw
save-only adapters are not automatically used as certified economy ports.

## Required host implementation

| Area | Source / contract | Required evidence before enable |
| --- | --- | --- |
| DB | runtime V110, external guards V137 and erasure/retention V143 release candidates | Applied only to staging after review, private schema/RLS/ACL, exact writer and trigger inventory |
| Session | existing verified auth provider; gateway V131 | Verified token to account, erasure fence, no client account or operator commands |
| Activities | V136/V137 | Regional/story and remaining combat custody, reciprocal start/stop/claim/switch/queue writer locks; no constant idle |
| Gameplay | V138/V139/V141 and backend/online/gameplay.ts | Same canonical prep, hash, response, contributions, commerce policy, routing of every affected normal writer; internal switch namespace and revision jump |
| Economy | point debit/read, premium shop, resource delivery | Canonical storage routing, wallet & premium projection, native wardrobe, exact once write/readback and erasure protection |
| Jobs | V133, V123, V144 | Independently verified operator authority; separate default-off recurring-job opt-in; current/next canonical cycle check, bounded delivery and aggregate health; approved first forecast/HP and contributors |
| Privacy | all 15 private tables, local V134 journal | Verify V143 Auth cascades and shared erasure gate provisioning/coordinator, character deletion custody and confirmed local journal cleanup; preserve event history and pending grants |
| Client | V134 hub and typed transport | Real host mount, session/recovery/versions, all screens verified on device |
| Assets | three boss families, three gathering sets, three cosmetics sets | Real registered artwork/ownership/localization, no placeholders for sale |
| Validation | exact release branch head | Compile, targeted contracts, concurrency/idempotency and offline-cap tests, staging device QA |

## Operational sequence

1. Review exact schema and existing writers; keep all release flags false.
2. Build the actual host adapters and account-erasure contract; validate normal
   save/commerce authority and transaction semantics. Do not copy raw review
   writers as production certification.
3. Apply candidate SQL to staging only after approval. Run the read-only
   schema inspection and independently establish host evidence. Missing
   schema or host evidence must block assembly.
4. Configure the approved Monday UTC launch, HP targets, expected contributors,
   first forecast, and secret; provision one intended cycle through operator
   access only. Do not automatically create events from player traffic.
5. Connect authenticated developer UI and normal command routing; enable
   operator-owned bounded worker schedule only after grant delivery proof.
6. Run exact-head checks and staging QA, then prepare rollback and release
   approval. Do not drop schema to roll back after players earn rewards:
   disable ingress and scheduling first, preserve receipts and ownership.

Structural readiness is not release approval. No commands were executed
against a live database in V142. No checks have been run.

## V144 scheduler handoff

No scheduler is registered. After staging proof, the operator host can invoke `operatorJobs.calendarTick()` hourly and `operatorJobs.rewardTick()` once per minute (provisional cadence; measure actual queue volume). Keep their invocations independent so calendar conflicts do not stop pending rewards. A tick checks only the current and next imminent cycle, provisions within one day before start or during preparation, and flags missed preparation or policy mismatch for manual review. No historical catch-up or event deletion. Health exposes only aggregate pending, due, blocked and oldest due age. Monitor blocked accounts, metadata failures and fault reporting failures; never bypass the erasure fence. Actual scheduler registration, operator identity, timeout/cadence tuning, multiple-process overlap and late-boundary tests remain required.

## V145 actual gameplay-handler boundary

The existing `backend/online/gameplay.ts` now accepts an optional server-owned `worldBossGameplayDispatch` port. The V142 assembly supplies it, using the same extracted canonical hash and reward/contribution projection as the ordinary handler. Selection is exclusive per account, before dedicated mutation paths; selected accounts never fall back to ordinary REST writes. Private-grant/QA mode and unsupported commands remain blocked. Expected save version is checked again inside the candidate transaction, after receipt recovery. Full response only, not compact wire, until revision handling is verified. The actual `edge.ts` still uses REST RPC calls and does not install this port. A real direct SQL transaction host, authoritative same-connection save preparation, ordinary writer coordination, canonical commerce compatibility, quest telemetry parity and GET/preview integration remain mandatory. Account selection must not change during an unresolved request. Do not select real player accounts for this narrow candidate.

## V146 transaction and art handoff

`backend/review/world-boss-pg-adapter-v146.ts` implements the one-connection transaction contract against a host-supplied private PostgreSQL pool, with explicit READ COMMITTED, local timeouts, command-tag validation, rollback, rejection of concurrent/escaped transaction queries and discard on uncertain commit. No driver dependency, credentials, actual connection or Edge registration added. The host must provide a compatible dedicated pool and certify normal preparation, exclusive writer routing, receipt recovery and commerce. See `world-boss-artwork-inventory-v146.md` for exact branch registrations and remaining artwork verification. Collection preview now uses the 20 registered gathering icons instead of glyphs where available.

## V147 shared preparation

The existing handler and V142 assembly share `gameplay-state-preparation-v147.ts`. The assembled candidate calls actual `load_online_game_server_v1` and applicable guild/scouting projection RPCs on the same connection as settlement. Checks revision, character, wallet, activity and load clock; SQL errors fail closed. Real pool mounting, stable account selection, combat/commerce policy, cross-writer exclusivity, event-window races, preview and exact-head validation remain required. Host supplies server-owned preparation flags and randomness, not a second projection implementation.

## V154 consolidation: authoritative account cohort and one commit path

Source inspection matched `read_online_game_receipt_server_v1(uuid,text)` and `commit_online_game_guild_pve_v1(uuid,bigint,bigint,text,text,jsonb,jsonb,uuid)` against checked-in migrations; the load and optional scouting/winter RPC signatures are checked at readiness when their flags require them. Structural readiness also checks schema USAGE/CREATE isolation and the current connection's EXECUTE rights. Authenticated gateway and gameplay preview now require the same explicitly selected staging account cohort as gameplay execute; valid auth alone cannot enter this candidate. `lockedSave` reads the real character wallet on the locked connection and rejects mismatched character gold. Claim/start/tool, queue, and roster-switch settlement reuse the same standard commit + persisted receipt + save readback. Preview checks erasure authority. Receipt lookup precedes current command classification. No pool is mounted, no actual schema inspection executed, and the candidate remains a narrow gathering-only writer, not a fully compatible gameplay replacement. Host still must supply trustworthy account selection and reciprocal write protection, commerce eligibility, and real same-connection authority.

## V155 database consolidation

Canonical unapplied SQL order is documented in `world-boss-database-release-v155.md`: V110, V137, V143 (includes V144 eligibility), V155. Fixed a malformed SQL function delimiter. V155 adds account-wide reservation uniqueness, point-event policy and monotonic counter guards, FK lookup indexes and required structural readiness. Destructive and reciprocal-guard rollback scripts now refuse any nonempty candidate schema. None of the SQL was executed; existing actual host and erasure prerequisites remain mandatory.

## V156 release gate checklist

See `world-boss-release-checklist-v156.md` for the consolidated remaining gates. Deterministic unsupported preview commands, untracked legacy activity and unsupported queues now use a shared pre-mutation rejection class after receipt lookup; the HTTP gateway maps only that class to definitive 400. Idle claims/stops and idle-rule changes run through the verified gathering bridge. Actual broader ordinary gameplay routing and commerce coverage remain unimplemented; do not activate for real accounts. Unknown failures remain retryable, with no REST fallback.
