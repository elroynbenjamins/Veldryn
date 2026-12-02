# Skills & Passive Tree 2.0 — current-main presentation rebuild

2 December 2026. Hidden review only.

This slice rebuilds the approved Skills 2.0 **catalogue and passive-tree presentation/planning** on current `main` without carrying old Combat 2.0 execution, build repositories or allocation persistence.

## Included

- nine-class Skills 2.0 preview catalogue and detailed descriptions;
- two specialization identities per class;
- six active skills with three variants each;
- three passive branches per class;
- passive-tree camera bounds, focus and hit-testing;
- read-only graph route/search;
- hypothetical route planning with server-supplied caps;
- bounded alternative-route suggestions;
- class/stat visual language;
- the unmounted `PassiveTreeV2Modal`.

## Explicitly not included

- `SkillsV2PreviewScreen` full build editor;
- passive-tree authenticated repository/transport;
- connected preview host;
- allocation/refund/reset persistence;
- choice-loadout gear/extras;
- Combat 2.0 skill execution;
- specialization combat effects;
- public navigation.

This is intentional. The old full screen crossed into Combat-owned build authority and Equipment 2.0. Those should be integrated only after the current-main server contracts are rebuilt and their balance gates are green.

## Safety and validation

`SKILLS_V2_PUBLIC_ENABLED=false`. The client catalogue is documented as design-time preview data and is never a gameplay source of truth.

Initial static audit: **8 source files, 11 relative imports, zero unresolved modules**.

The dedicated workflow compiles the current mobile core and runs `skills-passive-tree-v2-foundation`, covering:
- all nine class catalogue shapes;
- specialization/skill/variant/passive copy completeness;
- passive graph route/search;
- bounded capped route planning;
- alternative route output;
- camera bounds/focus/hit testing;
- passive visual families/shapes.

CI also fails if the authenticated repository/connected host appears in this slice or if the preview becomes mounted in live app/navigation/game-command surfaces.

No runtime/release-readiness claim until exact-head CI completes.
