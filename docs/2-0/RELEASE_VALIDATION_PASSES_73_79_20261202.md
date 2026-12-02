# Hidden 2.0 passes 73–79 — canonical persistence preflight (2026-12-02)

**HOLD — no deployment or live reward grant.**

Read-only staging verification: PostgreSQL 17, public.character_wallets.gold and public.characters.gold are bigint; public.online_game_states.state is jsonb, revision bigint. Nine active snapshots checked: zero missing ownership, zero missing wallet, zero malformed snapshot Gold, zero negative Gold and zero disagreements among wallet, character row and snapshot Gold. This is staging coverage, not production coverage or a write test. The installed public.commit_online_game_guild_pve_v1 function uses exactly pg_advisory_xact_lock(hashtextextended('party-account:'||p_account_id,0)); the parameter is uuid. The private reward store now obtains the same account lock on the pinned transaction before the encounter lock, even on retries. Its synthetic regression checks order and rollback on lock acquisition failure. This does not implement Gold credit, projection reconciliation or actual database writer proof; fresh CI required. Account lock alone is insufficient without correct revision handling, active/parked ownership, projection updates and all other writers following the same protocol.

Exact predecessor e0fbe63415f4c9533e8c5289ff00f28f297dcada: Combat 2.0 run 46842572464 five jobs successful (including actual PG17 migrations/concurrent CAS/service-only grants); server skills failed 432-pair and 30-second legacy RNG gates. Edge run 46842572057 and mobile run 46842572751 fail generated bundle parity. Migration branch 60268090e31592f510c7e6945132fe24634f0fde: progression run 46842550254 and release economy run 46842550287 pass, Edge/mobile fail. Do not waive assertions or blindly merge divergent main history.

Remaining integration gates:
- Gold: verify all canonical paths in one transaction, account lock plus revision, active and parked destinations, overflow, retry and stale-save protection.
- Essence: account-owned authoritative ledger, exact source-key and ownership; never create a second balance. Material: existing inventory capacity, item IDs, overflow/delivery policy and durable source proof. No guessed tables.
- XP: distinguish character Combat XP, profession skill XP and account-level progression; use canonical versioned curve, no implicit rerouting. Historical Hunting preserved separately.
- RNG: versioned server-owned selection, independent committed reservation and mixed-version recovery; preserve legacy replay and thresholds.
- Party Events and World Boss: bind verified event/run identity and entitlement to same atomic payout, no double claim, no direct client minting.
- Full migration: disposable PG17 restored representative snapshots, per-account asset/ownership conservation, repeatability, rollback and no production mutation. Actual conservation rehearsal remains outstanding.

No staging writes, no migration, no main/Frostfall merge.
