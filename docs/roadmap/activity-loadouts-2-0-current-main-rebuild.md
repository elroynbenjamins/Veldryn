# Activity Loadouts 2.0 — current-main foundation rebuild

2 December 2026. Hidden review only.

The former Activity Loadouts review was stacked on an older 2.0 line and coupled its editor/storage work to queue-boundary and gathering-settlement hooks in `game.ts`. This rebuild starts from current `main` and separates the safe saved-preset foundation from those runtime integrations.

## Included foundation

- hidden pet and grouped Faith metadata on saved character loadouts;
- strict metadata normalization using the released Faith catalogue;
- inactive preset editor validation without applying equipment, pet or Faith state;
- preservation of hidden metadata when an ordinary loadout is normalized, resaved or renamed;
- preservation of inaccessible future loadout slots when editing an unlocked slot;
- exact-copy and legacy item protection for equipment referenced by saved presets;
- non-authorizing activity-to-preset routing review;
- persisted regional-final-boss slot-unlock evidence review;
- hidden Gathering 2.0 speed/reward/display and World Boss gathering catalogue review surfaces;
- unmounted preview components.

## Deliberately deferred

The following old review pieces are **not** in this foundation:

- `activity-loadout-transition-review.ts`;
- `backend/online/activity-loadout-reservation-review.ts`;
- `backend/online/gathering-speed-settlement-review.ts`;
- queue-boundary callbacks in `game.ts`;
- optional gathering-rate settlement parameters in `game.ts`;
- automatic runtime switching or server persistence.

Those are integration work. They must be rebuilt against the current queue, offline settlement, combat reservation and gathering reward pipeline rather than copied from the stale branch.

## Safety

`ACTIVITY_LOADOUT_EDITOR_LIVE=false` and `GATHERING_SPEED_V2_LIVE=false`. No app route mounts the editor/preview, no command applies the metadata, and the branch does not alter release flags, production data or Edge bundles.

Current main already contains grouped Faith selection support, so this rebuild reuses that runtime rather than carrying an older Faith implementation.

## Validation

Static dependency audit on the initial reduced source surface: **16 files, 100 relative imports, zero unresolved modules**.

The dedicated `Hidden Activity Loadout foundation` workflow compiles the current mobile core and runs `activity-loadout-foundation-review`. It also fails if the old transition/gathering-settlement modules are reintroduced or if the hidden editor is mounted into live app/game-command surfaces.

The focused regression covers metadata normalization/preservation, hidden-slot preservation, selection validation, saved-loadout equipment protection, routing decisions, server-evidence slot unlock projection and Gathering bonus presentation.

No release-readiness claim is made until exact-head CI completes.
