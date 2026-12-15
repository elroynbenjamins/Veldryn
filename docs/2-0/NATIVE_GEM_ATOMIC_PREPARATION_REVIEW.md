# Native gem atomic preparation rehearsal (review only)

Based on consolidated #2637 head `d8f0a3fbb8c5890d1e24114bd102f283d5a6b744` (43 workflows successful, 3 skipped, known legacy combat synchronization failure #2636). iOS simulator launch/read-only guest entry and Android emulator boot passed; authenticated hosted iOS gameplay was skipped. No production authorization.

The intermediate shop migration inserts an enabled **legacy** SKU; never deploy it independently. Do not edit historical migrations that staging has already recorded. This offline assembler pins the exact five reviewed Git blobs and emits a **single rollback-only SQL transaction**; no connection, activation, deploy, minimum-version changes, or migration-history modifications are performed.

- `node tools/build-native-gem-preparation-review.mjs fresh > /tmp/gems-preparation-review.sql` — only for a disposable database with the pre-chest schema and no relevant migration history.
- `node tools/build-native-gem-preparation-review.mjs chest-prepared > /tmp/gems-preparation-review.sql` — only for a separately approved isolated rehearsal matching the current staging chest schema and history. Skips the three already recorded chest migrations.
- `node tools/test-native-gem-preparation-review.mjs` — deterministic assembly, drift rejection, profile separation and transaction fences.

Read-only environment inspection: staging has all three chest migration records, native chest disabled, no identity helpers or reward-version columns. Production has none of the four migration records, no chest or identity helpers and no reward-version columns. These are point-in-time observations, not permission to execute.

The generated transaction locks affected tables with a short timeout; any mismatch or lock failure must abort, never continue. Postconditions require both issuance gates closed, exact 14 native tickets, correct disabled SKU, immutable version guards/default 1, and service-only gate ACLs. The final statement is ROLLBACK. No production use, no automatic scheduling, no execution against a shared database without explicit approval. A successful rehearsal is not a recorded migration; separate reviewed application and migration-history reconciliation are required. Do not replace ROLLBACK with COMMIT or use migration repair merely to get a green result.

## Hosted acceptance, after explicit approval and isolated target provisioning

Pin project identity, candidate SHA and hashes for all three Edge bundles, compatible app versions, a disposable allowlisted QA account/character and expected release gates. Shared staging aliases are not account-exclusive: do not globally enable native issuance in them. Verify read-only auth, cross-account rejection and version policy before any writes. Confirm old receipt replay, actual native hunt claim, socket custody/roll readback, Forge refinement and conversion, active vs inactive Stat Tree writes, pending-enemy boundary, Dungeon Marks purchase/replay/cap and native chest opening/replay, and pause with existing V2 entitlements intact. Cleanup only the exact disposable fixture, verify no remaining receipts or reservations, retain redacted evidence. No test-only guaranteed loot in hosted gameplay; use a reviewed deterministic fixture or report inconclusive random drops, never a vacuous pass.

Release requires compatible mobile/Edge consumers, approved schema preparation with history reconciliation, and separately reviewed coordinated issuance activation. Do not undo native consumers when pausing new reservations. Keep automatic abandoned-run expiry unscheduled. The historical combat test remains red; do not waive or silently alter historical RNG/replay.

## Disposable SQL execution check

The branch-local CI now also executes both assembled profiles using PostgreSQL 17 and a minimal fixture that installs the actual historical settlement/shop/chest migration bodies. Schema and data dumps before and after each rehearsal must match; wrong-profile and deliberately late guard failure must reject and leave no partial chest or native preparation. The fixture's synthetic migration history is local only. This supplements prior full-schema rollback-only checks, not a substitute for hosted approval.
