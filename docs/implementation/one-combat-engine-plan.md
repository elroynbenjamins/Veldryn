# One combat engine: staged plan

Written 2026-12-20 against `main` at `92905c33c`. Audit of the live state behind it is in
the "Where things actually stand" section; every claim below was checked against the
repository and the production database, not inferred from naming.

**Goal.** One combat engine that executes stats, the Stat Tree, Equipment, Gems 2.0, talents
and skills, used by every game mode, with per-mode *balance* rather than per-mode *engines*.

**Not the goal.** A new engine. The engine already exists and is already shared by most
modes; this plan removes duplicate implementations and points the shared one at the live
data. Nothing here invents combat maths.

---

## Where things actually stand

### The shared engine is already shared

`backend/src/server/combat/engine.ts` (1091 lines) has 14 importers:

- `expedition-combat-service.ts`, `expeditions/full-run.ts`
- `guild-pve-broken-forge-v7.ts`
- `world-boss-account-raid-v22.ts`
- `party/weekly-party-boss-v2.ts`, `…-distinct-finales-v8.ts`, `…-family-stages-v9.ts`,
  `…-finale-hazards-v6.ts`, `…-stage-prototype-v3.ts`
- `regional-combat-runtime-v1.ts`
- `v2/dungeon-rewards-v2.ts`, `v2/equipment-original-forge-authored-boss.ts`,
  `v2/unified-encounter.ts`
- `pve-balance-batch.ts`

It already imports the 2.0 runtimes, each behind its own authority gate: `resource-runtime`,
`capstone-runtime`, `reactive-passive-runtime` (class passives), `equipment-trait-engine-runtime`,
the effect-gem authorities, enemy v2 status rules, party sync, and
`choice-progression-engine-authority` (the Stat Tree hook).

It is a 100 ms tick engine bounded by `input.maxDurationMs ?? 180_000` — about 1,800 ticks
for a three-minute encounter (`engine.ts:104`).

### Both executors already share one build compiler

`compileServerSkillBuildV2` in `v2/skill-build-compiler.ts` is used by
`online/gameplay-tree-authority-v2.ts` (the live hunt path) **and** by `v2/skill-effects.ts`
(the shared-engine path). One compiler, two executors. The divergence is entirely in
execution, which is why this plan is tractable.

### There are four engines, and two of them are a fork

| Engine | Lines | Used by |
|---|---|---|
| `backend/src/server/combat/engine.ts` | 1091 | the 14 importers above |
| `backend/src/server/combat/engine-v2-review.ts` | 1260 | nothing shipped — only `v2/skill-effects.ts` and private wrappers |
| `apps/mobile/src/core/game.ts` + `core/compact-skill-runtime-v2.ts` | ~3000 | ordinary hunt (live in production) |
| `apps/mobile/src/core/story-boss.ts` | 795 | story bosses |

`engine-v2-review.ts` shares **873 identical lines** (whitespace-insensitive) with
`engine.ts` — roughly a 78% fork. The fork is where the newer work landed:
`stat-tree-talent-mitigation-review`, `stat-tree-gem-synergy-draft`,
`assertNativeTalentGemScopeV2`, `solo-potion-review`, `world-boss-protection-review`,
`visual-state-frames-review`. **The talent-and-gem integration this plan wants in every mode
has already been written once, into a branch of the engine that no game mode calls.**

### Two tree graphs, one stat vocabulary

- Live player tree: `v2/stat-tree-constellation.generated.ts`,
  `CONSTELLATION_POLICY_VERSION_V2 = 'stat-constellation-v2-20261209'`, 972 nodes across 9
  classes (702 Minor, 243 Major, 27 Keystone), 59 points at level 60. This is what the 34
  saved production builds contain.
- What the engine's choice authority compiles: `v2/choice-progression-policy.json`,
  `version = 'choice-progression-review-v7-build-paths'`, 216 nodes.

They are **not** incompatible in their output. `v2/stat-tree-constellation-authority.ts`
already compiles the live constellation via `compileConstellationV2` and reuses
`policy.caps` as its cap table, so both compilers emit the same stat keys under the same
ceilings. The gap is that `authorizeChoiceEngineV2` calls `compileChoiceNodesV2` (old
lattice) and rejects anything whose `policyVersion !== CHOICE_POLICY_VERSION`
(`choice-progression-engine-authority.ts:125`).

Keystones already resolve to Gems 2.0 effect families
(`StatTreeKeystoneEffectV2`, `KEYSTONE_EFFECT_GRADE_V2 = 3`), so a keystone rides the
existing gem implementation rather than needing new maths. That bridge is the main reason
the unified direction is cheap.

### The hunt's time model is a real constraint, not an excuse

An ordinary hunt accrues over hours of elapsed real time, with a 3–12 s per-enemy search
floor by region (`core/ordinary-hunt.ts`). An eight-hour AFK window is 1,000+ kills; running
the tick engine across it is roughly two million ticks per settlement, on a phone or inside
an Edge CPU budget. `compact-skill-runtime-v2.ts` exists for that reason and must keep
existing in some form. What must stop is it being a **second authored copy of the rules**.

### Production state as of 2026-12-20

- Saving is on for everyone: `ops_remote_config.feature.combat_choice_save.pilot` is
  `{"mode":"all","accounts":[]}`. 34 of 730 characters have a saved build.
- Stats and skills execute in ordinary hunts: 13 `online_game_states` carry
  `activity.soloHuntTreeV2`, 12 with `compactSkills` (1–3 direct, 0–1 support, 1–10 tree
  stat keys), on hunts started today.
- `passiveRanks` in those live snapshots is **0 or 1**, because
  `projectCompactRuntimeSupportV2` omits every passive the hunt lane cannot execute.
  Players allocate talents that quietly do nothing. This is the duplicate-implementation
  problem surfacing as a content problem.
- Co-op is wired but off: 25 live `coop_saved_loadouts`, **zero** with `stats.combatV2`.
- `regional_combat_receipts_v1` is empty — the regional lane has never run.
- The 81 stat-tree Major/Bridge talents are not in either Edge bundle
  (`grep "Tempered Carapace"` → 0). PR #2676 builds their gated ordinary-hunt runtime and
  is still open; merged, it stays inert until `SOLO_TALENT_AUTHORITY` is set.

---

## Scope decision

World Boss and Party Events stay with their own roadmap releases and are **not** targets
here. They import `engine.ts` already, so they inherit each step automatically whenever
their release lands. The near-term targets are **dungeons and co-op**, because co-op's
gates (`COOP_STAT_TREE_AUTHORITY`, `COOP_SKILL_TREE_AUTHORITY`) are already wired and merely
switched off.

---

## Step 1 — one tree for the engine

**Why first.** Cheapest change, and a precondition for every later step: until the engine
compiles the live constellation, no gate flip can make a dungeon respect a saved build.

**Change.** In `backend/src/server/combat/v2/choice-progression-engine-authority.ts`:

1. Accept `CONSTELLATION_POLICY_VERSION_V2` at the `policy_version` check (line ~125).
   Decide deliberately whether the old `CHOICE_POLICY_VERSION` stays accepted during a
   transition or is rejected outright; prefer rejecting it, because a dual-accept path means
   two live tree graphs and the fork problem all over again.
2. Replace `compileChoiceNodesV2(p.classId, p.level, p.selectedNodeIds)` with
   `compileConstellationV2` from `v2/stat-tree-constellation-authority.ts`. Both return
   `Record<string, number>` keyed by the same stat names, already capped, so `applyStats`
   and the per-channel profile derivation below it (`physicalDamageBps`, `fireResistanceBps`,
   `damageReductionBps`, `retaliationBps`, …) need no change.
3. Carry keystone effect families through: call `compileConstellationEffectFamiliesV2` for
   the same selection and hand the families to the existing gem-family grant path at
   `KEYSTONE_EFFECT_GRADE_V2`. A build the stat compiler rejects must grant no families —
   `compileConstellationEffectFamiliesV2` already enforces that by compiling the stat path
   first.
4. Keep `policy.caps` as the shared cap table. `GAMEPLAY_TREE_CAPS_V2` in
   `online/gameplay-tree-authority-v2.ts` is a second copy of the same ceilings; reconcile
   the two against `policy.caps` and leave exactly one source. A stat present in one and
   missing from the other fails as `invalid_stat`.
5. Only then retire `choice-progression-policy.json`'s **node graph** (`policy.nodes`,
   `policy.classTrees`) and `classChoiceTreeV2` / `compileChoiceNodesV2`.

**Also touches.** `v2/choice-allocation-api.ts`, `v2/choice-allocation-service.ts`,
`v2/choice-loadout-api-review.ts`, `v2/choice-loadout-review.ts`, `v2/choice-tree-view.ts`,
`v2/unified-equipment-encounter.ts`, and `engine-v2-review.ts`. Check each for a direct
`compileChoiceNodesV2` or `classChoiceTreeV2` dependency.

**Verify.**

```
pnpm --dir backend exec tsc -p tsconfig.json --noEmit
pnpm --dir backend exec tsc -p tsconfig.online.json --noEmit
pnpm --dir backend run build
node backend/dist/server/combat/v2/__tests__/choice-progression-engine.js
node backend/dist/server/combat/v2/__tests__/choice-progression-paths-review.js
node backend/dist/server/combat/v2/__tests__/choice-progression-tier-matrix.js
node backend/dist/server/combat/v2/__tests__/stat-tree-constellation-caps.js
node backend/dist/server/combat/v2/__tests__/choice-allocation-service.js
node backend/dist/server/combat/v2/__tests__/choice-loadout-review.js
```

CI runs these as `choice-progression-ui-integration-review`. Those suites encode the current
lattice's behaviour, so expect real failures; each needs to be re-pointed at the
constellation, not deleted. `stat-tree-constellation-caps.ts` is the one that already
asserts the shared cap table and should stay green throughout.

**Done when.** A saved production build (`private.combat_v2_choice_loadouts_review_v1`,
`state.trees[slot]`) compiles through `authorizeChoiceEngineV2` without a
`combat_v2_choice_policy_version` failure, and its keystones arrive as gem families.

---

## Step 2 — collapse the engine fork

**Why.** Every day the fork lives, the talent and gem-synergy rules drift further from the
engine the game actually runs.

**Change.** Merge `engine-v2-review.ts` back into `engine.ts` behind its existing authority
gates. The review-only runtimes — `stat-tree-talent-mitigation-review`,
`stat-tree-gem-synergy-draft`, `solo-potion-review`, `world-boss-protection-review`,
`visual-state-frames-review`, `deterministic-rng-v2-review` — become gated imports in the
one engine. `v2/skill-effects.ts` and `v2/unified-encounter.ts` then both target `engine.ts`.

**Method.** Diff the two files whitespace-insensitively first (873 of ~1100 lines already
match) and treat every remaining difference as either (a) a gated 2.0 addition, which moves
across behind its gate, or (b) a divergence, which needs a decision recorded in the PR
rather than a silent pick. Do not reconcile `deterministic-rng-v2-review` by preference:
it decides replay determinism, so pick whichever the shipped settlements already used and
say so.

**Verify.** The full `pnpm --dir backend run test:online`, plus
`test:talents-2.0.5`, `test:talents-2.0.5:compact`, `test:party-weekly-v2`,
`node tools/audit-v2-edge-candidate.mjs` and
`node tools/audit-v2-edge-candidate.mjs --compact-skills-candidate`. The audits matter:
they build the gameplay and co-op entrypoints with their own flags and will catch a new
Edge import that `build-online.mjs` lets through.

**Done when.** `engine-v2-review.ts` is gone and nothing regressed in the replay and
balance suites.

---

## Step 3 — feed compiled builds to dungeons and co-op

**Change.** Co-op already derives a tree through `online/coop-loadout.ts`
(`deriveOnlineCoopSavedLoadout` → `readEncounterTreeV2` → `deriveOnlineCoopLoadout`), so the
work is making the derived effects reach the engine's choice authority rather than only the
loadout record, then turning on `COOP_STAT_TREE_AUTHORITY` and `COOP_SKILL_TREE_AUTHORITY`.
Dungeon rewards already sit on `v2/dungeon-rewards-v2.ts` over the same engine.

**Blocker to plan for — a CI isolation fence.** `choice-progression-ui-integration-review.yml`
fails the build if `apps/mobile/src`, `backend/online` or `backend/supabase` reference
`choice-progression-engine-authority`, `prepareChoiceEncounterV2`, `choice-allocation-*` or
`choice-loadout-*`, with only `backend/supabase/functions/choice-loadouts/index.ts` and the
storage migration exempted. So co-op cannot simply import the choice authority into
`coop-loadout.ts`. Either route the compiled effects through the permitted `choice-loadouts`
entrypoint, or widen the fence deliberately and record why in the PR. The same workflow also
pins `functions/choice-loadouts/index.source.ts` to exactly one import and diffs the
regenerated bundle, so `node tools/build-choice-edge.mjs` must be re-run and committed.

**Watch.** `onlineCoopLoadoutHash` keys on `record.stats.combatV2`; publication hashes must
survive the jsonb key reorder, so changing what goes into the record changes stored hashes.
Check `coop_saved_loadouts.snapshot_hash` revalidation before enabling anything.

**Verify.** `pnpm --dir backend run test:online` (co-op entry, loadout, saved-build and
published-balance suites), the disposable-postgres job, and a staging co-op run with a
saved tree before any production flag moves.

**Done when.** A co-op loadout row carries `stats.combatV2` and a dungeon run reflects an
allocated tree.

---

## Step 4 — demote the compact runtime to a projection

**Why.** This is what actually ends the duplicate rules, and what fixes `passiveRanks`
being 0–1 in live hunts.

**Change.** Stop authoring hunt behaviour twice. Derive a per-build strike profile from one
shared-engine run — expected damage per channel, crit and haste contribution, proc rates,
support throughput — and apply it analytically across elapsed time. The hunt keeps its
accrual model and its region search floors; `compact-skill-runtime-v2.ts` becomes a
projection of engine-authored rules instead of a parallel implementation of them.

**Keep.** `projectCompactRuntimeSupportV2`'s honesty property: a legally saved build must
never block starting combat merely because a mechanic is unimplemented, and every omission
is reported rather than silently dropped. Preserve that contract; the point is to shrink the
omission list, not to remove the mechanism.

**Expect.** This is the largest step and the one with real balance consequences — hunt
throughput will move once passives stop being discarded. Budget a balance pass, and treat
the existing hunt settlement suites plus `compact-hunt-talent-review-v2` and
`compact-hunt-settlement-talent-review-v2` as the parity harness.

---

## Per-mode balance needs no new machinery

`engine.ts` already takes `tickMs`, `maxDurationMs`, `mitigationConstant` (1200) and
`accuracyScale` (1400) per encounter, plus party sync levels and the role references in
`assessOnlineCoopLoadout` (`ROOTBOUND_ROLE_REFERENCES`), plus the authority gates themselves.
That is per-mode balance inside one engine, today. Resist adding a second dial where one of
these already exists.

---

## Ordering and release

Steps 1 and 2 are code-only and ship dark — no flag moves. Step 3 is the first that changes
what a player experiences, and it needs the regenerated Edge bundles **deployed before** any
authority flag is set, in the order PR #2676 documents for talents: merge → deploy the
bundle → then flip the gate. Step 4 should not start until 1–3 are merged, because it
depends on the shared engine being the single source of the rules it projects.

The production authority flags are Supabase secrets, set by
`.github/workflows/production-stats-skills-freeze.yml` and `…-unfreeze.yml`. Their header
comments are already out of date — the unfreeze says it leaves `COMPACT_SKILL_TREE_AUTHORITY`
off, but live hunts execute compact skills today. Read the live state from
`online_game_states` and `coop_saved_loadouts`, not from those comments.

## What not to do

- Do not write a new engine. Four implementations is the problem; a fifth is not the fix.
- Do not keep both tree graphs live "during a transition". That is how the engine fork
  started.
- Do not relax `projectCompactRuntimeSupportV2`'s capability assertions to make a mechanic
  appear to work in hunts. The projection reports what it set aside on purpose.
- Do not rebuild Edge bundles through a `node_modules` junction; `verify-gameplay-edge.mjs`
  passes on poisoned bundles and only CI catches it.
