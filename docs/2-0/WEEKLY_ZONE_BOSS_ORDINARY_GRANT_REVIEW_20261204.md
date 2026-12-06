# Weekly zone boss ordinary reward handoff — QA only
Extends #2329. The original quota/pity fixture passed. The added fixture credits one gold source, one combined class XP source, and one unit of each of the two exact ordinary materials on the same SQL transaction as the verified victory, pity and receipt. 100 gold and 200 XP are synthetic test values, NOT proposed gameplay quantities. No rare roll credits or item mint. All grant IDs unique by receipt and index. No public client permission, no replay backpay of earlier cadence-only receipts.
 
## Current-main writer reconciliation
Verified the current source blobs for the canonical inventory writer (9164f37d4e92e0eafc01bfc51d1be0ed5afd5266) and EQ2 combat material sink (644f7bec2675a32d9cbb2943f1c370958a51c75b).
- WOLF_PELT appears in BOTH the ordinary inventory writer and core EQ2 combat sink. Choose exactly one authoritative custody route; do not credit both.
- Eight additional candidate identities appear only in the EQ2 core sink: IRONWOOD_FANG, ASTRAL_SCRIPT, EQ2_GLASSBOUND_PLATE, EQ2_MIRAGE_ESSENCE, EQ2_FROSTCLOTH, EQ2_RIMEWOLF_HIDE, EQ2_FROSTBOUND_INSIGNIA, EQ2_RIME_FANG.
- RUNEBOUND_CORE is absent from both reviewed writer allowlists; preserve identity but block its grant pending a route decision. Catalogue identity does not prove inventory custody or production registration.
- Thus all six ordinary material references have a candidate writer route; nine of ten total references have at least one route, one has overlap, one is missing. All current writers are unmounted review mechanisms.
- Current main has a transaction-local prepareActivitySettlementQA hook in solo-reward-transactional-store.ts. The older pinned regional branch does not yet include it or core combat sink. Consolidate the reviewed main implementation first, then connect a verified boss reservation/receipt on the same pinned SQL connection and canonical party-account UUID lock. Existing receipt replay must return original grants; forbid separate grant RPCs. The QA account lock is not the deployed canonical lock.
- Existing ordinary reward grant interface permits gold, skill_xp, companion_essence and material, not unique equipment, gems, pets or blueprint copies. Keep those excluded until durable custody and authoritative source binding exist.
 
## Test scope
27 victories, 108 grant sources, 54 material units, synthetic totals 2700 gold / 5400 class XP, defeated encounter zero credits, unauthorized calls denied, late receipt failure rolls back credits/quota/pity, 8 simultaneous retries return original receipt, older cadence-only receipt cannot mint backpay. All new execution pending dedicated PG17 CI. No production migration, runtime activation, release approval or actual inventory delivery.
