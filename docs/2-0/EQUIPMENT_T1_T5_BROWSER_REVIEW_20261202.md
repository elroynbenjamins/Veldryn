# Equipment 2.0 — T1–T5 item-first browser review

2 December 2026. **Hidden review only.** This pass improves the 2.0 information architecture; it does not expand runtime Equipment authority.

## Why this pass exists

The current-main core rebuild (#2172) correctly reconstructs the T1–T4 craft-preview catalogue, but its mobile catalogue contains no Tier 5 rows. A separate T5 budget-candidate JSON exists, while the later source reconciliation defines 125 T5 item identities and explicitly keeps them nonissuable.

This pass does **not** solve that by pretending all 125 entries are craftable. Instead it adds a source-pinned T5 review projection and a combined T1–T5 browser model.

## Source-pinned T5 projection

Generated from the later hidden T5 review sources at commit `087be0d98978c7fdf4889f9a1c4f74c13cafb233`:

- `docs/equipment-2-0/t5-catalogue-expansion-review-v4.json` — blob `38defcd1b31b348e0a27d38b83b5421f1b4e5e52`
- `docs/equipment-2-0/t5-rare-set-catalogue-review-v1.json` — blob `d918a45319405903e9f9e74d2c0809dbaebf8a8f`

The flattened review catalogue contains exactly **125 unique T5 identities**:

| Review source | Items |
| --- | ---: |
| Ordinary craft candidates | 76 |
| Rare-blueprint craft candidates | 20 |
| Dungeon-drop candidates | 29 |
| **Total** | **125** |

The 125 include standard/rare sets, class weapons/offhands, two-piece combos, Bellwake/Shiverlake review gear and regional dungeon role/class candidates. They remain source concepts, not player inventory definitions.

## Combined browser behavior

The new review model combines:
- existing hidden T1–T4 craft-preview rows; and
- the 125 T5 review rows.

Filters support:
- tier;
- class, including role compatibility for unrestricted armor;
- role;
- equipment slot/type;
- set piece vs standalone;
- craft-review vs dungeon-drop-review source;
- search across item, set, class, slot and source.

The compact review component exposes no action button. T5 cards are marked **T5 REVIEW** and state that they cannot craft, drop, equip or trade.

## Authority boundary

Every combined row returns:

- `mayCraft=false`
- `mayDrop=false`
- `mayEquip=false`
- `mayTrade=false`
- `releaseApproved=false`

The source projection additionally fixes `canMint/canCraft/canDrop/canEquip/canTrade=false`.

This does not decide that all T5 content ships in 2.0, approve T5 numerical budgets, register recipes/materials, authorize dungeon drops, or activate the Player Market. Those remain coordinated Equipment/Combat/Economy decisions.

## Validation

The focused regression verifies:
- exactly 125 unique T5 identities;
- 76/20/29 source split;
- T1–T5 tier visibility;
- class and role compatibility;
- slot/set/source/search filtering;
- all rows non-authorizing;
- six inherited Frostmarch Citadel members remain searchable as one hidden set.

Dedicated CI compiles the current mobile core and fails if the T5 review source or review component becomes imported by live App/screens/game-command/gameplay authority.

This child review targets the #2172 current-main core rebuild, not live `main`.
