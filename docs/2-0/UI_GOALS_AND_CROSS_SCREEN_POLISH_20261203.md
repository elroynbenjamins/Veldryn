# Pass 18 and cross-screen polish — 2026-12-03

## Scope
Private UI 2.0 review only. Quests has story/daily/weekly/monthly objectives and verified fixture claim attention. Journal is separate and read-only; event view uses existing event lifecycle, currencies, milestones and phase gating with explicit synthetic dates. No new reward authority. Weekly orders, full account journal, event shop, full action integration and localization remain to be integrated.

## Shared polish
- Stable tab label weight across selected/unselected state; wrapped cells no longer stretch into uneven last rows. Tabular stat values.
- Reusable 44dp heading back control; allies, party and shell fallback/detail screens adopt it. Artwork-overlay back unchanged.
- Shared bounded accessible progress line; social and goals use it. Combat cast accessibility values clamped without altering fixed lane height.
- Fixed portrait placeholder footprint on allies; reset disclosure on changing fixture.
- Shell automatically applies event and dungeon setup context when in standard mode, preserving manually selected QA contexts. Nav labels explicit; narrow shortcut wrap.
- No edits to App routing, live gameplay, balances, saved themes or Edge bundles.

## Audit / blockers
Pass 17 head cba14d7047d2f48f000949c8d05ea2ef0b05ce25: all 12 PR workflows failed. Mobile UX job 144153557574 reports missing equipment-v2-catalog and equipment-v2-recipes imports in equipment-browser-v2-preview and nullable state.character in game.ts:311. Mobile core job 144153557349 reports gameplay and co-op generated Edge bundles out of sync. These are build blockers, not proof of device UX. Do not mask errors, fabricate catalogue content, regenerate partial bundles or merge. Resolve on core integration branch, regenerate both bundles from full shared source, rerun CI. Device matrix 320/360/390/430dp, 1.0/1.3/1.6 font scale, TalkBack/VoiceOver, 0→1→many combat effects, locked/empty/claim-ready/claiming states remain mandatory. Source tests are not compiled or native QA.

## Follow-up refinement
Seasonal dungeon shortcut explicitly starts on Seasonal rather than Solo. Standalone recipe/loadout headings remain available, but are suppressed when the parent owns the heading. Five-tab bars use three columns at ordinary font scale on widths >=360, reducing three rows to two. Expedition rows avoid empty portrait boxes; missing ally artwork retains the portrait footprint. Source regressions cover the revised shell entry.
