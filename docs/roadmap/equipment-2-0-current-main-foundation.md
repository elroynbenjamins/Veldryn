# Equipment 2.0 — isolated current-main foundation

2026-12-02 — hidden review only. This branch extracts Equipment 2.0 from the large current-main core umbrella so equipment catalogue, crafting custody and delivery can be reviewed without inheriting Combat 2.0 synchronization blockers.

## Scope

Included:

- mobile Equipment 2.0 catalogue, armament, expansion and recipe definitions;
- unmounted Equipment crafting catalogue/browser preview;
- authoritative-readiness, economy, foundation and legacy-audit projections;
- server Equipment 2.0 manifests, weapon families, rolls and mint gates;
- storage reservation, custody, transaction, commit-plan and receipt-coherence contracts;
- physical/virtual delivery and history;
- game-state/private-state boundary projections;
- gem identity, sidecar and verifier contracts that remain Equipment-owned;
- material origins/source and exclusive-acquisition policy reviews;
- mobile catalogue regression, server contract tests and standalone policy syntax checks.

All original files in this slice were additive relative to the 2026-12-02 current-main baseline; no current live runtime file was replaced.

## Deliberately excluded

- Combat 2.0 encounter adapters, set-effect combat runtime, boss matrices and Combat-owned equipment balance tests;
- choice-loadout gear UI/repository integration, which belongs with Activity Loadouts 2.0;
- the Combat-owned permanent-gem source integration test;
- live crafting commands, live navigation or production Equipment migration;
- generated gameplay/co-op Edge changes;
- release flags or player migration.

The first static dependency audit found two choice-loadout files and one Combat-owned test crossing those boundaries. They were removed from this slice instead of importing their parent systems.

## Isolation gates

The branch includes a dedicated Equipment 2.0 workflow which:

1. installs backend/mobile dependencies from frozen lockfiles;
2. fails if Equipment foundation modules/tests import `combat/v2`;
3. compiles `backend/tsconfig.equipment-v2-foundation.json`;
4. runs all included `equipment-crafting-v2-*.test.ts` contract tests;
5. syntax-checks the standalone blueprint/acquisition policies;
6. runs the mobile Equipment catalogue regression;
7. verifies the Equipment preview remains detached from production routes.

The existing browser-preview workflow remains as a second focused mobile check.

## Release boundary

This foundation is not independently releasable. It establishes source contracts only. Before Equipment 2.0 can be connected live it still needs:

- accepted Progression 2.0 proof/XP authority;
- approved Equipment balance and set/affix budgets;
- Combat 2.0 integration owned by the Combat slice;
- authenticated persistence and migration plan;
- inventory/bank/pouch transition and duplicate-custody rehearsal;
- player migration and legacy gear retention;
- staging economy validation;
- mobile device QA and tutorial integration.

Until then, Equipment 2.0 remains hidden, additive and unmounted.
