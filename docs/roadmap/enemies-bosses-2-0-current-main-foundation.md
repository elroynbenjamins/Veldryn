# Enemies & Bosses 2.0 — isolated current-main foundation

2026-12-02 — hidden review only. Rebuilt from the old Enemies/Bosses review without merging its stale parent history.

## Rebuild

The original #1430 review contained 29 changed files. All 29 paths were absent from current main, so the review could be rebuilt additively without overwriting live runtime files.

Static dependency review exposed two categories:

1. **Enemy-owned missing foundation**
   - `backend/src/server/combat/enemy-v2-prototype.ts`
   - `backend/src/server/combat/v2/enemy-engine-authority.ts`

   Both were recovered from the reviewed parent line. They remain explicit opt-in/server-authority contracts and do not alter the live combat engine.

2. **Cross-system integration**
   Old boss/full-tier matrices imported Skills 2.0, Equipment 2.0 and resource runtime, while a disposable reward writer imported the private solo settlement stack. Those files were removed from this isolated foundation and remain owned by later Combat integration.

The resulting branch has **20 code files and 47 relative imports with zero unresolved modules**.

## Included

- deterministic Enemy 2.0 prototype transform with explicit ruleset/server seed;
- persisted-snapshot Enemy authority/digest contract;
- authored T1 introductory enemy kits;
- enemy kit composition and persisted verification;
- Asterfall/regional boss prototypes;
- named boss cast/phase counterplay contract;
- boss pacing/balance diagnostics;
- focused Enemy/Boss contract tests;
- unmounted mobile boss counterplay/replay preview;
- EN/ES/DE/RU/TR preview copy carried from the reviewed source;
- dedicated isolated workflow and typecheck.

## Deliberately excluded

- live Combat 2.0 engine activation;
- Skills/build/resource-runtime integration;
- Equipment scaling/affix/set-effect integration;
- full cross-tier or full-gear encounter matrices;
- solo persistence/reward settlement and reward writers;
- dungeon, Q-Mode, World Boss or Party Event replacement;
- production/staging database changes;
- release flags, live navigation or player migration.

## Validation

The dedicated workflow:

- rejects imports into Skills/Equipment/resource/solo-settlement V2 contracts;
- compiles only the isolated Enemy/Boss source and tests;
- runs the focused Enemy/Boss tests;
- runs the hidden mobile preview runtime/UI checks;
- typechecks the current mobile app;
- fails if the Boss V2 preview is mounted from a live screen.

This keeps Enemy/Boss content reviewable while Combat 2.0 RNG/engine work proceeds independently.

## Release dependency

This slice is not independently releasable. The coordinated 2.0 candidate must later integrate it with accepted Skills/Passive Tree, Equipment, Progression and Combat authority, then rerun the cross-system matrices that were deliberately excluded here. No authored balance value in this branch is a production authorization by itself.
