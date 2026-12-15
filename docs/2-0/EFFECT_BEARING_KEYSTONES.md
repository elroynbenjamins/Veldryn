# Effect-bearing keystones

## Problem

Every node in the stat tree — minor, major and keystone alike — can grant exactly
one kind of thing:

```ts
export type StatTreeEffectV2={stat:string;amount:number};
```

So a keystone is a bigger number with a tax: two stats up, one `trade` stat down.
Across the 27 paths this leaves the classes thinly separated. Five stats appear in
more than 55% of paths, any two paths share 2.26 of 6 stats on average, and the
Mage's **Arcane Force** and **Hexes** draw from an identical six-stat pool.

## Blocking prerequisite: the stat tree is not connected to the game

This was found while implementing, and it governs everything below.

The stat tree currently affects nothing. Traced on both sides:

- **Client.** No file in `src/core/` imports `stat-tree-concept-v2`.
  `statTreeStatSumV2` has exactly one caller, `StatTreeBoardV2.tsx`, and it uses
  it to render the node tooltip. The allocations themselves live in `statPicks`,
  a module-level `Map` in `StatTreeScreen.tsx`, not in `GameState`.
- **Server.** `compileConstellationV2` is called only by
  `stat-tree-constellation-view.ts`, which is imported only by
  `choice-loadout-view-review.ts`. The chain terminates in review modules.

So the "0% → +4.5%" on a keystone is a projection of what the node *would* grant.
No character stat, and no combat calculation, reads the tree.

Adding effects to keystones before this is fixed would produce code that
provably does nothing. The prerequisite is to connect the tree: persist
allocations in `GameState`, feed `statTreeStatSumV2` into the character stat
projection, and enforce the server caps that `constellationCapV2` already
defines. That is a large piece of work, and it is a balance decision rather than
a technical one — switching it on grants every character the stats from a tree
they have been allocating in a preview.

## Approach

Do not invent a second effect system. Gems 2.0 already ships 14 effect families
with a working combat implementation, and the combat runtime reads them through a
single function:

```ts
projectWornEffectGemCopiesV2(state) -> WornEffectGemCopyV2[]   // {gemId, rollPercent}
```

`projectNativeSoloOffenseV2`, and the defense and support projections beside it,
consume that list and derive rank from the number of copies and magnitude from the
rolled value. An allocated keystone therefore only has to contribute one synthetic
copy, and every downstream effect — stacking, decay, resonance, display — works
without a line of new combat code.

- Keystones keep their stat lines. The effect is added, not substituted, so no
  existing allocation changes value.
- One keystone contributes exactly one copy at a fixed grade, so a keystone can
  never out-scale a fully socketed set.
- The grade is a single constant, which is the balance dial.

## Mapping

Each path's effect follows its theme, with every one of the 14 families used.

| Path | Effect | Path | Effect |
|---|---|---|---|
| Fortification | Bulwark | Precision | Opportunist |
| Retaliation | Retaliation | Tempo | Cadence |
| Shieldbreaker | Execution | Shadowstep | Opportunist |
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
Predator — so the Mage's two offensive paths finally diverge in play.

## Open balance questions

These are deliberately left for the owner rather than assumed:

1. **Grade.** Shipped at grade 3 of 5, the midpoint. Grade is one constant.
2. **Stacking with a worn gem of the same family.** Currently a keystone adds a
   copy, so it raises that family's rank by one. That is the intended reward for
   committing a path, but it is the sharpest interaction here.
3. **Reused families.** Opportunist, Momentum, Ruin, Bulwark, Aegis, Last Stand,
   Guardian's Gift, Execution, Predator and Cadence each cover two paths, since
   14 families must cover 27 paths.
