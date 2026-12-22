# Codex brief — T2 / T4 dungeon weapon art

**Status: delivered.** All 14 masters are in `apps/mobile/assets/equipment-v2/weapons/` and
bound; every T2, T4 and T5 dungeon armament now resolves artwork. The brief is kept as the
authoring record for these pieces and as the template for the next dungeon's armaments.

14 weapon masters for the Tier 2 (Rootbound Sanctuary, Asterfall) and Tier 4
(Buried Observatory, Sunscar) dungeon armaments. The items themselves are already live in
the catalogue; these were the only pieces with no artwork bound.

T4 needs just one new master — the other 12 Observatory weapons reuse the Observatory
masters that already shipped. T2 needs all 13, because the existing `T2_ROOTBOUND_*`
masters were bound to the **crafted** Ironwood weapons and must not be reassigned.

**Deliver:** one 192×192 transparent WebP per row, filename exactly `<art id>.webp`, into
`apps/mobile/assets/equipment-v2/weapons/`. Lossless master first; optimise to WebP at the end.

---

## Prompt to give Codex

> You are producing inventory item icons for Veldryn, an existing mobile RPG. Match the
> shipped assets, not a generic fantasy style.
>
> **Renderer / style:** `veldryn-eq2-storybook-v1` — grounded painterly dark-fantasy
> inventory item. Hand-painted wear, crisp edge silhouette, soft but controlled form
> shading, matte iron / leather / cloth / wood as appropriate. No pixel-cluster renderer,
> no cel outline, no glow or rarity VFX baked in.
>
> **Canvas:** 192×192, fully transparent background. The whole object sits inside the
> 26px alpha gutter — nothing may touch x/y outside 26..165. Visual centre near (96,96).
> Do not enlarge higher-tier items: same-slot perceived weight stays stable across tiers.
>
> **Light:** one system for every piece — key from the viewer's upper left, about
> 10–11 o'clock, warm neutral. Brightest planes upper-left, cool neutral shade on the
> lower-right and undersides. No cast floor shadow, no ground, no stand, no table, no
> frame, no border, no legend, no wearer, no hands.
>
> **Pose:** one isolated object per image (paired blades count as the one object). For
> each row below, open the named **pose reference** file from
> `apps/mobile/assets/equipment-v2/weapons/` and match its facing, lean, camera
> elevation and on-canvas scale. Do not mirror or rotate a reference: flipping reverses
> the light and breaks the construction. A bow stays a bow, a staff stays a staff —
> never redraw a class archetype as a sword.
>
> **Theme — T2 Rootbound Sanctuary (`T2_ROOTBOUND_*`):** an overgrown root-choked
> Asterfall ruin. Dark mossy heartwood and bark, living green shoots and thorn/antler
> growths, olive and sage leather wrap, aged bronze and pitted dark iron fittings, small
> amber or deep-green stones. Muted and earthy — no bright saturated greens, no glow.
> Study `T2_ROOTBOUND_THORNSTRIDER_BRIARHEX_ROD.webp` and
> `T2_ROOTBOUND_HEARTWARD_ROOTHEART_OATHBLADE.webp` for the exact palette and the amount
> of wear. The new pieces are the dungeon's own drops, so they may read a shade richer
> than the crafted Ironwood weapons, but stay in the same family. Each new design must be
> clearly distinct from the existing Rootbound master of the same class — a different
> silhouette and a different ornament motif, not a recolour.
>
> **Theme — T4 Buried Observatory (`T4_OBSERVATORY_*`):** a sand-buried Sunscar
> astronomical vault. Warm polished brass and gilded bronze, pale sun-bleached stone,
> amber and smoky glass, engraved star-chart and solar-disc motifs, deep ochre leather.
> Study `T4_OBSERVATORY_HELIARCH_SUNWARD_LONGSWORD.webp` and
> `T4_OBSERVATORY_HELIARCH_SOLAR_AEGIS.webp` for the palette.
>
> **Output:** 192×192 transparent WebP, named exactly as the art id in each row, one file
> per row, no contact sheet, no checkerboard, no alternate crops.

---

## Rows

### Tier 2 — Rootbound Sanctuary (13 new)

| Art id (= filename stem) | Item | Class / form | Pose reference |
|---|---|---|---|
| `T2_ROOTBOUND_HEARTWARD_HEARTWOOD_OATHBLADE` | Rootbound Heartwood Oathblade | Ironwarden, one-handed sword | `T2_ROOTBOUND_HEARTWARD_ROOTHEART_OATHBLADE.webp` |
| `T2_ROOTBOUND_HEARTWARD_BULWARK_SHIELDBLADE` | Rootbound Bulwark Shieldblade | Bastion, one-handed shieldblade (broad leaf-shaped blade, shield-like flanges on the guard) | `EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_BASTION.webp` |
| `T2_ROOTBOUND_HEARTWARD_STRANGLEVINE_SCOURGE` | Rootbound Stranglevine Scourge | Dreadguard, two-handed chained scourge | `T2_ROOTBOUND_HEARTWARD_ROOTCOIL_SCOURGE.webp` |
| `T2_ROOTBOUND_LIFEBLOOM_SEEDLIGHT_MACE` | Rootbound Seedlight Mace | Dawnkeeper, one-handed mace | `T2_ROOTBOUND_LIFEBLOOM_BLOOMWARD_MACE.webp` |
| `T2_ROOTBOUND_LIFEBLOOM_GREENHEART_STAFF` | Rootbound Greenheart Staff | Stonecaller, two-handed staff | `T2_ROOTBOUND_LIFEBLOOM_VERDANT_RESONANCE_STAFF.webp` |
| `T2_ROOTBOUND_THORNSTRIDER_THORNSONG_BOW` | Rootbound Thornsong Bow | Wayfinder, two-handed bow | `T2_ROOTBOUND_THORNSTRIDER_BRAMBLEBOW.webp` |
| `T2_ROOTBOUND_THORNSTRIDER_BRIARSPLITTER_GREATBLADE` | Rootbound Briarsplitter Greatblade | Ravager, two-handed greatblade | `T2_ROOTBOUND_THORNSTRIDER_BRIARCLEAVER.webp` |
| `T2_ROOTBOUND_THORNSTRIDER_SPITEBURR_WAND` | Rootbound Spiteburr Wand | Hexweaver, one-handed wand | `T2_ROOTBOUND_THORNSTRIDER_BRIARHEX_ROD.webp` |
| `T2_ROOTBOUND_THORNSTRIDER_NETTLEFANG_BLADES` | Rootbound Nettlefang Blades | Knife Dancer, paired blades (both blades in one image) | `T2_ROOTBOUND_THORNSTRIDER_TWIN_THORNFANGS.webp` |
| `T2_ROOTBOUND_HEARTWARD_BULWARK_TOWER_SHIELD` | Rootbound Bulwark Tower Shield | Bastion off-hand, tall tower shield | `T2_ROOTBOUND_HEARTWARD_BRIARWALL_SHIELD.webp` |
| `T2_ROOTBOUND_HEARTWARD_HEARTWOOD_BUCKLER` | Rootbound Heartwood Buckler | Ironwarden off-hand, round buckler | `T2_ROOTBOUND_HEARTWARD_ROOTGUARD_BUCKLER.webp` |
| `T2_ROOTBOUND_LIFEBLOOM_SEEDLIGHT_RELIC` | Rootbound Seedlight Relic | Dawnkeeper off-hand, held relic | `T2_ROOTBOUND_LIFEBLOOM_SEEDHEART_RELIC.webp` |
| `T2_ROOTBOUND_THORNSTRIDER_SPITEBURR_FOCUS` | Rootbound Spiteburr Focus | Hexweaver off-hand, casting focus | `T2_ROOTBOUND_THORNSTRIDER_BRIARHEX_FOCUS.webp` |

### Tier 4 — Buried Observatory (1 new)

| Art id (= filename stem) | Item | Class / form | Pose reference |
|---|---|---|---|
| `T4_OBSERVATORY_HELIARCH_SOLARGLASS_SHIELDBLADE` | Observatory Solarglass Shieldblade | Bastion, one-handed shieldblade with a smoky-glass solar disc set into the guard | `EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_BASTION.webp` |

---

## Wiring the delivered files

1. Drop the `.webp` files into `apps/mobile/assets/equipment-v2/weapons/`.
2. Add one `<item id>:'<art id>'` line per file to `weaponItemArt` in
   [tools/generate-chat-icon-registries.mjs](../../tools/generate-chat-icon-registries.mjs),
   next to the existing `EQ2_DUNGEON_OBSERVATORY_T4_*` block. The item ids are
   `EQ2_DUNGEON_ROOTBOUND_T2_{WEAPON,OFFHAND}_<CLASS>` and
   `EQ2_DUNGEON_OBSERVATORY_T4_WEAPON_BASTION`.
3. Run `node tools/generate-chat-icon-registries.mjs` and commit the regenerated
   `apps/mobile/src/theme/equipment-v2-weapon-art.generated.ts`.
