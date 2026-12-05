# Standard animated sets: matching scene art brief

The eight standard animated sets (four originals and four Wave 2) each have a reserved
matching profile scene. The code is done. Each scene stays hidden until its art is
delivered and registered.

## How it works

- **IDs:** `cosmetic:<set>:scene`, listed in `apps/mobile/src/core/profile-standard-scenes.ts`.
- **Ownership:** a player owns a set's scene exactly when they own that set's frame. There is
  no separate grant, purchase or server migration. The public profile projection passes
  `backgroundId` through as is, so an equipped scene shows to other players without server changes.
- **Pure cosmetic:** scene IDs are not collectible catalog entries, so they give no collection
  bonus. This is pinned by `apps/mobile/tests/profile-standard-scenes.ts`.
- **Art gate:** a scene appears in the wardrobe, quick equip and previews only after its art is
  added to `DELIVERED_ART` in `apps/mobile/src/theme/profile-standard-scene-assets.ts`.

## Delivery template

These sizes match the majority of the existing profile scenes. Match them exactly.

| File | Size | Format | Folder |
|---|---|---|---|
| `scene_<set>.webp` (thumbnail) | 320×180 | lossless WebP | `apps/mobile/assets/profile-backgrounds/` |
| `scene_<set>_wide_v2.webp` | 1672×941 | lossless WebP | `apps/mobile/assets/card-backgrounds/` |
| `scene_<set>_square_v2.webp` | 1254×1254 | lossless WebP | `apps/mobile/assets/card-backgrounds/` |

`<set>` is the set key: `gloamward`, `frostbound`, `amberglass`, `briarbound`, `tideborne`,
`clockwork`, `stormforged`, `crimson-oath`.

### Composition rules (all sets)

- **Painted scenery only:** no characters, creatures, text, logos, UI or frame. The set's frame
  and the player's portrait, pet and guild tag are drawn on top.
- **Keep the left 40% calm and darker:** portrait, name and title sit there. Put the focal point
  in the right-centre third.
- **Keep the bottom 20% low in detail:** the guild tag and pet stand there.
- **Keep the outer 6% free of key detail:** the frame covers it.
- **Square variant:** the same scene recomposed, not cropped, with the focal point
  slightly right of centre.
- **Light:** the set's accent colour should be the brightest light in the scene, so the frame's
  animated glints read as part of the place.
- **Style:** match the existing Veldryn scenes (Forest Sanctum, Aurora Citadel): painterly
  high-fantasy, soft volumetric light, gentle depth haze, no photo-realism.

## Prompts

Every prompt ends with this suffix:
*"painterly high-fantasy game background, soft volumetric light, depth haze, calm darker left
side, focal point right of centre, no characters, no text, no frame, 16:9"*.
For the square variant, replace "16:9" with "square composition, focal point slightly right of centre".

| Set | Scene name | Accent | Prompt |
|---|---|---|---|
| Gloamward | Gloamward Reliquary | violet `#B998FF` / `#6D46C7` | A moonlit gothic reliquary chapel in ruins, tall broken lancet windows, violet arcane wisps drifting between floating candle flames, ivy over carved stone saints, cold blue night beyond |
| Frostbound Chime | Chime of the Frozen Spire | ice `#D8F3FF` / `#73BEE6` | A frozen mountain spire hung with crystal ice bells, snow drifting slowly, pale aurora overhead, icicles catching cyan light, a soft glowing bell tower on the right |
| Amberglass Loop | Amberglass Atelier | amber `#FFD58A` / `#D47A27` | A warm glassblower's atelier at golden hour, amber glass orbs and looping glass ribbons hanging from rafters, honey-coloured light through dusty air, a glowing furnace on the right |
| Briarbound | Briarbound Hollow | verdant `#9DE59A` / `#3E9D63` | An overgrown forest hollow wrapped in giant thorned briars, small glowing green blossoms, shafts of light through the canopy, a moss-covered stone arch on the right |
| Tideborne | Pearl Tide Grotto | sea teal and pearl | A sea grotto at twilight, pearlescent shells and coral, gentle waves rolling into the cave mouth, bioluminescent teal water, a giant open pearl shell glowing softly on the right |
| Clockwork Covenant | Covenant Orrery | brass and warm gold | A vast brass orrery hall, interlocking gears and rotating planetary rings, warm lamplight on polished brass, faint steam, a great glowing astrolabe on the right |
| Stormforged | Thunderforge Peak | storm blue and white lightning | A mountaintop forge under a thunderstorm, an anvil of dark steel, lightning striking a spire on the right, rain-slick stone, blue-white light over slate clouds |
| Crimson Oath | Oathguard Bastion | crimson and gold | A knightly bastion courtyard at dusk, crimson banners with gold trim, torches along the walls, an oath altar with a planted sword glowing on the right, warm red sky |

## Registering delivered art

1. Add the three files to the folders above.
2. Add one entry to `DELIVERED_ART` in `profile-standard-scene-assets.ts` (the example is in the comment there).
3. Run `node tools/run-mobile-core-tests.mjs --match standard-scenes --match profile-cosmetic`.
4. Check the scene in Screen Review: `?view=profile-cosmetics`.
