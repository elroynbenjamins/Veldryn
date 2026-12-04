# Veldryn 2.0 main consolidation

The release target is 2.0.0, including the first public iOS release. This branch combines the latest saved lifecycle/core candidate, the first-iOS packaging and evidence work, current main, unified output stats, cinematic onboarding and skill-effect previews.

The onboarding changes are transferred relative to their UI parent. Importing that branch wholesale would replace newer, selectively reconciled core paths. The current material, equipment and server custody implementations are retained.

## Build boundaries

The standalone backend project preserves its `dist/server` layout. Save adapters that depend on the shared mobile save model compile in `tsconfig.equipment-v2-foundation.json`, with repository root and NodeNext resolution. `pnpm --dir backend typecheck` checks both projects. These adapters and their tests are not silently omitted from validation.

## Corrections found during integration

- Retain the shared Ability Damage and Healing & Shielding labels while preserving both equipment comparison regressions.
- Regenerate both Edge artifacts from the reconciled shared source.
- Use assertion methods compatible with the private combat assertion helper.
- Reject duplicate equipped tool-copy pointers across tier slots.
- Verify all 21 gathering sources while retaining the existing 15-node rare policy; the six additional base sources do not gain rare authority.
- Include the consolidation branch in platform export validation.

## Release work still required

Merging this foundation does not activate the isolated 2.0 controllers or disposable SQL fixtures. Complete production activity/reward routing, migration rehearsal, authenticated staging acceptance, Apple Sandbox billing/deletion acceptance and signed physical iPhone validation before store submission. Native signing, deployment and App Store submission are separate release steps.

## Validation evidence

- Full mobile suite: 454 of 455 passed initially; the single intro scroll policy failure was repaired and passed its focused rerun.
- Full mobile typecheck and both backend TypeScript projects passed.
- All 23 private UI contracts and six candidate-bound iOS erasure evidence tests passed.
- Equipment foundation: 20 of 21 passed initially; duplicate tool-pointer rejection was repaired and its suite passed.
- Saved processing, regional component chains and combat-to-save material SQL passed, including replay/rollback cases.
- Generated save-backed assembly passed all 469 recipes, 469 unique delivered copies, 29 dungeon exclusions, 85 craftable sets and 175 milestone crossings. Deferred storage recovery, account blueprint learning, saved skills and specialization projections passed in the disposable fixture.
- Exact generated roll compatibility passed 1,680 cases (1,640 compilable; 40 intentionally blocked by authored innate policy) and 5,886 negative cases.
- Compatibility crosswalk and unified output tests passed after integration repairs. The standalone combat sweep's missing-argument generated-catalogue case passed when invoked with its required generated inputs.
- Both canonical Edge bundles passed byte-for-byte parity and private-code isolation.

The Edge audit workflow's temporary-directory expression belongs on its runner step, not the job environment. The foundation compilation also explicitly includes launch-combat and scouting discovery modules required dynamically by the generated SQL fixture.

Final hosted integration run: 57 checks passed, including full mobile core, both platform exports, source validation, Edge audit, regional PostgreSQL and Exploration. Native Android/iOS builds and long combat matrices were still running. The external Cloudflare build check failed independently. The remaining Equipment workflow failure exposed stale fixture assumptions; all nine Equipment SQL suites and both mobile catalogue/comparison suites now pass locally after fixing regional herb provenance, a duplicate fixture variable and import initialization order. These final edits affect tests only. Hosted validation on the final merge remains required before a release build is approved.
