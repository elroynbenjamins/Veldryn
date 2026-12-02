# Enemy loot economy — 2.0 release gate

Status: design/validation requirements, not an implemented 2.0 reward system. The 1.2.0 Sunscar change is a compatibility rebalance of existing item IDs only.

## Goals
- All released regions (Asterfall, Sunscar, Frostmarch, and any newly enabled region) need enemy-by-enemy source audits, not only Sunscar.
- Every hunt should have a useful material identity: one or two dominant thematic materials, optionally a secondary source and rare signature reward. Shared currency, enhancement and collectible pools may remain separate.
- Keep alternate sources for mandatory progression materials; rare tradeable combat materials may have narrow thematic sources if their recipes, unlock levels and fallback sources support it.
- Gathering professions remain the efficient source of ordinary gathered materials, with combat providing limited alternatives. No combat requirement to train gathering/crafting; rare combat inputs can eventually be traded through the 2.4 market, but 2.0 must be self-sufficient before the market exists.
- Map combat materials to the T1–T5 equipment 2.0 recipes, including role and tier demand. Reuse existing item IDs when their meaning matches; introduce items only for a documented recipe or reward purpose. Do not silently convert legacy inventory.

## Sunscar starting audit
backend/src/server/content/sunscar-region-v20.ts currently contains 16 proposed enemies with distinct string-valued drop hooks. These are not a finalized weighted reward catalog. Resolve each hook to a canonical item definition or explicitly exclude it from runtime. Verify the level/region/zone ladder and any authored source metadata against the actual 2.0 unlock design. Do not expose unimplemented item hooks as obtainable loot.

| Enemy family | Intended material identity |
| --- | --- |
| Jackals and striders | leather, fangs and hide |
| Scorpions and locusts | venom, chitin and carapace |
| Thieves and humanoids | cloth, salvage and coins |
| Mirage creatures | mirage essence and relevant secondary materials |
| Observatory constructs and casters | lenses, crystalline components and astral script |
| Crown guards and heralds | royal components and seal fragments |

These are thematic groupings of existing draft hooks, not approval of new item IDs or final drop rates.

## Numerical acceptance criteria
1. Create a versioned canonical reward table with item ID, source enemy, chance, min/max, role in economy, unlock and tier. Validate references, probabilities, duplicates, and recipe reachability.
2. Model expected units and vendor value per kill AND per hour using representative class, gear, sustain/food, kill-time and offline settlement assumptions. Avoid declaring one enemy best for all resources. Compare specialists to alternate sources (initial target 1.5–3x yield per hour where practicable, not a blanket multiplier).
3. Simulate T1–T5 crafting bills and first-gear completion time; check entry-level and mid-region unlocks, progression bottlenecks, rare-tail outcomes and viable alternate sources. Do not rely on 2.4 market availability.
4. Compare gathering throughput, combat salvage, crafting and gold sinks, and existing inventory supply. Keep rare components meaningful and avoid raw-resource farming displacing specialist gathering.
5. Ensure server-authoritative live and offline rewards use the same catalog as Bestiary/item source previews. Account for existing drop modifiers once only; keep boss, pet, blueprint and event reward rolls separately scoped.
6. Verify deterministic seeded simulation, parity, migration/replay behavior, no duplicate payouts, all source/recipe references, and a per-region economy report before release.

## 1.2.0 distinction
The legacy patch preserves each enemy's authored expected base item units per kill while redistributing existing resources, maintains at least two hunt sources per material, and leaves global modifiers intact. Equal-kill supply comparisons are not production forecasts or proof of balanced per-hour yields. Complete class/gear-specific farming and live economy review as part of 2.0.
