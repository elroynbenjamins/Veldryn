# Dungeon equipment for 2.1: what it costs the tuned boss encounters

Date: 2026-12-14. Branch: `claude/intelligent-bardeen-fw88mz`. Not in `main`.

## What changed

Dungeon equipment became obtainable for 2.1:

- Clearing each of a region's two expeditions for the first time earns that
  region's equipment chest (six chests in all, Asterfall/Sunscar/Frostmarch x2),
  and one more chest a UTC week is buyable from the Dungeon Marks shop at
  900/1,700/2,500 marks.
- Opening a chest awards one random piece of that region's dungeon sets, with its
  own rarity, quality and stat roll, exactly as a crafted copy rolls. Set pieces
  roll for any class; the Tier 5 class armaments only roll for their own class.
- Six staged sets (Asterfall T2, Sunscar T4; 24 pieces) were promoted into the
  catalogue so all three regions award real gear. Their art already existed.
- `EQ2_DUNGEON_SET_STAT_MULTIPLIER = 1.12` and `EQ2_RARE_SET_STAT_MULTIPLIER`
  lifted 1.06 -> 1.10.

## The problem the numbers show

Four mobile core balance checks fail at these multipliers. Two of them
(`sand-tyrant-gear-balance`, `fallen-knight-gear-food`) were already failing
before this work, but at a different assertion.

These encounters are tuned against reference outfits that **contain dungeon
gear**: at Tier 5 every class's fixture takes the dungeon weapon, and the damage
classes also take Cantorshard cape and gloves (`eq2Outfit` fills leftover slots
from the set-less pool, where the class armaments live). Making dungeon gear
stronger therefore makes those bosses easier, directly.

Frost Wyrm, best-of-three tonics, 48 seeds, wins out of 12:

| Setting | Q50 T5 (band 9-11) | Q25 T5 (band 6-8) | Q50 average (band 9.5-10.75) |
| --- | --- | --- | --- |
| Before (dungeon 1.00, rare 1.06) | 10.00-11.00 | 6.25-7.75 | 10.52 |
| Dungeon 1.10, rare 1.10 | 10.50-12.00 | 6.50-9.00 | 11.22 |
| Dungeon 1.12, rare 1.10 (shipped here) | 10.00-12.00 | 6.75-9.50 | 11.31 |

Every class sat inside both bands before; none of the settings in the requested
10-20% range keeps them there. The rare-set lift is the larger factor at Tier 2
and Tier 4: at rare 1.06 those two suites fail only on their pre-existing
DAWNKEEPER Q25 assertion, and at rare 1.08 or above they also break Q50.

## Options, measured

1. **Retune the encounters.** The bands are the record of the old tuning; the
   reference outfit is now stronger by design. This is the honest fix and the
   largest change: the Frost Wyrm, Sand Tyrant and Fallen Knight all move.
2. **Exempt the Tier 5 class armaments from the premium** (premium applies only
   to pieces with a set id). Tried and measured: it keeps the armaments at
   baseline but still leaves Tier 5 Q50 out of band for the damage classes
   through the Cantorshard pieces, and it makes the one slot a player cannot
   craft the weakest part of the set.
3. **Rebuild the boss fixtures from craftable gear only.** Tried and measured:
   win rates scatter from 3.75 to 12 of 12 across classes, because the craftable
   Tier 5 weapons are not balanced against each other. That is a separate,
   pre-existing content gap and should not be fixed from here.

Nothing is tuned in this branch. The multipliers are as specified and the four
failures stand, so the decision is visible rather than absorbed.
