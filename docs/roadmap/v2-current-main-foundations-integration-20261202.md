# Veldryn 2.0 — current-main foundations integration

2026-12-02 — hidden integration branch only.

Branch: `integration/v2-foundations-current-main-20261202`

Base main at assembly: `2dcd6c4078a791a26dae476a1bf754b4b2298120`

This branch composes the isolated current-main 2.0 foundations without merging them to production `main`.

## Pinned source reviews

| System | PR | Pinned head | Source paths |
|---|---:|---|---:|
| Tutorial / starter experience | #2155 | `d3071b457c9c02fe90963ef7373bea3a4f320d13` | 19 |
| Exploration / Scouting | #2165 | `ba393c8890ff4e6667ef764423e0da4afe9fd2a0` | 58 |
| Main Story / Quests / Journal | #2166 | `439440eb0ce0ad7503d41bcbff45a0079ea40afd` | 52 |
| Progression | #2174 | `4c90969ca4137c7b3a682c8c78e6b3802d411c45` | 44 |
| Skills / Passive Tree presentation | #2179 | `b5484bad17fb539e97a48e30bde3626b36951a70` | 11 |
| Activity Loadouts | #2176 | `09006dc836b4c4730e64af7f2a894aa70cc63fd6` | 20 |
| Equipment crafting/custody | #2185 | `4528fd139ce5a0b78bac0bdf80fdae0a83fd0d91` | 75 |
| Enemies & Bosses | #2193 | `bff347fafc8ea3d5ea31106cfbe0ae70e36fd63e` | 29 |
| Combat RNG candidate | #2194 | `1a8ceeafcea827c77f8327ef7615a8260cbdcda6` | 5 |

Source-path total: **313**.

The nine review surfaces have **zero file-path overlap with one another**.

A full blob provenance audit confirmed **313/313 source paths match the exact pinned source-head blob**, with **zero mismatches**.

GitHub reports 300 effective changed paths versus the assembly base because 13 transplanted entries are already byte-identical to current main. No source path was dropped.

## Integration commits

The branch was assembled in three deterministic batches:

1. Tutorial + Scouting + Story;
2. Progression + Skills + Activity Loadouts;
3. Equipment + Enemies/Bosses + Combat RNG.

No conflict resolution was required between the nine foundations.

## Live 1.x isolation

The following protected live files are byte-identical to main:

- `apps/mobile/app.json`
- `apps/mobile/package.json`
- `apps/mobile/src/core/release-flags.ts`
- `backend/src/server/combat/engine.ts`
- `backend/src/server/combat/deterministic-rng.ts`
- `backend/supabase/functions/gameplay/index.ts`
- `backend/supabase/functions/coop/index.ts`

This integration branch therefore does **not** replace the live 1.x combat engine, live RNG, release metadata or deployed Edge entrypoints.

## Hidden gates remain closed

Verified on the combined tree:

- `SCOUTING_2_UI_CUTOVER_RELEASED=false`
- `SCOUTING_ONLINE_VIEW_RELEASED=false`
- `SKILLS_V2_PUBLIC_ENABLED=false`
- `ACTIVITY_LOADOUT_EDITOR_LIVE=false`
- `GATHERING_SPEED_V2_LIVE=false`
- Tutorial composition returns `mayMountLive=false`
- Story atomic review has `JOURNAL_ATOMIC_REVIEW_RELEASED=false` and no released writer
- Equipment 2.0 catalogue is an internal preview with no craft command
- Combat RNG candidate exists only under `combat/v2`; live deterministic RNG is unchanged

Scouting's two current-screen hooks remain gated by the hard-false cutover constant.

## What this branch proves

It proves that the nine independently rebuilt foundations can coexist in one current-main tree without file-level merge conflict or source drift.

It does **not** prove 2.0 release readiness.

## Remaining core integration gap

The major missing coordinated runtime is **Combat 2.0 engine integration**.

The reviewed hidden engine still has legitimate authority channels for:

- Enemy 2.0;
- Equipment trait runtime;
- Party Synchronization;
- Dungeon reward runtime;
- Choice/skill progression;
- private gem/equipment QA.

Those semantics must not be deleted merely to make the engine look independent.

The next Combat integration pass should:

1. keep live `engine.ts` byte-identical;
2. place the hidden engine behind a separate review entrypoint;
3. import the isolated RNG candidate through the hidden authority path;
4. connect only accepted source contracts from the isolated Skills/Equipment/Enemies/Progression foundations;
5. keep Party/Dungeon/solo settlement optional and disabled until their own gates pass;
6. rerun short-window and 30-second Synchronization matrices without relaxing damage/healing/victory/tempo fences;
7. regenerate gameplay/co-op bundles only after the hidden source candidate is accepted.

## Combined integration gate

The integration branch adds two branch-owned files beyond the pinned source manifests:

- `tools/verify-v2-foundations-integration.mjs`
- `.github/workflows/v2-foundations-integration.yml`

The verifier hard-fails if a hidden release switch is opened, if Scouting's two approved live hooks lose their hard-false guard, if the live combat/RNG/Edge sources import V2 review code, or if unmounted Tutorial/Story/Skills/Equipment/Enemy/Loadout presentation components enter live screens.

The future workflow runs that boundary verifier, the full mobile typecheck, and the isolated Progression, Equipment, Enemies/Bosses, Combat RNG and Scouting server compilers. It is intentionally not running yet because this branch has no PR; the 1.2.0 release/native queues retain priority.

## Release boundary

Do not merge this integration branch to `main` and do not deploy it.

Before any coordinated 2.0 release decision:

- every source PR needs exact-head passing CI;
- the combined branch needs its own compile/regression suite;
- Combat integration must be completed;
- authenticated persistence/migration contracts must be approved;
- staging migration rehearsal must preserve existing player access and custody;
- nine-class onboarding/combat rehearsal must pass;
- Android/iOS device QA must pass;
- economy and reward settlement must be approved;
- production release flags must remain off until a separate release decision.

The 1.2.0 release source is independent of this branch.
