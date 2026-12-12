# Veldryn 2.0–2.9 — development goals and onboarding
Owner direction: 2026-12-02. Internal planning only; version sequence is agreed direction, not a public release promise or authorization to activate hidden features.

## Release sequence
| Version | Focus |
| --- | --- |
| 2.0 | Combat, Enemies & Bosses, Skills & Abilities, Equipment; coordinated supporting progression and onboarding |
| 2.1 (2.1.0) | Refinement and polish; Regional Combat (Sunscar patrol, elites and regional boss) |
| 2.2 | World Bosses |
| 2.3 | Party Events |
| 2.4 | Player Market |
| 2.5 | Refinement and polish |
| 2.6 | Collection Hub |
| 2.7 | Dungeon modifiers |
| 2.8 | Guild PvE expeditions and raids |
| 2.9 | Dynamic world events and regional crises |

2.0 supporting scope: crafting, gathering/tools, class skill consolidation, Faith, activity loadouts, regional progression, economy/reward balancing and player migration/asset conservation. Exploration/Companion Scouting (#1723) and Main Story/Quests/Journal (#1947) must be reconciled with coordinated release readiness; required tutorial and progression compatibility must ship with the foundation. Do not silently promote unfinished optional features into 2.0. World Bosses, Party Events, Market, Collection Hub expansion, dungeon modifiers, Guild PvE and dynamic world events remain separately gated for their assigned releases. No dates promised.

## 2.1.0 Regional Combat
Owner direction: 2026-12-12. Hide the World Regional Combat panel throughout 2.0.x; preserve its catalogue, runtime, receipts and reward foundations. Target 2.1.0, not automatic activation at a version bump. Before release, activate the intended regional content through the approved server rollout, validate story/level access, cooldowns, authoritative reward settlement and Gem 2.0 economy, and ensure the UI reflects actual access. Review compact zone integration, monster/gem icons and idle repeat encounters before launch. Existing gems and progress must be preserved. Explicit release approval and staging/device QA are required; do not activate any unrelated regional or future-release systems.

## Permanent priorities
1. Tutorial and starter experience: 2.0 release requirement and ongoing priority.
2. System consolidation: ongoing, emphasized in 2.1 and 2.5. Connect objectives, journal, companion progression, guild activities, event navigation and stat explanations; preserve earned progress.
3. Everyday player experience: ongoing, emphasized in 2.1 and 2.5. Clear next goals, compact consistent mobile layouts, item sources, offline summaries, gear comparisons, useful loadouts, inventory and queue management; reduce repetitive obligations.
4. Collection and achievement progression: 2.6; connect existing Bestiary, Resource Codex, mastery, achievements and collections without duplicate ownership or unnecessary currency.
5. Guild PvE expeditions/raids: 2.8; build on existing shared encounter work, asynchronous participation, role-fair contribution and meaningful guild goals.
6. Regional crises/dynamic world events: 2.9; reuse world event infrastructure, allow combat and profession contributions, avoid punishing offline players.

## 2.0 onboarding acceptance criteria (proposed implementation checklist)
- New player can create a character, understand Tank/Damage/Support roles, start the first hunt and recognize the current objective without external guides.
- Teach through actual actions in context rather than a long mandatory introductory text dump. Introduce mechanics when relevant, with short explanations, one clear action and visible success feedback; allow optional guidance to be dismissed and revisited.
- Explain idle/offline progress, activity queue, safe activity choices, HP, food/auto-eat and what happens when supplies run out.
- Guide first gathering, processing/crafting, first meaningful equipment upgrade and equipment comparison; explain rarity, quality and affixes progressively, not all at once.
- Teach combined skill progression, abilities, skill tree, class build choices, combat statistics and CP versus actual encounter suitability when available. Introduce Faith, pets/companions and loadouts at their actual unlocks; align Scouting guidance with whichever approved runtime is enabled.
- Teach world travel, region requirements and boss gates. Introduce guilds, parties and live/offline dungeons when unlocked, without forcing participation or presenting unreleased content.
- Maintain a persistent next-step objective and replayable contextual help. No tutorial dependency on premium purchases, rare RNG, another player, or an inaccessible activity. Optional profession paths should remain viable without unnecessary combat gates.
- Provide returning/migrated players a short optional 2.0 changes walkthrough; never reset completed legacy tutorials or duplicate rewards, and preserve existing access.
- Verify every tutorial action against actual release-candidate mechanics, unlock conditions, server-authoritative receipts and localization; test interruption/resume, app restart, guest/account transition, existing players, alternate characters and small-screen Android/iOS. Check all supported languages. Validate first-session funnel and early progression in staging with real device QA before release. No arbitrary retention target until a baseline is measured.

## Suggested first-session sequence (not final timing or rewards)
Create hero and explain class role → first hunt and HP/food → collect progress and idle explanation → equip first upgrade → gather and craft → introduce skill/ability choices → choose next goal. Later mechanics appear at their real unlocks, not in the first few minutes. Returning-player tour is separate and optional.

## Delivery discipline
Finish and verify coordinated 2.0 core, migration and onboarding before expanding live scope. Each later release requires fresh exact-head CI, appropriate staging and device validation, economic/role balance and explicit activation approval. 2.1 prioritizes core feedback and accessibility; 2.5 prioritizes economy/social refinements after 2.2–2.4. Reuse existing systems, avoid unnecessary currencies and XP bars, and maintain idle-first play. Seasonal events, fixes and small QoL patches can continue independently subject to release gates.
