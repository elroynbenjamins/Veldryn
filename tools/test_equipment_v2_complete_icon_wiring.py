#!/usr/bin/env python3
"""Contract tests for the complete accepted Equipment 2.0 runtime icon batch."""
from pathlib import Path
import re
import unittest

ROOT=Path(__file__).resolve().parents[1]
ASSETS=ROOT/"apps/mobile/assets/equipment-v2/icons"
REGISTRY=ROOT/"apps/mobile/src/theme/equipment-v2-runtime-art.generated.ts"
STAGED=ROOT/"apps/mobile/src/content/equipment-v2-staged-art-identities.generated.ts"
LAUNCH=ROOT/"apps/mobile/src/content/equipment-v2-launch-preview.generated.ts"
ITEM_ARTWORK=ROOT/"apps/mobile/src/components/ItemArtwork.tsx"
CATALOGUE=ROOT/"apps/mobile/src/components/EquipmentCraftingV2CataloguePreview.tsx"
EXPECTED_ASSETS=471
EXPECTED_RUNTIME_KEYS=484
EXPECTED_LAUNCH_BOUND=345
EXPECTED_STAGED=72

class CompleteEquipmentV2IconWiring(unittest.TestCase):
    def setUp(self):
        self.registry=REGISTRY.read_text(encoding="utf-8")
        self.staged=STAGED.read_text(encoding="utf-8")
        self.launch=LAUNCH.read_text(encoding="utf-8").split("export const LAUNCH_MATERIALS_V2",1)[0]
        self.registered=dict(re.findall(
            r"^\s+(EQ2_[A-Z0-9_]+): require\('\.\./\.\./assets/equipment-v2/icons/(EQ2_[A-Z0-9_]+)\.webp'\),$",
            self.registry,re.M,
        ))

    def test_all_accepted_icons_are_statically_registered_once(self):
        assets={p.stem for p in ASSETS.glob("*.webp")}
        self.assertEqual(len(assets),EXPECTED_ASSETS)
        self.assertEqual(len(self.registered),EXPECTED_RUNTIME_KEYS)
        self.assertEqual(set(self.registered.values()),assets)
        self.assertEqual(len(set(self.registered.values())),EXPECTED_ASSETS)
        self.assertEqual(len(set(re.findall(r"require\('([^']+)'\)",self.registry))),EXPECTED_ASSETS)

    def test_every_registered_id_is_launch_bound_staged_or_party_gear(self):
        launch_ids=set(re.findall(r'^\["(EQ2_[A-Z0-9_]+)"',self.launch,re.M))
        staged_ids=set(re.findall(r"\{id:'(EQ2_[A-Z0-9_]+)'",self.staged))
        self.assertEqual(len(set(self.registered)&launch_ids),EXPECTED_LAUNCH_BOUND)
        self.assertEqual(len(staged_ids),EXPECTED_STAGED)
        self.assertFalse(launch_ids&staged_ids)
        party_ids=set(re.findall(r"EQ2_PARTY_[A-Z0-9_]+",(ROOT/"docs/art/party-event-art-brief.md").read_text(encoding="utf-8")))
        self.assertEqual(set(self.registered),(set(self.registered)&launch_ids)|staged_ids|party_ids)
        self.assertIn("grants no acquisition, equip, mint, reward or trade authority",self.staged)

    def test_shared_and_catalogue_renderers_use_exact_id_registry(self):
        shared=ITEM_ARTWORK.read_text(encoding="utf-8")
        catalogue=CATALOGUE.read_text(encoding="utf-8")
        self.assertIn("equipmentV2RuntimeArtworkSource(itemId)",shared)
        self.assertLess(shared.index("equipmentV2RuntimeArtworkSource(itemId)"),shared.index("itemDef(itemId)"))
        self.assertIn("equipmentV2RuntimeArtworkById",catalogue)
        self.assertIn('resizeMode="contain"',shared)
        self.assertNotIn("item.name",self.registry)

if __name__=="__main__":
    unittest.main()

