# Standard animated effects — particle art pass 1 consolidation

The broader eight-set animation implementation in #2064 is the selected runtime baseline. This follow-up retains its unified ambient sprites, phase-locked atlas, seven-track animation budget, current motion geometry, and premium isolation. It brings forward the earlier Frostbound reduced-motion indexed sizing improvement and regression coverage without duplicating an asset registry.

The original nine-sprite art and alternative seven perimeter paths from #2065 remain in Git history as review candidates; they are not shipped or asserted visually approved. Do not mix the two particle registries without native visual comparison.

Physical-device review remains required at 104/260/340/480dp, including mixed cosmetics, light/dark scenes and reduced motion. No ownership, pricing, bonuses, release flags or production changes.

## Earlier design exploration (historical, not shipped as written)

# Standard animated effects — particle art pass 1
Scope: original four normal sets only. New original 13x13 pixel-grid transparent artwork exported at 39x39. Frostbound uses crystal, shard and dust silhouettes; Gloamward uses wisps/sparks; Amberglass uses flares/cinders; Briarbound uses leaves/motes.
- Frostbound seven existing tracks now have three apparent depth levels with restrained contrast, independent perimeter trajectories and slower partial rotations. This is simulated depth in one render layer, not a new foreground/background compositor.
- Other three sets use custom base particle art and continuous path tangents; existing signature animation and border artwork retained.
- Static/reduced-motion procedural scenes and thumbnails use the authored artwork; Wave 2, premium, store, ownership, buffs and production data unchanged.
- Preserve the existing shared native clock, seven animated track ceiling and viewport/accessibility policy.
- Review on actual mobile profiles at 104/260/340/480dp, including mixed cosmetics, light/dark scenes and reduced motion. Do not treat authored PNGs or numerical tests as final visual approval.
- Next: visual tuning, then separately scope optional no-buff matching backgrounds with ownership and independent equip support.
