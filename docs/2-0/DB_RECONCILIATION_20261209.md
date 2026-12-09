# Veldryn 2.0 database reconciliation — 2026-12-09

Source pinned: adb0d4a4f9c6b053c62b114427422cf122b94759. Read-only production, staging fixes only. Both hosted environments ACTIVE_HEALTHY at inspection. 551 repository directory entries; migration ledgers initially staging 471, production 498. Exact timestamps diverge; do not run bulk db push or repair history by filename/name alone.

## Changes applied on staging
- social_name_consistency_v1 (source 20261203100000): all seven RPCs now reference social_name; authenticated execute preserved and anonymous execution denied.
- disable_published_commerce_redeem_codes (source 20261206220000): six matching enabled published codes before, zero after; rows and prior claims retained.
- Both recorded via hosted migration API; no production writes or release flag changes.

## Recovered history
Five production ledger SQL bodies recovered verbatim into docs/operations/recovered-migrations. They are review artifacts, not automatically executable migrations. The save conversion trigger is installed on both environments; attack gem restoration settings are disabled on both. Reconcile dependencies, exact SQL, and fresh PostgreSQL 17 tests before promotion. Frostfall HP tripling includes a time-limited data update and guarded function patches: never blindly replay. Dungeon shop RPC must not overwrite newer revisions.

## Remaining release gates
- Apple commerce: staging has 23 recorded migrations and 26 Apple functions; production has zero Apple-named functions. Stage real Apple sandbox checkout/restore/refund/notification evidence, then coordinated production schema, roles, secrets, Edge rollout and policy. Do not copy secrets or enable gates without evidence.
- Regional chests: v2 inventory and candy RPC already exist on staging despite absent matching ledger entries; production lacks both. Verify exact deployed definitions, catalogue constraints, grants, receipt replay, wallet and inventory conservation; skip retired v1 on existing environments, never drop nonempty tables.
- Winter Hearth: staging donation function references dynamic goals; production uses fixed goals. Neither has personalWoodcuttingXp in current donation RPC. The new personal rewards source hardcodes goals and would regress staging dynamic goal logic if installed unchanged. Reconcile both policies and prove reward idempotency before applying.
- Scouting: staging has four scouting-named tables; production has zero. Neither has the reserved-ID/story-evidence custody RPCs. Keep authority flags closed until source and storage are verified.
- Keep deferred Party Events 2.0 / World Boss 2.0 / market expansions fenced; production has some private market foundations already, not authorization to release.
- Verify active and parked 1.x saves, combat XP/level, owned gear, gems, gold, bank, companion resources, Faith, entitlements and activity queues on isolated rehearsal with recoverable backup; exact-head Edge parity and reward settlement required. No bulk player conversion yet.
- Production migration and release policy changes remain gated on rehearsal and coordinated rollout. No minimum version bump or live release performed.

Historical migration names are not proof of equivalent schema. Compare live objects and ACLs before recording a repaired version. No migration history rows were manually inserted/deleted.
