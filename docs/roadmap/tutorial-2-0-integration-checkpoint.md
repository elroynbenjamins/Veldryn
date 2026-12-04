# Tutorial 2.0 — passes 2–3 integration checkpoint
2026-12-02. Hidden review only. No UI mount, runtime flags, reward grants or migrations.

## Pass 2 — source evidence and unresolved cutover
| Track | Pinned evidence | Tutorial implications |
| --- | --- | --- |
| Story / Journal #2166 | 9489650d6f7e02f0007c1295b6c7ef8cb78e50d7, current-main rebuild + story-journal-host-review.ts | Navigation intents only, account/character-specific return context, fail closed for unavailable Scouting host. Server/atomic release flags remain false; no authority to access or reward. |
| Scouting #2165 | ee602d47cc21f0322c9cab08cfa0dc441f10b2aa, current-main rebuild + exploration-scouting-tutorial-review.ts | Free guide, background assignment, report claim; another character can occupy shared slot; retained discovery/access must not force rescouting. UI cutover remains false and production has no Scouting migration. Legacy QST_003 96-second active route copy is inappropriate after cutover. |
| Enemies #1430 | 88ed156b4a04a16b694793892bbb7c3df93bc7a9, docs/combat-v2-enemy-t1-boss-counterplay-private-20261119.md | T1 eight archetypes with one authored ability and no random traits; boss tells and class-neutral counterplay. Do not promise numerical safety, damage or survival before integrated class balance. |
| Progression #2174 | e05dce8f38ee4748d6470f5014a3e975cdbf31f9, isolated current-main rebuild | Overall level, independent professions and source-receipt projections are isolated from stale Combat persistence. Exact-head Progression/PG17 CI is required before integration. |
| Equipment set budget #2008 | 73f746344e071f0d34bf9f022cb9f87d002008e3, PR scope only | Mixed-set budget review, no approved final coefficients. |
| Combat shared engine #1854 | 55036b5a13c291ede681213feb829e6de2824d54, closed unmerged PR | Not a canonical release head; locate successor consolidated head before approval. |

Existing first-session source blob 55d19b05684bf502666f94ff443fe1d025a13410 uses QST_001–005, hardcoded food quantities, 5 Moss Rats, gathering L2, Ironwood L7 and 96 seconds, 2 equipped pieces and character L10. These are legacy observations, not approved 2.0 values. Scouting guide and Journal navigation are intentionally separate review contracts. They must be reconciled with the actual coordinated release before mounting any new guidance. Pass 2 remains partial: no verified single release-candidate head, combined skill progression contract, reachable recipe matrix, or exact cross-engine settlement parity. Do not create a second quest authority.

## Pass 3 — persistent objective review implementation
apps/mobile/src/core/first-session-objective-review.ts reuses the existing legacy selector. An acknowledged tutorial popup may disappear while its underlying objective remains visible to a future consumer. Food setup is a contextual preparation prompt rather than a replacement story objective. Progress and claim eligibility come from the supplied quest snapshot. Returned steps are detached shallow copies of the flat step contract; the source state and definitions remain unchanged. Missing/locked/completed ladder fails quiet. The current live selector, preference storage, popup behavior and quest settlement are untouched. This is intentionally a legacy projection baseline, not a 2.0 Scouting/Journal adapter or UI.

Ten regression scenarios appended to existing first-session tutorial test suite: acknowledgement, claim, completed legacy ladder, food preparation/depletion, progress, running activity, missing/locked data, absent character, nonmutation/detached view. Test definitions added; results require exact-head CI. Reuse existing localization keys only; no new player-facing text.

## Next
Pass 4: inspect actual starter class and food/reward contracts on the consolidated 2.0 head, validate safe hunt and recovery for nine classes, adapt objective guidance only with verified data. Pass 5: combined skill, gear and recipe availability. Pass 6: dedicated Scouting/Journal adapter and progressive unlock handoff. Pass 7: returning player tour, replay and accessibility. Pass 8: integrated staging and device rehearsal.
