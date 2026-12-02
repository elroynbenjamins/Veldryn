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


## Owner direction: slower Equipment/Crafting 2.0 progression (2026-12-02)

Use the newer 48-set review basis (#1598), not the old V33 1,620-piece dataset above, for initial T1–T4 cost projection. Source pin: commit `6416159f7fdd7c759496a10f5fca8eaedb89f4ab`, file `docs/equipment-2-0/t1-t4-48-set-unified-recipe-review-v3.json`, blob `0c8b9f0c0209ea3bf075664e37d864b64cc9a792`. Coordinate with hidden Equipment #2185, Enemies #2193, Core #2172 and T5 review #2180. The 746 review routes and 373 identities are a comparison basis, not an authorized runtime catalogue.

Design direction: make gear acquisition meaningfully slower than ordinary training. Protect first-session equipment/tutorial pacing and starter access. Keep gathering/profession leveling independent of combat and preserve craft/wear gate separation. More demanding equipment should primarily require meaningful regional materials and processing, rather than uniformly slowing actions, raising gold costs, reducing XP or adding mandatory RNG. Avoid compounding higher costs and lower drop rates in the same initial pass. Keep binder count, assembly Gold and XP unchanged until separate sink and leveling analysis. Treat rare fixed-quantity components conservatively: round to nearest integer, so a one-unit requirement need not double. Keep basic gear attainable without the later Market or mandatory elite/dungeon participation; rare special gear may retain explicit gated sources.

| Tier | Bulk cost target | Scarce cost target | Assembly duration target |
| --- | ---: | ---: | ---: |
| T1 | unchanged | unchanged | unchanged |
| T2 | +10% | +10% | +5% |
| T3 | +20% | +15% | +10% |
| T4 | +25% | +20% | +15% |
| T5 | +30% | +25% | +20% |

These are initial design targets for replayable calibration, not approved final recipe rows. T5 is target-only until its exact craftable/source catalogue is reconciled. Review T1 absolute affordability too; an unchanged draft price does not prove a good tutorial. Consider a separate modest post-starter character progression slowdown only after class/build XP and boss progression simulations; do not reduce general skill XP automatically.

### Source-pinned projection results

Run `node tools/review-eq2-slower-pacing.mjs <pinned-v3-json>` with the exact source file exported from #1598. The review script verifies the Git blob, rejects unknown materials and enabled recipes, preserves recipe identity, gold/XP and gates, projects integer quantities, recursively expands known processing recipes, and verifies that routes with identical preexisting scarce/binder signatures retain parity. It reports existing differences rather than treating every alternate ingredient as an error. It writes no files or gameplay state.

| Tier | Routes | Actual bulk delta | Actual scarce delta | Actual assembly delta |
| --- | ---: | ---: | ---: | ---: |
| T1 | 176 | 0% | 0% | 0% |
| T2 | 188 | +10.54% | +11.14% | +4.96% |
| T3 | 188 | +19.92% | +14.60% | +10.00% |
| T4 | 194 | +25.63% | +18.12% | +15.01% |

Arithmetic evaluated against the pinned file in JS; native Node command/CI not yet verified. Equal weighting of routes is not a forecast of player demand. Known processing expansion is fractional long-run batch equivalent, not a literal bill; binders and source rates still unresolved. The audit identifies 58 piece IDs with existing non-bulk route differences (including alternate gathering ingredients; review actual mandatory scarce parity rather than blanket rejection). T3 Miragefang Core and T4 Glassheart Fragment quantities remain unchanged after rounding, while T4 Glassbound Dust rises +25.63% indirectly through processed materials. Dust already has no verified independent gathering source; fix the source and tune its total time burden before accepting the projection. Avoid doubling scarce costs via nested processing and direct inputs.

Acceptance: evaluate first useful equipment piece, full actual small-set completion, mixed-slot loadouts and next-region entry for representative nine-class builds. Use expected and upper-tail acquisition time, not only mean units; account for combat sustain, available gathering/processing throughput, offline cadence and no Market. Require viable foundation route and actual source unlock before every required recipe; no mandatory material with an unregistered/disabled source. Then choose the final costs, version both client/server authorities together, and test transactional custody and receipt parity. This review does not modify existing player stock, live recipes, reward grants or progression multipliers.
