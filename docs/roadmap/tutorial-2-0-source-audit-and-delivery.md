# Tutorial 2.0 — source audit and delivery plan
2026-12-02 — Pass 1, internal design review. No runtime, reward, flag or migration changes. Companion to [2.x goals](2x-development-goals-and-onboarding.md). Source inspected on main at acbfebc2ccb0c229e8f024e8e362fb526008a330; hidden release branches may differ.

## Source findings
- [First session selector](../../apps/mobile/src/core/first-session-tutorial.ts) is read-only and follows QST_001–005: starter food, five Moss Rats, gathering L2, Ironwood preparation/travel/scouting, two equipped pieces, L10, quest claims. It embeds L7, 96-second scouting and named items/activities in guidance. Validate all against the integrated release; do not assume legacy numbers remain correct.
- [Tutorial preferences](../../apps/mobile/src/core/tutorial-preferences.ts) stores local per-character acknowledged IDs, serializes writes, tolerates storage failure, and normalizes legacy IDs. Preserve these semantics. Current selector returns undefined for acknowledged steps even if the underlying quest remains incomplete; persistent next-objective and replayable help should be separate read-only projections, not duplicate quest progress.
- [First session popup](../../apps/mobile/src/components/FirstSessionTutorialPopup.tsx) makes food_setup non-dismissible; other steps offer Later. Keep safe food guidance but evaluate whether a nonblocking alternative is possible in the integrated runtime; test escape/recovery if supplies or network are unavailable.
- [Main screen tour](../../apps/mobile/src/core/main-screen-tour.ts) already has six navigation stops and a replay link; reuse beacons and existing help rather than another mandatory tour.
- [Global popup priority](../../apps/mobile/src/core/global-popup-priority.ts) permits one global automatic popup and prioritizes rewards, tour and unlocks above first session. Keep single-modal arbitration; avoid stacked announcements or feature-unlock starvation.
- [Early feature unlocks](../../apps/mobile/src/core/feature-unlocks.ts) currently declares Guild L7, Party L10, regular Dungeon L25, event general access from L1; other features use account quest evidence. These are source observations, not new 2.0 balance decisions. Preserve earned legacy access and validate client/server agreement. Companion copy references Expeditions; update for Scouting only if that cutover is approved.
- [Existing tests](../../apps/mobile/tests/first-session-tutorial.ts) cover food, quest progression, claims, locked/malformed state, legacy IDs, nonmutation, tour and preference failures. These definitions were inspected, not executed. Extend, do not discard.

## Proposed teaching flow
| Moment | Learning objective | Verified evidence / fallback |
|---|---|---|
| Character selection | Role, solo strengths, team contribution | Actual class catalog; no comparative claims without balance evidence |
| First combat preparation | HP, food/auto-eat, safe hunt | Confirmed food configuration or explicit safe alternative; no premium dependency |
| First hunt | Automatic combat, ability feedback, enemy choice | Actual activity start and settled combat receipt; never grant quest credit from a popup |
| First collection | XP, rewards, offline behavior, next objective | Server-confirmed settlement; explain pending/failed claims and retry |
| First gathering | Combined skill progression, resource sources | Verified skill progress and actual available activity |
| First equipment upgrade | Equip, compare, role-relevant stats | Real owned item/equip evidence; attainable deterministic upgrade path; no forced random rarity |
| First crafting | Gather/refine/craft a useful item | Available recipe and affordable ingredients; explain missing items |
| First skill/ability choice | Combined skill level and build options | Actual unlock/point availability; no forced irreversible selection |
| Ironwood and onward | Travel, scout when required, boss gates | Current canonical access and scouting mode; preserve inherited access |
| Subsequent unlocks | Faith, companions, pets, loadouts, guilds, parties, dungeons | Real unlock predicate and correct route; optional replayable guide |

Ordering after first gathering is a proposed design change, not authorization to reorder canonical quests or grant rewards. Introduce later features at their actual unlocks. Keep market/world boss/party event/collection hub expansion/dungeon modifiers/guild PvE/crises out of the 2.0 tutorial until those releases.

## Guidance state boundaries
Separate durable gameplay truth (quests, activities, receipts, equipment, unlocks) from presentation preferences (seen, deferred, replay). The existing quest selector remains authoritative for which story objective is active until Story 2.0 cutover is explicitly approved. Persistent next objective remains accessible after Later or Open. Opening a destination never awards XP, resources or completion. Recompute on real snapshot changes, not on local timers alone. No new reward currency, separate tutorial level or player progression track.

## Delivery passes
| Pass | Output | Exit condition |
|---|---|---|
| 1 | Source audit, learning sequence, integration risks | Documented (this pass) |
| 2 | Reconcile actual integrated 2.0 quest/skill/combat/equipment/scouting contracts | Pin candidate refs and exact unlock/source data; identify conflicting legacy copy |
| 3 | Read-only persistent next objective and contextual guidance contract | Acknowledgement does not erase goal; legacy IDs and access preserved; no gameplay mutation |
| 4 | Starter combat and food guidance | Nine class fixtures, depleted supplies, pending/failed claims, safe recovery |
| 5 | Gathering, crafting, gear and skill-tree teaching | Actual reachable upgrade/recipe/skill actions and profession-first path |
| 6 | Travel, scouting, social and feature-unlock handoff | No inaccessible instructions; approved Scouting/legacy branches tested; no popup stacking |
| 7 | Returning player tour, replay and accessibility | No quest/reset/reward duplication; guest transition, alt, restart and localization |
| 8 | Full staging first-session rehearsal and release decision | Exact-head CI, real Android/iOS device QA, early funnel baseline and all critical defects resolved |

## Validation matrix
Test fresh guest, fresh registered account, guest conversion, legacy/migrated account with claimed first five quests, partial tutorial, parked/alternate character, storage failure, app kill mid-step, activity already running, food missing, wrong activity, locked region, interrupted claim, already-owned gear, delayed unlock, offline resume, unavailable network, localization expansion, large text and small screens. All nine classes; role appropriate first hunt/supply budget. Verify no modal deadlock, unreachable action, stale hardcoded threshold, duplicate rewards or lost earned access. Measure first hunt start/collect, first meaningful upgrade, first gathering/craft, next-goal discovery, first session completion and later retention without collecting unnecessary personal information. No numeric retention targets approved.

## Dependencies and limitations
Reconcile current-main Progression #2174, hidden Combat/Skills/Equipment/Enemies and Gathering, current-main Scouting #2165 and Story/Journal #2166 with the actual coordinated release candidate. Keep optional content gated. Progression #2174 deliberately excludes cross-Combat persistence; Scouting remains hard-gated and production-unmigrated; Story remains unmounted with server/atomic release flags false. This source review is not a playtest, does not establish exact-head passing CI, and does not change player-facing behavior.
