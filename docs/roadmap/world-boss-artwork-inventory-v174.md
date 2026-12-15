# World Boss artwork handoff V174

Inspected the V173 tree `96ce0f0aee0ac741ef3786ed8dd47d6e7b9e38ad` and the generated runtime art map. File presence and exact registration are confirmed, not visual approval. No existing unrelated asset is renamed or reused as a different ownership identity.

| Category | Exact tracked and registered | Missing exact asset |
|---|---:|---:|
| Rootbound Harvester gathering gear | 10 | 0 |
| Sunforged Prospector gathering gear | 10 | 0 |
| Rimebound Angler gathering gear | 0 | 10 |
| Region cache chests | 3 | 0 |
| Boss portraits | 0 | 3 |
| Premium cosmetic pieces | 0 | 12 |
| Total | 23 | 25 |

The chest paths are `apps/mobile/assets/reward-chests/WORLD_BOSS_CACHE_{ROOTBOUND,SUNFORGED,RIMEBOUND}.webp`. The two existing equipment sets are registered in `equipment-v2-runtime-art.generated.ts`. Preserve the existing style; do not generate or overwrite accepted assets merely because a different set shares a name.

## Batch A — Rimebound Angler (ten isolated equipment icons)

Proposed art direction follows existing EQ2 equipment icons: 192x192 source PNG, transparent background, approximately 26px clear gutter, centered readable silhouette, painterly storybook materials, warm upper-left lighting balanced with cold blue accents, no text, no frame, no external glow. Export individual WebP to the existing icon directory and regenerate the runtime registry with the repository generator, not manual edits. Use the existing accepted two sets as visual reference at generation/review time. These descriptions are proposed, not accepted artwork.

| Exact art ID (append .webp) | Subject |
|---|---|
| EQ2_WORLDBOSS_FISHING_RIMEBOUND_ANGLER_HELMET | Fur-lined ice-blue hood with a silver fishhook clasp |
| EQ2_WORLDBOSS_FISHING_RIMEBOUND_ANGLER_CHEST | Layered waterproof quilted vest with glacier-blue scale accents |
| EQ2_WORLDBOSS_FISHING_RIMEBOUND_ANGLER_GLOVES | Insulated fisher gloves with reinforced palms |
| EQ2_WORLDBOSS_FISHING_RIMEBOUND_ANGLER_LEGS | Weatherproof trousers with frost-silver knee patches |
| EQ2_WORLDBOSS_FISHING_RIMEBOUND_ANGLER_BOOTS | High insulated wading boots |
| EQ2_WORLDBOSS_FISHING_RIMEBOUND_ANGLER_WEAPON | Fishing rod with pale wood, silver reel and icy blue line |
| EQ2_WORLDBOSS_FISHING_RIMEBOUND_ANGLER_OFFHAND | Small ice fishing creel or tackle pouch |
| EQ2_WORLDBOSS_FISHING_RIMEBOUND_ANGLER_CAPE | Frost-blue hoodless mantle with stitched wave motifs |
| EQ2_WORLDBOSS_FISHING_RIMEBOUND_ANGLER_AMULET | Silver icefin pendant with a single pale blue stone |
| EQ2_WORLDBOSS_FISHING_RIMEBOUND_ANGLER_RING | Slim engraved silver band with cold blue inset |

Do not change the WB64 item IDs, loot rates, slots or gathering stats.

## Batch B — three boss portraits

- Hollowroot — Rootbound Ancient: massive ancient tree guardian, amber heartwood core, root and bark armor; readable silhouette.
- Solbrand — Sun-forged Titan: towering bronze and sandstone guardian, ember core, sun motifs; no borrowed Sand Tyrant art.
- Rimewarden — Whiteout Sentinel: glacial armored sentinel with frost runes, ice-shard shoulders, cold blue core; distinct from Frost Wyrm.

Proposed destination `apps/mobile/assets/world-bosses/{hollowroot,solbrand,rimewarden}.webp`. Provide transparent full-body artwork suitable for battle stage and separately crop if a portrait is needed. Match the actual boss mechanics and existing art direction; preserve margins.

## Batch C — exact cosmetic identities

| Item ID | Name | Format intent |
|---|---|---|
| WBS_HOLLOWROOT_ICON | Amber Heartwood Icon | Profile icon |
| WBS_HOLLOWROOT_BORDER | Living Roots Border | Transparent profile border; preserve central clearance |
| WBS_HOLLOWROOT_BACKGROUND | Heartwood Sanctuary | Profile background; match native crop |
| WBS_HOLLOWROOT_PET | Heartwood Sprout | Cosmetic pet; transparent native sprite |
| WBS_SUNSCAR_ICON | Desert Wyrm Icon | Profile icon |
| WBS_SUNSCAR_BORDER | Bronze and Ember Border | Transparent profile border; preserve central clearance |
| WBS_SUNSCAR_BACKGROUND | Scorched Dominion | Profile background; match native crop |
| WBS_SUNSCAR_PET | Sunscale Hatchling | Cosmetic pet; transparent native sprite |
| WBS_FROSTMARCH_ICON | Frost Rune Icon | Profile icon |
| WBS_FROSTMARCH_BORDER | Ice Rune Border | Transparent profile border; preserve central clearance |
| WBS_FROSTMARCH_BACKGROUND | Frozen Citadel | Profile background; match native crop |
| WBS_FROSTMARCH_PET | Rimebound Wisp | Cosmetic pet; transparent native sprite |

Proposed paths follow the existing native profile icon, border, background and pet conventions after the ownership catalogs are reviewed. The server readiness port must verify the exact native ownership, artwork and equip support for every set; no sale solely because a file exists. Do not copy similarly named dungeon or premium sets. A complete collection still costs 250 Premium Currency.

## Integration and review

- Existing cache art is now shared by current raid, history and the fixed illustrative chest-opening preview; verified gear identity drives the item icon.
- Missing portraits/cosmetics remain intentionally unregistered with glyph fallbacks. Missing fishing art explicitly marked pending.
- Before enabling purchase or release: visually inspect transparent margins, size, legibility, native profile crop/border clipping and pet rendering; check exact IDs and duplicate images; check currency/utility asset inventory, ownership and equip paths. No new asset bytes generated or approved in V174.

## V175 — Rimebound Angler artwork handoff

Ten newly generated, cropped and normalized 192×192 transparent lossless WebP candidates have been packaged outside GitHub. All ten use exact `EQ2_WORLDBOSS_FISHING_RIMEBOUND_ANGLER_<SLOT>` identities and a minimum 26-pixel transparent gutter. Visual inspection of the cropped contact sheet completed; final in-app style/edge review pending. Binary transfer to the GitHub connector is not available in this session. The branch contains a hash-pinned installer `tools/install-world-boss-fishing-art-v175.py` and deliberately does not register absent binary files. After unpacking the accompanying V175 archive outside the checkout, run `python tools/install-world-boss-fishing-art-v175.py <unpacked-directory> --apply` in the repository. The installer verifies all ten exact files and refuses conflicting assets or registrations; it only adds the registry rows after copying verified binaries. No loot, slot, stat, cosmetic readiness, release policy, CI, tests, build, PR or deployment changes. Registered art remains 23/48 until installation; ten additional assets are prepared, leaving 15 ungenerated identified assets.
