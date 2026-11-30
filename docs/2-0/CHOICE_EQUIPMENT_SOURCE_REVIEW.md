# Pass 18 — exact T1–T5 equipment source reconciliation
Hidden review only. No equipment activation, owner roster approval, source registration, changes to actual items, or production database operations.

Pinned #1717 commit 087be0d98978c7fdf4889f9a1c4f74c13cafb233. Membership V2 (blob 66efd96d8659207362939fc5805dd07c80eb497e) supersedes V1. Snapshot retains 554 current review identities, 95 sets and 195 source thresholds, excludes ten retired T4 item IDs, preserves the 169 original Forge templates and the exact two route IDs for each. Three original server manifest blobs are recorded in the snapshot. No source was matched by name; crosswalk uses exact ID, tier, slot, set and recipe output. Every row is nonissuable and combat-disabled. Snapshot deliberately lives outside runtime.

| Tier | Review item identities | Original hidden Forge templates | Full role-matched original loadouts |
|---|---:|---:|---:|
| T1 | 88 | 37 | 9/9 |
| T2 | 121 | 43 | 9/9 |
| T3 | 96 | 43 | 9/9 |
| T4 | 124 | 46 | 9/9 |
| T5 | 125 | 0 | 0/9 |

Independent source readback confirmed 36 full T1–T4 loadout selections by role and exact class weapon, and all nine T5 classes have role-tagged design slot coverage only. Ironwarden, Bastion, Hexweaver and Dawnkeeper have one-handed weapons plus offhand; Dreadguard, Wayfinder, Ravager and Stonecaller use two-handed weapons; Knife Dancer uses dual weapons as one item. The old synthetic matrix used ten equipment slots for every class; this is not a faithful loadout baseline. Future source-based matrix must use nine slots for the latter five and ten for the four one-handed classes. Role match is a fixture selection preference, not a new equip restriction.

## Blockers to numeric/engine integration
- All 338 original recipe routes still carry a combat character-level field >1; reconcile with profession-only crafting, separately from equip-level rules. Original source retained unchanged. Six blueprint candidates lack canonical recipes/unlocks, 10 T5 rare pieces need alternate recipe review, 79 boss-only items require authentic terminal receipts and ownership. No production minting.
- The original templates describe one/two-stat profile identities, not an independently approved unscaled Combat 2.0 numeric definition for every item. Exact frozen crafted receipts cannot be scaled twice. Need explicit approved primary stat budgets, rarity ladder and compatibility adapter. Some old affix policies still have Tenacity and Potency. Remove Tenacity from future design and quarantine ambiguous Potency; do not silently map legacy rolls to new effects. Set thresholds are metadata, not approved effects; keep original compact/expanded identities separate.
- T5 roster has no original Forge manifest and includes draft profiles with conflicting wear-level and region assumptions. T1–T5 remains development scope; region 4/T5 availability and actual wear gates are not decided here. Do not equate catalogue grouping with launch placement.
- Existing elemental gear compiler remains private with candidate roll ranges. No element/innate effect is inferred from a name, material or source set. Next private balance pass: supply explicit source-linked unscaled numeric candidate definitions (labelled provisional), correct hands/slots, test quality/rarity and ordinary vs elemental rolls, compare actual engine outcomes by class and specialization. Do not activate or claim approved balance.

Added read-only source audit and adversarial tests in the dedicated workflow; independent readback verified counts, coverage, recipe gates and no pinned identity mismatch. Latest workflow queued; no CI success claimed for this pass. Prior pass 15–17 jobs queued on initial readback. No live routes, database migration, release flags or deployment.
