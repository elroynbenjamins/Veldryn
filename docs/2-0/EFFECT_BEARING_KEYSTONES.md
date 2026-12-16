# Effect-bearing keystones

## Problem

Every node in the stat tree — minor, major and keystone alike — could grant
exactly one kind of thing:

```ts
export type StatTreeEffectV2={stat:string;amount:number};
```

So a keystone was a bigger number with a tax: two stats up, one `trade` stat
down. Across the 27 paths that left the classes thinly separated. Five stats
appear in more than 55% of paths, any two paths share 2.26 of 6 stats on
average, and the Hexweaver's **Arcane Force** and **Hexes** draw from an
identical six-stat pool.

## Approach

Gems 2.0 already ships 14 effect families with a working combat implementation,
and the runtime reads them through a single function:

```ts
projectWornEffectGemCopiesV2(state) -> WornEffectGemCopyV2[]   // {instanceId, gemId, rollPercent}
```

`projectNativeSoloOffenseV2` and the projections beside it consume that list,
deriving rank from the number of copies and magnitude from the rolled value. So
an allocated keystone contributes one synthetic copy and inherits the entire
effect implementation — no new combat code, and no second effect system.

A keystone is not worn gear, so its copy joins *after* the worn-set socket
validation and carries no gear instance. The runtime resolves a copy's family
and grade from the id alone, which is why a keystone grants a working effect
without any gem item needing to exist.

- Keystones keep their stat lines. The effect is added, not substituted, so no
  existing allocation changes value.
- One keystone is one copy at a fixed grade, so a keystone can never out-scale a
  fully socketed set, which can hold more copies at higher grades.
- `KEYSTONE_EFFECT_GRADE_V2` is the single balance dial.

## Where it is wired

The pipeline the effects travel already existed and is live:

| Link | Where |
|---|---|
| Compile selection to capped stats | `compileConstellationV2` |
| Compile selection to effect families | `compileConstellationEffectFamiliesV2` (new) |
| Emitted from one locked read | `selectedChoiceLoadoutV2` |
| Transport and storage | `functions/choice-loadouts`, `private.combat_v2_choice_loadouts_review_v1` |
| Frozen onto the activity | `freezeSoloHuntTreeV2` |
| Read by combat | `soloHuntKeystoneEffectsV2` → `projectWornEffectGemCopiesV2` |

Families are emitted from the same locked read as the stats, so an encounter can
never bind stats from one revision and effects from another. An unknown,
oversized or malformed family list yields *none* rather than a partial grant.

The server's `stat-tree-constellation.generated.ts` is a mirror of the client
tree. It declared itself generated but no generator shipped, so the two copies
were kept in step by hand. `tools/generate-stat-tree-mirror.mjs` is now that
generator, and CI runs it with `--check` to catch drift.

## Mapping

Each path's effect follows its theme. All 14 families are used, and the three
paths of any one class always carry three *different* effects — sharing a family
across classes is intended, sharing one inside a class is not, since then two of
that class's keystones would read as the same payoff.

| Path | Effect | Path | Effect |
|---|---|---|---|
| Fortification | Bulwark | Precision | Opportunist |
| Retaliation | Retaliation | Tempo | Cadence |
| Shieldbreaker | Execution | Shadowstep | Predator |
| Bulwark | Aegis | Radiance | Momentum |
| Vitality | Sustenance | Renewal | Mercy |
| Guardian | Guardian's Gift | Sunward | Guardian's Gift |
| Bloodguard | Last Stand | Earthguard | Bulwark |
| Dread | Predator | Restoration | Benediction |
| Reprisal | Ruin | Stormcraft | Ruin |
| Marksman | Opportunist | Arcane Force | Ruin |
| Skirmisher | Cadence | Hexes | Predator |
| Wild Arrow | Momentum | Spellguard | Aegis |
| Crushing Force | Execution | Survivor | Last Stand |
| Fury | Momentum | | |

Arcane Force and Hexes share a stat pool but not an effect — Ruin against
Predator — so the Hexweaver's two offensive paths finally diverge in play.

## Measured power delta, and why nothing was retuned

At the shipped grade 3 of 5, one keystone grants between **0.23% and 5.50%**,
depending on family:

| Family | g3 | Family | g3 |
|---|---|---|---|
| Momentum | 0.23% | Last Stand | 2.30% |
| Sustenance | 0.25% | Retaliation | 2.30% |
| Ruin | 0.35% | Mercy | 5.50% |
| Cadence | 0.60% | Aegis | 1.50% |
| Bulwark | 0.75% | Execution | 1.20% |
| Predator | 0.90% | Opportunist | 1.10% |
| Benediction | 1.00% | | |

A class can reach at most three keystones, so three effects. Every value sits
inside the range the effect system already produces from gear, which bosses are
already tuned against — and a keystone copy is strictly weaker than a socketed
one.

More decisively, **tree effects never reach a boss or a dungeon at all**:

- The freeze path carries a tree only for an ordinary hunt. Both
  `applyPendingSoloHuntTreeV2` and `observeSoloHuntTreeV2` require
  `MONSTERS.some(m=>m.id===a.targetId&&!m.boss)`.
- The co-op bundle contains no reference to `soloHuntTreeV2` whatsoever, so
  dungeon encounters never see a tree snapshot.

A regression test asserts the same property from the reader's side. Retuning
bosses or dungeons for this change would therefore have made the game harder
without offsetting anything, so none was done.

## Open balance questions

Left for the owner rather than assumed:

1. **Grade.** Shipped at 3 of 5, the midpoint, as one constant.
2. **Stacking with a worn gem of the same family.** A keystone raises that
   family's rank by one. That is the intended reward for committing a path, and
   it is the sharpest interaction here.
3. **Whether keystone effects should reach bosses and dungeons.** Today they
   cannot, because the tree itself cannot. That is the existing design, not a
   decision taken here.
4. **The tree tops out at 59 of 108 nodes**, since tree points come from class
   combat skill XP and `COMBAT_LEVEL_CAP_V2` is 60. Players can never reach
   roughly half the tree, keystones included, on two of their three paths.
