# Veldryn 2.0 core release scope — 2026-12-03

Owner direction: focus on making 2.0 release-ready; new Party Events and other later expansions are not required for initial 2.0. This is a scope and acceptance decision, not an activation authorization.

## Required at launch
- Core classes, nine classes / eighteen specializations, Skills and Abilities, passive trees and class synchronization.
- Equipment, crafting, gem/socket and ownership/custody integration; T1–T5 gear, recipes, source coverage and combat balance.
- Combat, enemy kits, regional bosses, existing dungeon compatibility; deterministic, server-owned outcomes and exact-once rewards.
- Character/profession progression, gathering, refined resources, tools, relevant loadouts and Faith compatibility. Core progression independent of unreleased event rewards.
- Core player-facing mobile UI, onboarding and understandable progression routes, accessibility, Android/iOS builds.
- Existing saves, account entitlements, premium purchases, inventory and currency preservation. Migration rehearsal, retry/rollback, no client authority, no silent data loss.

## Deferred
- New Party Event 2.0 and World Boss 2.0 functionality (including event-specific gathering equipment acquisition), Player Market, nonessential social expansions and future T6–T9 content.
- Keep existing live feature behavior and old owned equipment/rewards. No replacement, destructive deletion or new route activation for deferred systems.
- Do not use deferred-system work as an initial release dependency. Existing tests remain intact; a failure that breaks live compatibility or a shared core contract remains a blocker.
- Do not make inaccessible deferred content mandatory for core recipe acquisition or progression.

## Integrated branch acceptance
- Full Combat 2.0 skills workflow (all 6 jobs); Equipment foundation and browser; choice progression; Enemies/Bosses; existing dungeon, Q-Mode and live compatibility regressions.
- Dedicated Progression and disposable PG17 contracts; Gathering T1–T5 and existing activity loadout settlement tests; material source and pacing audit. Future-tier evidence is informative, not an initial-release content requirement.
- Mobile typecheck, mobile core/UX and both platform exports, followed by actual Android/iOS release build and device checks.
- Exact committed gameplay/co-op Edge parity plus private-authority isolation. Candidate audit is evidence, not a bypass.
- Review actual player migration and explicit server activation separately. Hidden SQL fixtures are not a production migration plan.
- Reconcile against current main and validate the resulting commit, not just older isolated branches.

## Baseline evidence (PR #2245, 527e608da965a1c4251733e3530099ab11e5b638)
- 13/16 workflows passed; both failed workflows report generated Edge parity, one platform smoke skipped. Full Combat 2.0 workflow passed, including 540 synthetic fixtures, 432 ten-slot integration cases and PostgreSQL disposable tests.
- Audit artifact 15707936109 proves gameplay/co-op candidates contain no flagged private Combat inputs; both differ from committed generated files. Reachable changed shared source: activity-loadout-protection, activity-loadout-selection-storage, character-loadouts, crafted-gear-ownership, equipment-enhancement, game.ts. Review those behavior changes before committing generated outputs.
- Initial branch still hidden and unmerged. No production or staging deployment, migration, or feature activation.

## Consolidation order
1. Run missing core progression/gathering/loadout/platform checks on the integrated branch.
2. Recover missing Skills/passive-tree and full-range RNG independent regressions; reconcile the core material-source audit, excluding deferred acquisition routes from required sources.
3. Reconcile only core UI from the separate UI branch, retaining current live social/event screens. Never bulk replace shared live code.
4. Close Edge parity on a current-main release candidate, validate migration and activation end-to-end, then review native builds and final release gates.

## Crafting simplification — owner decision
One canonical recipe per craftable item, no alternative material route selector. Retain the foundation ID and current candidate economics, preserve all item identities, blueprint requirements and dungeon exclusivity. The launch design is 469 recipes for 469 craftable identities, plus 29 dungeon-only pieces. Historical alternatives are review/receipt compatibility data, not player-facing options or new launch recipes. Do not remove historical receipt verification or silently reinterpret stored job inputs. Component formulas and material variety across different items remain. Reconcile client/server canonical registration before enabling crafting.

### Material-source priority (previous dual-route audit, 6e06c4a3)
Native economy review passed; it did not authorize sources. T1 starter Moss Rat Pelt blocks 53 designs; T2 has legacy source references for all 94 bills (actual settlement still unverified). T3/T4: Dune Fibre 179, Dunewood 177, Sunscar Hide 135, Sunstone Ore 127 and Glassbound Dust 97 affected pieces. T5: Frostflax, Frostsalt, Frostcloth, Whitepine Log and Wintermint each affect 96 craft designs; 96 lack Gold/XP/time. Recompute these counts on the canonical single-route report before deciding quantities or rates. No event or Market dependency for mandatory acquisition.

The hidden current manifest has 169 pieces and 338 historical recipe rows; the new-start allowlist now uses the 169 foundation IDs, while old IDs remain available to verify already accepted jobs/receipts. The expanded 469-bill design is not yet registered. The private catalogue browser exposes only foundation rows. The stackable-material projection still rejects all EQ2_ keys: do not weaken that protection without a registered exact-ID material whitelist and authenticated source/processing receipts. Source grant, inventory registration, processing settlement, and updated 469-item client/server catalogue are the next release blockers.

## Component diversity — owner-directed refinement
Keep one recipe per item. Differentiate by equipment material and functional archetype, not interchangeable routes. Preserve T1/T2 entry bills in this pass; avoid making starter crafting unnecessarily complex. T3 plate/shields, cloth and jewellery no longer share an identical set of hidden raw dependencies; T4 leather, cloth and ranged bills no longer require Glassbound Dust. T5 heavy metal, leather, cloth, jewellery, melee, ranged, arcane and shields have fixed distinct pools using existing reviewed material/component identities. Needlefang Pelt is used only at its candidate level 52 or later; no additional rare material gates. All 20 rare-blueprint designs retain their authored rare signatures and all 29 dungeon-only identities remain excluded from crafting.

Independent recursive incidence calculation on the pinned 96 craftable T5 item identities: universal raw materials 5 -> 0; distinct raw identities used 13 -> 14; Wintermint 96 -> 76 pieces, Frostcloth 96 -> 73, Whitepine Log 96 -> 61, Frostsalt 96 -> 51, Frostflax 96 -> 43, Needlefang Pelt 0 -> 17. This calculation checks candidate source floors, not actual in-game acquisition. The native CI generator now compares the exact old and new single-recipe designs by tier, verifies IDs, rare signatures, profession/wear gates, Gold/XP/time and no changes to T1/T2, and rejects T5 universal raw dependencies. It reports raw unit deltas and recursive incidence; raw quantities are not equivalent gathering/combat time, so preserve the owner-directed slower progression by calibrating measured acquisition effort before promotion.

No new source grants or production material registrations in this refinement. The 469 canonical design bills remain disabled; existing server manifest and live recipes are not replaced. Continue with registered sources, processing, recipe promotion and actual acquisition-time checks after native CI validates the refinement.

## Sunscar acquisition integration
Starter SQL pilot passed on 0419def95ac2b99e3085a624c466a32d21f09081 (run 47088066203, job 144189359741): persistent exact registration, 16 retries, atomic rollback, owner isolation, restart. Expanded the same hidden/disposable transaction boundary to Dune Fibre, Dune Cloth, Sunscar Hide and Sunscar Leather, with a separate Sunscar policy version and intact starter receipts. Dune Fibre uses the existing authored gathering candidate EQ2_DUNE_FIBRE_PATCH, herbalism 26, Saffron Gate (ZONE_006); QA 85 seconds/action, 1 unit/action, requires trusted profession level and safe-access proof. Dune Jackal SUNMON_001 is the only supported Sunscar hide reward source in this pilot; 1 unit/victory is provisional, not approved rates. Do not grant hide from a scorpion or unverified Dune Strider. Processing uses existing design ratios (4 fibre -> 1 cloth, 3 hide -> 1 leather), provisional tailoring level 26 and 42 seconds/batch. The disposable registry now holds exactly six identities. Native extended tests pending. No new live route, material, inventory writer, or source receipt adapter deployed. Actual access rights, rates, tool-speed effects, reservation at job start, custody and canonical account save integration require implementation before activation.

### Identity continuity blockers before T5 promotion
- Equipment draft EQ2_FROSTFLAX vs gathering candidate EQ2_T5_FROSTFLAX (node EQ2_T5_FROSTFLAX_PATCH, level 46 vs equipment source floor 51).
- Equipment draft EQ2_FROSTSALT vs gathering candidate EQ2_GATHER_FROST_SALT (node EQ2_GATHER_NODE_GATHER_FROST_SALT, level 46 vs equipment floor 51).
- Existing Sunstone Ore, Dunewood, Sunscale retain canonical legacy IDs and level-26 entry source definitions; do not duplicate them. These definitions are not proof of actual 2.0 settlement or independent travel eligibility.
Reconcile each draft alias to one registered material identity and one validated source floor before minting any stock. No automatic inventory migration or renaming of a live item is authorized.

## Fabric utility for core launch
The five-tier training parity CI passed on f1194442 (run 47091245592, job 144200467080). Verified indirect-inclusive equipment design demand: Moss Cloth 43, Thorn Cloth 20, Dune Cloth 98, Soulweave Cloth 14, Frostflax Weave 43. The hidden fabric utility overlay additionally generates six real tool recipe replacements and four existing guild construction component replacements from checked-out source definitions. All five training outputs have at least one actual guild component consumer; no new guild feature or event is required. Keep tool cost multipliers, rare and blueprint gates, original item/recipe IDs, Gold, XP, duration, and existing construction targets. The overlay subtracts a positive portion of old inputs rather than adding a tax, and reports added fibre processing time and cost. It fails on unexpected source drift. T3 Dune Cloth uses guild seal materials; existing Oathstone tool gates are earlier than Dune Cloth access and are deliberately untouched. Guild construction is a finite long-term sink, not proof of perpetual recurring demand. Normal weekly shared-effort crafting could give repeatable participation credit after verified settlement integration; do not require fabric for every weekly project or introduce a new mandatory donation. No live recipe registration, stock mutation, or guild project change.

## Canonical Frostmarch identities and durable training jobs
Use EQ2_FROSTFLAX and EQ2_FROSTSALT as the sole proposed stack identities, with exact source mapping from the historical gathering draft node IDs and skill. Both source design floors are level 46. Draft item aliases must not be stored, credited or converted from player requests. The existing gathering review remains historical evidence and is not an authoritative inventory catalogue.
The hidden training catalogue pins all five calibrated fibre recipes including the existing 20% Gold surcharge. New versioned disposable SQL training jobs reserve input and Gold at start, enforce server-owned profession XP and one active job, and commit output, XP and completed receipt atomically at claim. Accepted economics are frozen. Existing starter/Sunscar QA receipts are unchanged; their provisional Dune Cloth processing path is NOT a second launch recipe and must not be mounted alongside the new version. Regression checks cover 16 duplicate starts/claims, cross-character/account ownership, insufficient stock/Gold, early claim, both output and XP overflow rollback, source identity and persistence. The 15-item registry and wallets are disposable fixtures only. Production source registration, authoritative account/character save integration, cancellation/refund policy, actual gathering throughput, and integrated CI remain outstanding. No live migration or activation.
