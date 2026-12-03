# Selective core/UI integration — 3 December 2026

Private candidate only. No deployment, production migration or release flag changes.

- Core base: 1a830aaf0013ff9b5e45f094e31104bf5b75f7b8 (#2245, including R05 single-recipe diversity).
- UI source: bab7544d0326d063821ba5ec225412130c7e8e5e (#2233).
- UI PR base: 7499afe429934bb1195ca0eea88652218ef9369c.
- Compared complete untruncated Git trees by path, object identity and mode. Backend: 223 differing blob paths, 205 only in core, zero only in UI, 18 existing on both with different blobs. Seven shared non-test src/online files differ. Core tree is retained in full, including its generated artifacts (parity still required).
- UI PR changed 115 paths: 98 safe to copy by identity because core equals the UI base; 10 already identical; 7 require manual reconciliation. Byte identity does not establish semantic compatibility. No whole-branch merge or overwrite of independently changed paths.

## Explicitly held paths

- `.github/workflows/equipment-v2-browser-preview.yml`
- `apps/mobile/src/components/ActivityLoadoutPreview.tsx`
- `apps/mobile/src/components/EquipmentCraftingV2CataloguePreview.tsx`
- `apps/mobile/src/components/PassiveTreeV2Modal.tsx`
- `apps/mobile/src/core/game.ts`
- `apps/mobile/src/screens/SkillsV2PreviewScreen.tsx`
- `apps/mobile/tests/gathering-cumulative-tools-review.ts`

Keep core versions until reviewed. Preserve single-recipe browser semantics, cumulative tools, passive tree, hidden navigation, and legacy gameplay. Full CI is mandatory, including UI contracts, authoritative backend compile, deterministic combat, equipment custody, party synchronization, source isolation, both Edge bundles and native smoke. Tests may fail until held paths are reconciled; do not weaken them. The 1.2.0 release and deferred Party Events are not changed or activated.
