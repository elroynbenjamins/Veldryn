# Veldryn 2.0 core — current-main rebuild, 2 December 2026

> **HIDDEN REVIEW / RELEASE HOLD.** This branch does not activate Combat 2.0, Equipment 2.0, Progression 2.0, Gathering 2.0, Player Market, World Bosses, Party Events or any other unreleased 2.x system. It must not be merged to the live release branch until the coordinated 2.0 gates are satisfied.

## Why this rebuild exists

The prior consolidated core review (#2012) had accumulated 2,571 mainline commits of drift. A direct forward merge produced genuine conflicts and would have risked replacing newer 1.x reliability, event, UI and server work. The core review was therefore reconstructed from current main instead of force-resolving stale history.

Initial comparison of #2012's 279 changed files against current main showed:

- **264 additive files** with no current-main path conflict;
- **13 genuine overlaps** requiring explicit reconciliation;
- **2 files already byte-identical** to current main.

The additive review surface was transplanted first. Stacked dependencies that did not appear in #2012's PR diff were then recovered only when dependency closure proved they were required.

## Recovered stacked dependency layers

### Combat / Equipment authority layer

The old consolidated tree contained a hidden Combat/Equipment V2 dependency layer that was already present on #2012's stacked base and therefore absent from its PR diff.

Recovered additively, without overwriting current-main files:

- **131 Combat 2.0 files** under the server combat tree;
- **55 Equipment 2.0 server files**;
- the narrow mobile Equipment V2 authoritative-readiness + legacy-audit contracts;
- eight missing Skills/Equipment V2 preview/content contracts required by the rebuilt mobile review.

Recursive relative-import audit:

- all **131 recovered Combat files** resolve their relative dependencies;
- all **55 recovered Equipment server files** resolve their relative dependencies;
- the original #2012 added-import surface contains **567 relative import references**; every real import resolves on the rebuilt tree;
- the four remaining textual matches are deliberate fixture strings in `combat-v2-edge-isolation.test.mjs`, not module imports.

## Live-engine isolation

The old consolidated branch replaced `backend/src/server/combat/engine.ts` with the large V2 authority engine. The rebuild deliberately does **not** do that.

- current-main live `engine.ts` remains unchanged;
- the hidden authority engine is isolated as `backend/src/server/combat/engine-v2-review.ts`;
- hidden Combat V2 tests/review modules, hidden unified encounter/reward modules and the hidden Party Event EQ2 bridge point to the isolated review engine;
- a full scan of the original #2012 backend TypeScript surface and the recovered 131-file Combat base was used to remove hidden V2 bindings to the live engine.

The isolated engine includes the later final-action-tick correctness fix from #2133: an action-stream kill on the final tick resolves to victory/wipe before timeout.

## Current-main overlap policy

The rebuild preserves current-main behavior unless a narrow hidden-review contract is required.

Reconciled:
- loadout metadata can preserve hidden pet/Faith selections without activating them;
- loadout disposal protection includes hidden saved presets;
- Progression 2.0 validation script and companion JSON compiler options are restored;
- `game.ts` exposes optional, nonpersisted queue-boundary and Gathering-rate review hooks while preserving current recovery, Daily Supply, weather/mastery/affinity and live tool behavior;
- frozen Gathering 2.0 tool effects replace only the tool channel in review settlement and do not double-count the live tool channel;
- synchronization victory-loss evidence from #2129 is emitted before the blocking assertion.

Explicitly **not** replaced from the stale branch:
- current Faith implementation and Faith types;
- live combat engine;
- current gameplay Edge bundle;
- current co-op Edge bundle;
- current Edge verification workflow.

The current Faith code already supersedes the older grouped-selection patch and contains later reservation/orphan-recovery reliability work.

## Protected live-source readback

At the rebuild review point, these files are byte-identical between current main and the rebuilt branch:

- `backend/src/server/combat/engine.ts`
- `backend/supabase/functions/gameplay/index.ts`
- `backend/supabase/functions/coop/index.ts`
- `apps/mobile/src/core/faith.ts`
- `apps/mobile/src/core/faith-types.ts`
- `.github/workflows/verify-gameplay-edge.yml`

This is intentional. Hidden 2.0 source must not enter the live generated Edge artifacts during reconstruction.

## Known real blockers preserved

The rebuild does not reinterpret existing failing evidence as success.

Prior real CI evidence on the stacked synchronization line found:
- an action-stream damage-ratio case around **0.843×**, below the **0.85×** lower fence;
- **two** matched baseline victory → synchronized timeout regressions under the legacy RNG evidence policy.

The final-tick fix addresses terminal classification on the final action tick, but it does not prove the synchronization balance fences are satisfied. The rebuilt review therefore remains release-held until normal exact-head CI reproduces and resolves the remaining failures.

## Generated Edge boundary

The gameplay/co-op generated files intentionally remain current-main output. They must **not** be copied from the old consolidated branch.

After the rebuilt source graph, balance policy and exact-head test suite are accepted, regenerate the canonical gameplay and co-op bundles from the coordinated 2.0 candidate and verify:
- byte-for-byte source provenance;
- hidden-release boundaries;
- no accidental 2.0 activation in a 1.x bundle;
- staging parity before any deployment.

## Validation status

What is established by this reconstruction:
- current-main ancestry was restored;
- additive stacked source dependencies were recovered without replacing live paths;
- key source dependency closure is internally consistent;
- live combat/Edge/Faith safety files remain identical to main;
- known failing synchronization evidence remains visible.

What is **not** established:
- no fresh exact-head GitHub Actions run exists for connector-origin reconstruction commits;
- no claim of passing TypeScript, full test suite, balance matrix, native build or generated Edge parity is made;
- no production or staging deployment is performed by this branch.

## Next gates

1. Normal exact-head CI for the rebuilt branch.
2. Resolve synchronization damage-floor and victory-loss regressions with evidence, not by weakening the fences.
3. Run Progression/Gathering/Equipment/Combat focused suites on the rebuilt tree.
4. Regenerate canonical gameplay/co-op Edge artifacts only after source acceptance.
5. Reconcile refreshed Tutorial #2155, Scouting #2165 and Story/Journal #2166 against this rebuilt core candidate.
6. Continue coordinated 2.0 staging, migration, economy, device and release-boundary validation.
