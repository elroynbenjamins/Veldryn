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
