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


## Acquisition time sensitivity — second pacing pass

Run `node tools/review-eq2-acquisition-time.mjs <pinned-v3-json>` with the same exact #1598 recipe blob as above. The tool uses the projected quantities, expands known processing, identifies the largest single-material foundation-route demand per tier/piece and per actual proposed set, and calculates exact P50/P90 attempts using a finite absorbing distribution for independent zero-or-uniform-quantity rolls. No simulated loot enters inventory. The fluid mean is quantity divided by expected yield and ignores overshoot. Seven mathematical/invalid-input checks and the audit logic were executed against the pinned source in JS (746 routes, 48 expanded sets); native Node execution and CI are outstanding.

Hypothetical effective rates, explicitly **not live or final chances**:

| Material | Chance | Quantity | Source direction |
| --- | ---: | ---: | --- |
| Boar Tusk / Ironwood Fang | 40% | 1–2 | Appropriate ordinary enemy family |
| Troll Sinew | 12% | 1 | Troll specialist |
| Sunscar Scale | 35% | 1–2 | Scorpion/chitin fauna; never botanical Sunscale |
| Miragefang Core | 12% | 1 | Mirage fauna / magic specialist; protect entry access |
| Glassbound Plate | 35% | 1–2 | Armored constructs |
| Glassheart Fragment | 10% | 1 | Construct specialist, rare |
| Sunscar Hide | 65% | 2–4 | Hide-bearing ordinary fauna, not scorpion |
| Glassbound Dust | 100% | 1–2 | Independent mining/gathering route; not a mandatory combat rare |

At 40 eligible attempts per hour, after the proposed equipment cost changes:

| Material | Max. piece demand | P90 hours (one material) | Max. expanded set demand | P90 hours (one material) |
| --- | ---: | ---: | ---: | ---: |
| T1 Boar Tusk | 7 | 0.45 | 31 | 1.63 |
| T2 Ironwood Fang | 10 | 0.63 | 45 | 2.28 |
| T3 Sunscar Scale | 16 | 1.05 | 69 | 3.85 |
| T3 Sunscar Hide | 183 | 2.63 | 699 | 9.48 |
| T4 Glassbound Plate | 23 | 1.43 | 99 | 5.40 |
| T4 Glassheart Fragment | 2 | 0.95 | 8 | 2.90 |
| T4 Glassbound Dust | 146 | 2.55 | 529 | 9.03 |
| T4 Sunscar Hide | 344 | 4.78 | 1,324 | 17.68 |

These are separate marginal estimates, not additive total crafting duration or a real class benchmark. Max piece/set rows can refer to different equipment. At 20 attempts/hour, T4 Rootshield's Hide requirement alone reaches P90 35.35 hours; at 60/hour approximately 11.78 hours. Dust alone reaches P90 18.05 hours at 20 gathering actions/hour. Actual total effort additionally depends on source overlap, remaining resources, binder and batch rounding, crafting time, unlocks, sustain and offline cadence. No pity assumed.

### Recommended changes before final cost authoring

- Preserve the slower tier curve through bulk and moderately scarce inputs; do not make high-volume hides or Dust rare. Distinguish bulk monster materials from rare equipment trophies.
- Establish source candidates for Hide on Dune Jackal (SUNMON_001) and Dune Strider (SUNMON_006), whose existing proposed hooks include jackal_leather and strider_hide. These are review-only enemy IDs, not currently claimable payouts. Check whether a shared canonical material can cover both without breaking legacy inventory. No scorpion hide. Dust needs a verified profession-accessible Sunscar mining source, not a mandatory rare construct drop.
- T3/T4 hide demand is a priority bottleneck. Initial review threshold: a single bulk combat ingredient should not exceed 4 hours P90 for ordinary T3 equipment or 6 hours for ordinary T4 equipment at a conservative representative pace; small-set totals and class fairness must also be checked. These are provisional diagnostic thresholds, not final balance targets. At 20 attempts/hour the T3/T4 maximum Hide piece violates both. Adjust effective bulk yield or cost after real throughput and source coverage are known; do not apply another drop nerf to compensate.
- For optional rare trophies, target at least one clearly identified reachable specialist, a secondary route when practical, and predictable upper-tail progression (test pity explicitly before enabling). Do not require a rare roll to complete the tutorial.
- Do not use the Market as a 2.0 prerequisite. If a material lacks a legitimate reachable source at launch, replace the draft requirement with a verified material or defer the affected item; do not enable a broken recipe.
- Next: use actual validated combat throughput for all nine class builds with level-appropriate gear, victory rate, food and interruptions, then evaluate complete mixed-slot upgrades and actual small sets. Candidate T5 recipes and final source aliases must be reconciled before making any authoritative recipe changes.


## Approved design direction — diversified equipment bills (2026-12-02)

Owner approved the resource-diversity approach and higher requirements for unique/rare sets. This supersedes blanket quantity increases as the primary difficulty mechanism; earlier projections are historical sensitivity evidence, not final recipes. Preserve slower overall acquisition and faster starter/tutorial gear. Review every bill recursively through components, binders and processing. Target ordinary equipment at no more than 25–30% of total acquisition effort attributable to a single enemy, accounting for shared drops, actual achievable throughput and all nested inputs. Prefer multiple viable enemy families rather than multiplying copies of one trophy. Measure effort, not item counts. Exception review required for deliberately specialized unique gear.

| Tier | Underlying resources | Reusable crafted components | Rare drop types | Enemy families |
| --- | --- | --- | --- | --- |
| T1 | 3–4 | 1–2 | 0 | 1 |
| T2 | 4–6 | 2–3 | 0–1 | 1–2 |
| T3 | 5–8 | 3–4 | 1 | 2–3 |
| T4 | 7–10 | 4–5 | 1–2 | 2–4 |
| T5 | 8–12 | 4–6 | 2–3 | 3–4 |

Flexible design targets, not hard per-slot minima. Do not invent ingredients merely to meet counts. Illustrative advanced ordinary effort split: 35% gathered resources, 30% common combat materials, 25% processing/assembly, 10% rare combat materials. These categories are mutually exclusive time buckets, not stack proportions. Keep recipes compact, typically a handful of reusable components and a small number of signature trophies. Different armor/weapon archetypes should have materially distinct bills. Keep craft and wear gates separate; basic profession progression must not depend on combat or a second profession's level, and ordinary gear cannot depend on the future Market.

Unique/rare sets: initial **review** budget 1.25–1.5× comparable ordinary acquisition time; exceptionally gated prestige pieces may exceed it with explicit justification. Increase breadth and signature rarity first, rather than bulk trophy count. Compare matched tier/slot/role and actual small set size; no automatic higher rarity/stat roll or arbitrary scarcity premium from choosing another ordinary route. Dungeon-exclusive drops remain exclusive, not duplicated in crafting. No mandatory rare tutorial ingredient.

Example T4 plate chest design (unregistered proposal): alloy bars (ore + Amberglass + Dust), reinforced leather (hide + wood + botanical Sunscale), rivets (ingots + plate), binder (existing verified Alchemy formula), one rare construct trophy. Validate identities, bill quantities, existing component recipes, and source unlocks before authoring; don't silently replace canonical binder or processing definitions. Avoid creating separate variants of equivalent resources.

Next review: recursively expand source-pinned #1598 ordinary recipes and compare role-specific bills. Flag hidden raw-material concentration, single-source mandatory trophies, unknown inputs, repeated processing dependencies, and route inequity. Use true server reward/throughput evidence before evaluating enemy effort; unknown source or rates remain unresolved, not zero. Reconcile T5 #2180 and rare/unique source classification. Then author revised candidate bills and compare complete set acquisition across nine classes before updating canonical client/server recipes. Keep all reward and mint gates closed.


## Owner-approved diversified recipe rule — supersedes uniform material inflation

Equipment progression should be harder through diverse materials, reusable processed components and a small number of distinctive rare drops, rather than prolonged farming of one enemy. Keep slower overall acquisition, but use the earlier tier multipliers only as a comparison budget, not an instruction to multiply every final recipe. A 25–30% modeled share for a single enemy family is the ordinary-equipment target. Independently screen individual raw materials and broad gathering professions; 30% is a review flag, not a blanket cap on an entire profession. Track overlapping drops and alternate viable sources before accepting actual elapsed-time shares. Unique/rare sets may target +25–50% total effort over comparable ordinary same-tier gear and allow a deliberate specialist focus (provisional 40% upper review threshold, not an automatic permission); rare requirements must remain individually authored in small quantities, with no automatic rarity multiplier or invented set classification. Owner approved the direction, numeric unique premium is a proposed calibration band.

| Tier | Underlying resource types | Reusable crafted components | Rare drop types | Enemy families |
| --- | --- | --- | --- | --- |
| T1 | 3–4 | 1–2 | 0 | 1 |
| T2 | 4–6 | 2–3 | 0–1 | 1–2 |
| T3 | 5–8 | 3–4 | 1 | 2–3 |
| T4 | 7–10 | 4–5 | 1–2 | 2–4 |
| T5 | 8–12 | 4–6 | 2–3 | 3–4 |

Flexible guidelines, not arbitrary minimum gates. Count underlying resources recursively including binder ingredients. Protect first-session equipment, reuse existing component identities where valid, avoid unnecessary new currency or components, and preserve alternate source paths. T1 unchanged in this pass; all 176 T1 routes exceed the simple raw-resource guideline once the existing binder is expanded, so tutorial simplification deserves its own pass rather than a blanket expansion.

### Concrete component candidates (all disabled)

The review tool `tools/review-eq2-diversified-recipes.mjs` projects eight changes to the pinned V3 **unregistered** processing outputs; canonical Sunstone Ingot and existing binder recipes are reference-only. These are proposed input quantities per output, not live changes.

| Component | Proposed ingredients |
| --- | --- |
| Wolf Leather | 2 Wolf Pelt, 1 Thorn Sap |
| Treated Dunewood | 3 Dunewood, 1 Sunscale Bloom |
| Sunscar Leather | 2 Sunscar Hide, 1 Sunscale Bloom |
| Dune Cloth | 3 Dune Fibre, 1 Sunscale Bloom |
| Glassbound Alloy Bar | 1 Sunstone Ingot, 1 Amberglass, 1 Glassbound Dust, 1 Sunscale Bloom (flux candidate) |
| Reinforced Dunewood | 3 Dunewood, 1 Sunscale Bloom, 1 Glassbound Dust |
| Hardened Sunscar Leather | 2 Sunscar Hide, 1 Sunscale Bloom, 1 Glassbound Dust, 1 Soul Fibre |
| Soulweave Cloth | 3 Soul Fibre, 1 Sunscale Bloom, 1 Dunewood |

A recipe-by-recipe review must follow, including material thematic fit, independently reachable gathering source for Sunscale/fibres and effective Amberglass yield. Reusing the same botanical reagent in several components can create a new bottleneck; it is not final. All processing identities remain unregistered and grants/mint disabled. No existing item or live Alchemy/Smithing recipe changed.

### Source-pinned projection

Executed the audit logic in JS against all 746 routes at the pinned V3 blob. Baseline for concentration comparisons is earlier slower-cost projection, with the same four canonical single-output binder input references (inspected in mobile Alchemy). Calculated relative marginal effort using hypothetical units/hour per raw material and source family; not actual elapsed time or measured player acquisition.

| Tier | Routes with >30% from one enemy family before → after | Routes with >30% from one raw material before → after | Proxy sourcing effort vs original unscaled recipe |
| --- | --- | --- | --- |
| T1 | 60 → 60 | 164 → 164 | unchanged |
| T2 | 70 → 50 | 154 → 125 | +15.03% |
| T3 | 58 → 0 | 152 → 94 | +19.89% |
| T4 | 26 → 0 | 121 → 34 | +17.43% |

Maximum T3/T4 hide per piece declines 183 → 122 and 344 → 172; maximum T4 Dust declines 146 → 129. T4 proxy effort is 4.68% lower than the earlier blanket-scaled candidate but 17.43% above original unscaled draft. This is a more distributed slowdown, not a uniform cost increase.

Example pinned Glassbound Bulwark Chest foundation: prior scaled raw Sunstone Ore 244 → 124, Dunewood 250 → 134, Hide 60 → 30; new Amberglass 60, Sunscale Bloom 93 and Soul Fibre 15. Dust remains 93, Plate 19, Glassheart Fragment 2, Astral Script 1 and Glassbound Core 1. Largest individual material share 34.46% → 19.30%; mining as a broad profession remains 48.53%, so the recipe remains flagged for further diversification across nodes and activities. In T4 190/194 routes still have a broad source group above 30%, and 138/194 exceed the flexible raw-type guideline. These are useful remaining review flags, not release passes. No unknown material within the hypothetical rate map does not prove a material is obtainable.

Next acceptance pass: resolve remaining T1/T2 same-family and T3/T4 single-material flags with authored role/slot-specific recipe decisions, investigate gathering and botanical reagent concentration, reconcile final set/source classification with #2185 and #2180, and measure full acquisition/processing time across classes before applying unique premiums to any specific set. Rare blueprint and dungeon-only gear must retain distinct acquisition contracts; do not make dungeon-only gear craftable. No Market prerequisite at 2.0. Preserve craft/wear separation, legacy stocks, fixed XP/Gold and receipt security. Native Node/CI and actual source registration remain outstanding.


## Approved new resource and component authoring — Sunscar pilot

Owner explicitly permits new ordinary and rare resources and new components when they have logical origins and useful sinks. Use a shared material-family progression: raw material → refined stock → functional reusable component → equipment. Examples of roles: metal for structural strength, wood for frames and grips, leather for padding and flexibility, chitin for layered armor, cloth for lining and robes, arcane essence for spell focus, resins for assembly, rare trophies for unique identity. Regional resource names should reflect real species, terrain and craft use. Higher tiers introduce better material properties and richer combinations, not simply more stacks. Reuse an existing canonical identity and recipe where the material and function match; only add an ID for a distinct, meaningful role. Do not equate botanical Sunscale with animal scale or hide. Preserve current item stock and non-equipment sinks.

A non-authorizing data pilot is at `docs/2-0/sunscar-material-family-review-v1.json`; `node tools/review-eq2-material-families.mjs` validates candidate enemy hook/level evidence, unique identities, tier dependencies, ingredient quantities, graph cycles, recursively expanded bills and source-level floors. Existing formula references are not rewritten; proposed changes to hidden formulas remain separate. The 17 raw material rows include 2 new candidate raw identities (Ash Feather and Mirage Essence) plus existing and prior-draft identities. 15 component definitions include reference-only formulas and proposed additions/revisions. Five bills are explicitly examples, not replacement canonical recipes.

| Bill | Raw types | Direct components | Rare types | Latest earliest proposed source level |
| --- | ---: | ---: | ---: | ---: |
| T3 plate (later entry example) | 6 | 4 | 0 | 32 |
| T3 bow | 7 | 4 | 0 | 35 |
| T4 plate | 9 | 4 | 1 | 39 |
| T4 arcane robe | 7 | 4 | 1 | 39 |
| T4 unique royal plate | 11 | 5 | 3 | 43 |

The core graph logic executed against the branch data in JS: no cycles, unknown referenced ingredients or unused listed material/component identities. Solar Construct's proposed Glassbound Plate secondary source has no existing hook; flagged explicitly. Existing source hooks do not establish payout or actual availability. T3 samples deliberately avoid mandatory rare drops and are later-level examples, not mandatory level-26 gear; a viable level-26 entry route and optional rare T3 variants remain required. Do not make a late source a required bridge for accessing itself. The T4 ordinary example avoids mandatory level-41 Core at level 40; the royal example deliberately uses the existing rare binder with Core and Script plus Royal Chitin. Do not stack duplicate trophies or add a new Glassheart Fragment unless its independent use is proven. True per-enemy acquisition-effort shares, independent training routes, component acquisition without Market, skill gates, batch ceilings, gold/XP/time budgets and role/slot parity remain unverified. No grants, registration, recipe mutation or rollout.

Extend the same material-family pattern to Asterfall and Frostmarch, after checking their actual catalogues. Prefer reusable component recipes over unique per-item intermediate clutter, and differentiate set identities by meaningful material properties rather than arbitrarily adding another rare. Only after cross-class acquisition-time validation should the draft quantities replace canonical recipes.


## Asterfall and Frostmarch material-family extension

Added `docs/2-0/asterfall-frostmarch-material-family-review-v1.json` and `tools/review-eq2-regional-material-families.mjs`: 13 Asterfall raw identities, 12 components, five example bills; 17 Frostmarch raw identities, 13 components, five example bills. Eight additional Frostmarch raw candidates: Rimewolf Hide, Snowhorn Fur, Frostcloth, Needlefang Pelt, Rime Essence, Winter Antler, Choir Crystal and Resonant Ice. Existing identities (Whitepine, Frostiron, Rimeglass, etc.) take precedence over newly suggested synonyms. Resolve cross-version aliases before registration. Asterfall uses current mobile source definitions as evidence, Frostmarch uses regional v21 authored hooks; neither is proof of live 2.0 grants. Old Frostmarch data starts at 45, modern review assumes entry 51; source floors in the pilot are evidence from the old draft, not an approved unlock curve.

| Candidate bill | Raw types | Direct components | Rare types | Latest known minimum source level |
| --- | ---: | ---: | ---: | ---: |
| T1 starter weapon | 3 | 2 | 0 | 2 |
| T1 field leather | 4 | 3 | 0 | 4 |
| T2 iron plate | 6 | 4 | 0 | 8 |
| T2 troll leather | 6 | 3 | 0 | 14 (Moss Fibre unresolved) |
| T2 unique rune bow | 6 | 3 | 2 | 19 (Moss Fibre unresolved) |
| T5 entry plate | 6 | 5 | 0 | 50 |
| T5 ranger | 8 | 5 | 0 | 56 |
| T5 unique choir robe | 10 | 5 | 4 | 62 |
| T5 unique wyrmscale plate | 10 | 5 | 2 | 67 |
| Optional boss relic concept | 7 | 2 | 3 | 70 |

JS execution of the graph validator against branch-pinned source data succeeded: no cycles, unknown references, unused listed identities, source floor violations or rare/boss mandatory starter/entry inputs. Three unresolved Asterfall dependencies: exact Moss Fibre gathering source, Boar Tusk identity/drop alias, Troll Sinew registration/drop. The level-2 sample uses Copper Ore, Greenwood Log and Wisp Dust; the level-12 entry plate uses earlier source floors and no rare, but actual tutorial grants, progression access and independent craft professions must still be verified. No claim that these draft examples are complete or craftable.

Frostmarch entry equipment uses ore, wood, fur, cloth, hide and Wintermint; later unique gear can use Choir Crystal, Rimeglass, Wyrm Scale or Bellfin Scale. The Frozen Heart is boss-exclusive and must never gate entry equipment; the relic example is contingent on preserving boss reward exclusivity. The unique Choir robe exceeds the ordinary rare-type target deliberately and needs effort/premium review. T5 is illustrative until final catalogue scope and actual source unlocks are agreed. Keep multiple routes for high-volume hides/fur and validate total time per set. No source was enabled. Full runtime source authority, cross-profession alternatives without Market, rarity/yield, costs, level alignment, native Node execution and CI remain pending.

Combined three-region pilot: 47 raw identity rows, 40 component definitions, 15 illustrative bills; 10 new raw candidate rows relative to the pilot's existing/prior-draft categories (not all necessarily globally novel). Expand to actual catalogue rows only after identity and source reconciliation.


## Catalogue reconciliation and entry alternatives — source-pinned review

Added `tools/review-eq2-catalogue-material-crosswalk.mjs`, which uses five exact Git blob pins (listed in the script) from #1598, #2185 and #2180. The comparison basis is 373 T1–T4 identities (169 existing hidden pieces and 204 expanded members) with 746 review routes, plus 125 T5 candidate identities. This is not a declaration that all 498 are final distinct launch gear; supersession and duplicate concept reconciliation remain required. Every row is non-authorizing. Keep existing acquisition and recipe identity boundaries: 373 existing craft-review identities, 76 ordinary T5 craft candidates, 20 rare-blueprint T5 craft candidates and 29 T5 dungeon-exclusive drops. Dungeon rows have no component pool; do not turn them into craftable items. T5 material assignments are explicit provisional set-name/archetype proposals where the browser has no authored material metadata.

| Tier | Review identities | Craft-design candidates | Original pool has late source | Entry pool has known floor violation |
| --- | ---: | ---: | ---: | ---: |
| T1 | 88 | 88 | 53 | 0 |
| T2 | 94 | 94 | 0 | 0 |
| T3 | 94 | 94 | 94 | 0 |
| T4 | 97 | 97 | 0 | 0 |
| T5 | 125 | 96 | 0 | 0 |
| Total | 498 | 469 | 147 | 0 |

A source-pinned JS execution of the crosswalk verified all 498 unique identities, 469 craft-design assignments, 29 empty dungeon component pools, and no known level-floor violations after introducing entry pools. The initial result had 147 late-source rows; these are intentionally retained as diagnostic flags for optional later components, rather than discarded. Each candidate belongs to one of eight archetypes: 116 plate, 115 leather, 85 cloth, 88 jewelry, 30 melee, 15 shield, five ranged, and 15 arcane. Pools are reusable **candidate components**, not finished item recipes, mandatory ingredient lists or balanced quantities.

T1: confirmed existing legacy Moss Fibre drop from level-one Moss Rat; profession-accessible gathering route is still unresolved. Added a proposed Moss Rat Pelt and Starter Soft Leather (no new grant). Preserve the earlier level-2 starter weapon and provide a starter soft-armor design; no rare drops or later Boar Tusk required for entry pools. Boar Tusk alias, Troll Sinew and new pelt remain unregistered. T3: added Dune Bowstring and Dune Resin, using existing botanical Sunscale rather than animal shell. Entry designs do not require later Saffron Reed, Ash Feather, or Shell Scale. The existing legacy `SUNSTONE_OUTCROP` at 26 and `SUNSCALE_BLOOM` at 26 were verified by source inspection and explicit assertions; 47 T3 rows require the former's earlier source floor rather than the regional draft's level-28 floor. Preserving that node in actual 2.0 and validating its region/skill access is outstanding. Dune Fibre and Jackal Hide are still candidate grants. Zero known floor violations is conditional on these assumptions, not actual source reachability. T5 entry pools intentionally omit late Wyrm Scale, Choir Crystal and boss trophies. Preserve rare-blueprint gates and design unique signature requirements separately.

Updated combined data pilot: 49 raw material rows, 43 component definitions, 17 example bills. Both regional graph validators re-executed in JS and passed. Added dedicated read-only GitHub Actions workflow `eq2-material-economy-review.yml` to run native Node graph validation, pacing/acquisition checks and source-pinned catalogue reconciliation; the workflow fetches exact historical commits and checks blob hashes, and must fail if pins or assumptions change. Native CI execution is not yet verified.

Next: author per-slot and per-archetype **actual** candidate bills from these pools, including explicit rare-set signatures, source and profession access, component batch arithmetic and comparable acquisition-time budgets. Reconcile T1–T4 source identity conflicts and T5 scope with the hidden Equipment foundation. Don't simply assign the same five inputs to every slot. Then extend enemy loot specialization and verified source registration to support those bills, run all nine classes, and update the client/server authorities in lockstep. No live changes, no activation.


## Individual equipment ingredient quantities — first authored review pass

Added `tools/review-eq2-individual-recipes.mjs`: 842 non-authorizing recipe proposals over 469 craft-design identities, retaining 746 existing T1–T4 route IDs and adding 96 T5 review-only bills. Each archetype has its own tier base quantities and each slot has an explicit weight. Alternative recipes redistribute ordinary components without changing rare signatures or existing Gold/XP/time. Recursive expansion aggregates shared intermediate demand before discrete batch rounding and records surplus. T5 inherits candidate profession/wear/craft level metadata but Gold, XP and assembly duration remain unset. T1–T4 preserve prior Gold/XP/time; these values and new costs are not a calibrated total effort budget.

| Tier | Routes | Mean raw types | Range | Routes with rare inputs | Identical alternative pairs |
| --- | ---: | ---: | ---: | ---: | ---: |
| T1 | 176 | 3.00 | 3–3 | 0 | 16 |
| T2 | 188 | 4.16 | 3–5 | 0 | 18 |
| T3 | 188 | 4.21 | 3–5 | 0 | 0 |
| T4 | 194 | 7.85 | 6–9 | 50 | 0 |
| T5 | 96 | 7.53 | 6–9 | 20 | 0 |

JS execution against exact source-pinned data verified counts, positive integer costs, no known source-floor violations under candidate assumptions, one rare signature per blueprint piece, no boss-exclusive inputs, rare parity across alternatives and 29 preserved dungeon-drop identities. The graph validators also passed for Asterfall/Frostmarch after new candidates. Identical alternate pairs are explicitly flagged for consolidation/redesign rather than pretending that two identical recipes are a choice. T2/T3 breadth, T5 mean versus T4, total resource concentration and real effort require further calibration; these are entry-compatible bills, not finished economy approval. New routes are not registered or mintable. Do not silently classify any earlier sets as rare without source reconciliation.

Frostmarch refinement adds early Frostflax (fibre) and Frostsalt (curing/tempering mineral) gathering candidates and functional weave, tempered plate and cured leather. Four T5 rare-blueprint sets retain their blueprint gate and receive distinct signature inputs: Shardrunner — Rime Fang from Rime Wolf; Dawnspire — Rimecap Heart from Rimecap Spirit; Citadel — Frostbound Insignia from Frostbound Raider; Bloodsteel — Snowhorn Horn from Snowhorn Hare. Each piece uses one signature material through its matching functional component. The fang uses an existing draft hook; the other three require new hooks and identity/anatomy verification. None is a verified grant. Distinct enemies prevent a single rare trophy from dominating every rare set. These are authoring proposals, not approved rates. Combined data pilot: 55 raw identity rows, 51 component definitions, 20 example bills. The individual recipe generator now runs in the dedicated native workflow; latest exact-head CI remains pending.

Next: calibrate quantity and resource concentration by actual acquisition effort, resolve 34 redundant alternative pairs and improve T2/T3 and T5 material breadth where it adds meaningful variety. Define ordinary and rare set acquisition budgets including blueprint RNG and processing, compare against older recipe drafts, reconcile authoritative source registration and profession access before canonical recipe promotion. No live recipes, rewards or inventories modified.
