# Tutorial 2.0 — pass 6 progression, travel and feature guidance
2026-12-02 — hidden review, not mounted. No runtime, quest, XP, reward, release or access changes.

## Pinned dependencies
Progression #2174 e05dce8f38ee4748d6470f5014a3e975cdbf31f9: isolated current-main character-progression-preview-v2.ts distinguishes overall level, combat level and combined class_combat mastery. The independent profession/source-receipt contracts no longer depend on stale Combat persistence adapters. Use the eventual canonical authenticated read model; do not infer ability unlocks from mastery or overall level.
Scouting #2165 ee602d47cc21f0322c9cab08cfa0dc441f10b2aa: rebuilt on current main, exploration-scouting-tutorial-review.ts retains free guide, separate background assignments, report collection and account slot custody. It is not approved live; UI cutover remains false and production has no Scouting 2.0 migration. The actual host must bind assignment ownership and exact route eligibility; never derive claimability from local wall time. Story #2166 9489650d6f7e02f0007c1295b6c7ef8cb78e50d7 is also rebuilt on current main; story-journal-host-review.ts requires identity-bound return context and an available Scouting host, while Story server/atomic release flags remain false.
Legacy feature-unlocks.ts uses account-wide earned access; preserve it and do not infer new 2.0 access from legacy numerical gates. All later releases remain excluded.

## Review implementation
progression-travel-learning-review.ts requires matching account, character and snapshot revision; caller must derive verified evidence from canonical authenticated services, not arbitrary client inputs. Returns non-authorizing view states only.
- Progression: separate overall, combat and combined mastery labels, contextual ability and skill-tree teaching based on explicit availability. Levels are display evidence, not recalculated here.
- Travel: distinguish legacy active exploration versus approved background Scouting. Review exact assignment/report only when identity is present; pending/other-character assignments do not suggest new dispatch. Completed quest offers review of claim, claimed/locked does not restart. Discovery and travel eligibility are separate. A canonically available background assignment can be reviewed even if travel is locked; this never grants travel. No assumptions about free guide availability or duration beyond canonical source.
- Feature guides: bounded 2.0 baseline allowlist (Faith, pets, companions, loadouts, guilds, parties, dungeons). Must be released, unlocked and have an accessible route. Acknowledgements suppress automatic prompts, not replay. Future feature IDs ignored, duplicate evidence rejected. Host must integrate existing single-popup arbitration and account-scoped acknowledgements; this review does not emit popups or track unlock transitions.

22 additional regression scenarios authored in existing first-session tutorial suite. Synthetic input tests only; no actual integrated host adapter, translations, gameplay simulation or device validation. Prior head db3b8515 had workflows queued/running and asset parity skipped at inspection. Exact-head green CI required.

## Next passes
7A returning-player walkthrough based on actual migrated evidence, opt-in and replayable, no quest/reward reset.
7B accessibility and compact device guidance, one modal at a time; localization for all supported languages, interrupt/resume, alternate character and guest conversion.
8A canonical integrated adapters and real end-to-end first-session scenarios (including prior incomplete passes 2, 4 and 5), balance and actual reachable first equipment upgrade.
8B staging and Android/iOS device rehearsal. No release without actual 2.0 integration and approval.
