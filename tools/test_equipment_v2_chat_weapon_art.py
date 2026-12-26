from __future__ import annotations

from hashlib import sha256
from pathlib import Path
import re
import unittest

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "apps/mobile/assets/equipment-v2/weapons"
REGISTRY = ROOT / "apps/mobile/src/theme/equipment-v2-weapon-art.generated.ts"
EXPECTED_IDENTITIES = 265
EXPECTED_FILES = 264


class ChatWeaponArtContract(unittest.TestCase):
    def test_unique_assets_use_canonical_canvas_and_safe_inset(self):
        files = sorted(ASSETS.glob("*.webp"))
        self.assertEqual(len(files), EXPECTED_FILES)
        hashes: set[str] = set()
        for path in files:
            data = path.read_bytes()
            self.assertNotIn(sha256(data).hexdigest(), hashes, path.name)
            hashes.add(sha256(data).hexdigest())
            with Image.open(path) as image:
                self.assertEqual(image.size, (192, 192), path.name)
                self.assertIn("A", image.getbands(), path.name)
                bounds = image.convert("RGBA").getchannel("A").getbbox()
                self.assertIsNotNone(bounds, path.name)
                assert bounds is not None
                self.assertGreaterEqual(bounds[0], 26, path.name)
                self.assertGreaterEqual(bounds[1], 26, path.name)
                self.assertLessEqual(bounds[2], 166, path.name)
                self.assertLessEqual(bounds[3], 166, path.name)
                self.assertLessEqual(len(data), 32 * 1024, path.name)

    def test_profile_weapon_viewports_cover_all_assets_without_clipping(self):
        layout = (ROOT / "apps/mobile/src/core/equipment-artwork-layout.ts").read_text(encoding="utf-8")
        block = layout.split("PROFILE_WEAPON_VIEWPORT_BY_ART_ID:", 1)[1].split("};", 1)[0]
        overrides = {name: int(size) for name, size in re.findall(r"^\s*([A-Z0-9_]+):\s*(\d+),", block, re.MULTILINE)}
        files = sorted(ASSETS.glob("*.webp"))
        self.assertTrue(set(overrides).issubset({path.stem for path in files}))
        for path in files:
            with self.subTest(asset=path.name):
                with Image.open(path) as image:
                    bounds = image.convert("RGBA").getchannel("A").getbbox()
                self.assertIsNotNone(bounds)
                assert bounds is not None
                viewport = overrides.get(path.stem, 148)
                self.assertTrue(1 <= viewport <= 192)
                inset = (192 - viewport) / 2
                span = max(bounds[2] - bounds[0], bounds[3] - bounds[1])
                # Report every failing asset in one run, with exact bounds for
                # choosing a tighter safe viewport rather than guessing.
                detail = f"{path.name}: bounds={bounds}, span={span}, viewport={viewport}"
                self.assertGreaterEqual(min(bounds[0], bounds[1]), inset, detail)
                self.assertLessEqual(max(bounds[2], bounds[3]), 192 - inset, detail)
                self.assertGreaterEqual(span / viewport, 0.80, detail)

    def test_registry_preserves_all_accepted_identities_without_duplicate_file(self):
        source = REGISTRY.read_text(encoding="utf-8")
        identities = re.findall(r'^  "([A-Z0-9_]+)": require', source, re.MULTILINE)
        referenced = re.findall(r"weapons/([A-Z0-9_]+\.webp)'\)", source)
        self.assertEqual(len(identities), EXPECTED_IDENTITIES)
        self.assertEqual(len(set(identities)), EXPECTED_IDENTITIES)
        self.assertEqual(len(set(referenced)), EXPECTED_FILES)
        self.assertEqual(set(referenced), {path.name for path in ASSETS.glob("*.webp")})
        party_ids = set(re.findall(r"EQ2_PARTY_WEAPON_[A-Z0-9_]+", (ROOT / "docs/art/party-event-art-brief.md").read_text(encoding="utf-8")))
        self.assertEqual(len(party_ids), 27)
        for item_id in party_ids:
            self.assertIn(item_id, identities)
            self.assertIn(f'{item_id}: "{item_id}",', source)
        self.assertIn("T4_IRONWARDEN_GLASSBOUND_WARDBLADE", identities)
        self.assertIn("T4_IRONWARDEN_GLASSBOUND_WARDBLADE_DIAGONAL", identities)
        self.assertEqual(len([identity for identity in identities if identity.startswith("STARTER_")]), 9)


if __name__ == "__main__":
    unittest.main()
