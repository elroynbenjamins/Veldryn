#!/usr/bin/env python3
"""Contract tests for accepted Equipment 2.0 runtime icons and static Metro wiring."""
from pathlib import Path
import re
import unittest

ROOT=Path(__file__).resolve().parents[1]
ASSETS=ROOT/"apps/mobile/assets/equipment-v2/icons"
REGISTRY=ROOT/"apps/mobile/src/theme/equipment-v2-runtime-art.generated.ts"
CATALOG=ROOT/"apps/mobile/src/content/equipment-v2-launch-preview.generated.ts"
STAGED=ROOT/"apps/mobile/src/content/equipment-v2-staged-art-identities.generated.ts"
ITEM_ARTWORK=ROOT/"apps/mobile/src/components/ItemArtwork.tsx"
EQUIPMENT_ARTWORK=ROOT/"apps/mobile/src/components/EquipmentArtwork.tsx"
CATALOGUE_PREVIEW=ROOT/"apps/mobile/src/components/EquipmentCraftingV2CataloguePreview.tsx"
MINIMUM_ACCEPTED_COUNT=202  # Regression floor; later accepted artwork may expand the registry.

class EquipmentV2RuntimeRegistryTests(unittest.TestCase):
    def setUp(self):
        self.registry=REGISTRY.read_text(encoding="utf-8")
        self.catalog=CATALOG.read_text(encoding="utf-8").split("export const LAUNCH_MATERIALS_V2",1)[0]
        self.registered=dict(re.findall(
            r"^\s+(EQ2_[A-Z0-9_]+): require\('\.\./\.\./assets/equipment-v2/icons/(EQ2_[A-Z0-9_]+)\.webp'\),$",
            self.registry,re.M,
        ))

    def test_every_runtime_icon_has_one_matching_canonical_id(self):
        assets={path.stem for path in ASSETS.glob("*.webp")}
        catalog_ids=set(re.findall(r'^\["(EQ2_[A-Z0-9_]+)"',self.catalog,re.M))
        self.assertGreaterEqual(len(self.registered),MINIMUM_ACCEPTED_COUNT)
        # Canonical aliases may point several item IDs at one accepted icon.
        self.assertEqual(set(self.registered.values()),assets)
        self.assertTrue(assets<=set(self.registered))
        staged_ids=set(re.findall(r"{id:'(EQ2_[A-Z0-9_]+)'",STAGED.read_text(encoding="utf-8")))
        party_ids=set(re.findall(r"EQ2_PARTY_[A-Z0-9_]+",(ROOT/"docs/art/party-event-art-brief.md").read_text(encoding="utf-8")))
        self.assertTrue(set(self.registered)<=catalog_ids|staged_ids|party_ids)

    def test_registry_uses_only_static_exact_id_requires(self):
        requires=re.findall(r"require\('([^']+)'\)",self.registry)
        self.assertEqual(len(requires),len(self.registered))
        self.assertEqual(set(requires),{f"../../assets/equipment-v2/icons/{name}.webp" for name in self.registered.values()})
        self.assertNotIn("name",self.registry.lower().split("export function",1)[0])

    def test_equipment_renderer_prefers_exact_icons_without_changing_legacy_fallback(self):
        shared=EQUIPMENT_ARTWORK.read_text(encoding="utf-8")
        self.assertIn("equipmentV2WeaponArtworkSource(item.id)",shared)
        self.assertIn("equipmentV2RuntimeArtworkSource(item.id)",shared)
        self.assertLess(shared.index("if(weaponArt)return"),shared.index("if(eq2Artwork)return"))
        self.assertIn('source={weaponArt} resizeMode="contain" fadeDuration={0}',shared)
        self.assertIn('source={eq2Artwork} resizeMode="contain" fadeDuration={0}',shared)
        self.assertIn("[s.frame,frameStyle]",shared)
        self.assertIn("equipmentArtworkLayout(slotIndex",shared)

    def test_shared_and_catalogue_renderers_consume_the_registry(self):
        shared=ITEM_ARTWORK.read_text(encoding="utf-8")
        preview=CATALOGUE_PREVIEW.read_text(encoding="utf-8")
        self.assertIn("equipmentV2RuntimeArtworkSource(itemId)",shared)
        self.assertLess(shared.index("equipmentV2RuntimeArtworkSource(itemId)"),shared.index("itemDef(itemId)"))
        self.assertIn("equipmentV2RuntimeArtworkById",preview)
        self.assertIn('resizeMode="contain"',preview)

if __name__=="__main__":
    unittest.main()

