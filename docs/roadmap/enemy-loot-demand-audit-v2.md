# Enemy loot demand audit — 2.0 checkpoint (2026-12-02)

Status: read-only design audit, no runtime loot, inventory, recipe, pity, or release flag changes. Run `node tools/audit-enemy-loot-demand-v2.mjs` to regenerate the report. Data sources: equipment_exact_recipes_v33.json (1,620 pieces, 162 sets) and equipment_pve_sources_v30.json (20 direct combat sources). These are existing planning datasets, not proof of the final T1–T5 redesign or current production mechanics. In these files Sunscar appears as T5/T6; reconcile with the newer region/tier design before authoring final bills. The older v31 craft planner still imports v30 recipes, so it must not be used as evidence of parity with v33 or the final design.

## Observed direct and combined material demand

| Material | Direct recipe pieces | Direct units per full set | Combined raw + direct units per full set | Expected kills at maximum combined demand, without pity |
| --- | ---: | ---: | ---: | ---: |
| Scorpion Venom | 180 | 39–76 | 39–586 | 1,116 |
| Astral Script | 90 | 43 | 54–55 | 183 |
| Royal Chitin | 90 | 88 | 163 | 679 |
| Shardback Plate | 0 | — | — | — |

Combined demand includes known raw aliases in expandedRawRequirements, provisionally additive; determine whether the raw expansion already includes direct requirements before treating totals as final. Expected kills use authored chance and mean quantity, without pity, unlocks, combat speed, sustain or real server settlement. These are diagnostic estimates, not actual farming requirements. Do not change published crafting costs based on them alone.

- 20 manifest sources; 12 lack a backing item ID in that manifest, despite some existing resource-map IDs. Seven sources have no direct V33 equipment consumer (including sources that may have another role or special requirement); do not infer global disuse. No unknown direct source ID was found.
- Three Sunscar aliases are already represented by canonical resource-map entries: SUNRES_009 → SCORPION_VENOM, SUNRES_011 → ASTRAL_SCRIPT, SUNRES_010 → ROYAL_CHITIN. Do not create duplicates or silently migrate legacy items. Reconcile actual item and reward registries before enabling.
- 16 Sunscar enemies declare 28 unique string loot hooks. Only four hooks are SUNRES IDs; the other 24 are thematic strings, not necessarily registered items. Current regional runtime has four ordinary/elite encounter routes (three of them elite) plus one boss route, and settles regional gem rewards on victory, including retries. It does not settle those ordinary material hooks. Do not advertise them as obtainable.
- The source manifest describes Observatory Constructs for Astral Script, while enemy hooks identify Dustbound Astronomer and Void Lens. Royal Chitin is hooked to Crown Guard Scarab, which is not an entry in the current regional encounter runtime. Sunspine Scorpion has an elite route. Verify actual encounter coverage and distinguish standard repeatable hunts from capped/elite routes.

## Next implementation order

1. Reconcile final T1–T5 equipment set/recipe authority with region progression, the material map, processing and source manifests. Generate a single canonical bill of materials, including direct vs processed demand; identify duplication and progression gates.
2. Prioritize existing materials with verified consumers. Keep Scorpion Venom, Astral Script, Royal Chitin candidates. Shardback Plate and other zero-direct-consumer sources remain on hold until a real sink (including non-equipment uses) is verified. Do not remove legacy items or compensate stocks under this audit.
3. Build a weighted server-owned ordinary reward catalog for actual unlockable hunts. Design family-specific material drops plus secondary alternatives, and favor gathering for bulk ordinary resources. Check rare component access without Player Market (2.4), preserve profession-only leveling and avoid compulsory elite or dungeon grinds for basic equipment.
4. Use representative class/gear/sustain simulation, deterministic seeded rolls, and actual farming time per recipe/full set to calibrate quantities and chance. Do not stack duplicate drop modifiers or silently treat planned pity as implemented.
5. Settle material awards transactionally under the same authoritative victory receipt; version reward rules and ensure deterministic retries, offline/online parity, and idempotent custody. Keep gem/pet/boss pools separate. Derive Bestiary and material source previews from the same authoritative catalog and respect feature gates.
6. Verify all regions, migration/legacy inventory conservation, staging reward replay and source/recipe reachability before enabling. No activation or deployment authorized here.
