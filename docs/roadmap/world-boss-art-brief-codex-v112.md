# World Boss art brief for Codex (V112)

Paste everything below the line into Codex. It is self-contained.

---

You are producing game art for **Veldryn**, a pixel-art idle RPG (React Native / Expo). Generate the image files listed below and save each at the exact path, size and format given. Do not edit any code. Do not rename, move or overwrite any existing file.

## Style rules (all files)

- Veldryn pixel art: high-contrast silhouettes, clean pixel clusters, limited palettes, hard edges, no anti-aliased blur, no gradients that look airbrushed.
- No text, letters, numbers, UI frames, rarity borders, watermarks or signatures in any image.
- Transparent background wherever the table says "alpha". No drop shadow baked outside the subject.
- Match the sibling file named in each section for level of detail, outline weight, lighting direction (top-left) and how much of the canvas the subject fills. Open the sibling first and compare side by side before saving.
- One boss theme per set. Use only that boss's palette plus neutrals.

| Boss ID | Display name | Region | Motif | Palette |
| --- | --- | --- | --- | --- |
| `hollowroot` | Hollowroot | Asterfall | The Rootbound Ancient: colossal living tree, cracked warm-amber heartwood core, moss, tangled roots | forest green `#365746`, bark `#6A5643`, amber `#F3B45C` |
| `sunscar` | Solbrand | Sunscar | The Sun-forged Titan: plated desert wyrm, obsidian jaws, copper sand plates with ember seams | rust `#B65F38`, sand `#D9AA68`, obsidian `#352F35`, ember `#F3A147` |
| `frostmarch` | Rimewarden | Frostmarch | The Whiteout Sentinel: hollow ancient ice sentinel, off-centre luminous eye, runic shield, glacial cloth | ice cyan `#7AC9E2`, steel blue `#496A91`, night navy `#253B58`, cold white `#DFF5F7` |

All paths are relative to `apps/mobile/`.

## Priority 1 — needed before World Boss can be released

### A. World Sigil currency icon (1 file)

A gilded round sigil coin with a faceted diamond-shaped gem at its centre; reads clearly at 20 px.

| File | Format | Sibling to match |
| --- | --- | --- |
| `assets/currency/world-sigils.webp` | 256×256 WebP, lossy quality ~90, alpha, ≤ 20 KB | `assets/currency/expedition-marks.webp` |

### B. Profile portraits (3 files)

Square emblem portraits, subject centred, fills about 80% of the canvas.

| File | Subject |
| --- | --- |
| `assets/profile-icons-v1/world-boss-hollowroot-amber-heartwood.webp` | Amber Heartwood Icon: a glowing amber heartwood core wrapped in bark and root |
| `assets/profile-icons-v1/world-boss-sunscar-desert-wyrm.webp` | Desert Wyrm Icon: an ember-eyed desert wyrm sigil, head in profile |
| `assets/profile-icons-v1/world-boss-frostmarch-frost-rune.webp` | Frost Rune Icon: a frost-blue rune around a single sentinel eye |

Format: 512×512 WebP, **lossless**, alpha. Sibling: `assets/profile-icons-v1/dungeon-sunscar-solar-vault-key.webp`.

### C. Profile borders (3 files)

A frame around a 16:9 profile card. The **centre must be fully transparent**; decoration stays within roughly the outer 12% on each side so the player's name and portrait in the middle are never covered.

| File | Subject |
| --- | --- |
| `assets/profile-borders/world-boss-hollowroot-living-roots.webp` | Living Roots Border: living roots along the edges, small drifting amber sparks in the corners |
| `assets/profile-borders/world-boss-sunscar-bronze-and-ember.webp` | Bronze and Ember Border: riveted bronze plates with glowing ember seams |
| `assets/profile-borders/world-boss-frostmarch-ice-rune.webp` | Ice Rune Border: glacial ice edging with carved runes and light frost |

Format: 1024×576 WebP, **lossless**, alpha. Sibling: `assets/profile-borders/dungeon-sunscar-amberglass-loop.webp`.

### D. Profile backgrounds (3 files)

Opaque landscape scenes shown behind a profile card. Keep the middle third calm and darker so white text stays readable on top.

| File | Subject |
| --- | --- |
| `assets/profile-backgrounds/world-boss-hollowroot-heartwood-sanctuary.webp` | Heartwood Sanctuary: an ancient overgrown grove lit in amber |
| `assets/profile-backgrounds/world-boss-sunscar-scorched-dominion.webp` | Scorched Dominion: Sunscar dunes beneath a blazing sky |
| `assets/profile-backgrounds/world-boss-frostmarch-frozen-citadel.webp` | Frozen Citadel: a silent, snow-covered glacial stronghold |

Format: 320×180 WebP, lossy quality ~85, **no alpha**, ≤ 30 KB. Sibling: `assets/profile-backgrounds/dungeon-sunscar-buried-observatory.webp`.

### E. Cosmetic pets (3 pets × 3 sizes = 9 files)

Small friendly creatures, three-quarter view facing right, idle pose. The three sizes of one pet are the **same drawing**: draw the 512 portrait, then produce the 256 and 72 versions as true pixel-art redraws or nearest-neighbour reductions that stay crisp (no blurry downscale).

| Pet | Subject | File stem |
| --- | --- | --- |
| Heartwood Sprout | a miniature forest guardian: a walking sapling with an amber core | `WORLD_BOSS_PET_HOLLOWROOT_001_Heartwood_Sprout` |
| Sunscale Hatchling | a small armoured desert wyrmling with ember eyes | `WORLD_BOSS_PET_SUNSCAR_001_Sunscale_Hatchling` |
| Rimebound Wisp | a floating ice sentinel: a shard of ice with one glowing eye | `WORLD_BOSS_PET_FROSTMARCH_001_Rimebound_Wisp` |

| File | Format | Sibling to match |
| --- | --- | --- |
| `assets/dungeon-shop/pets/<stem>.webp` | 72×72 WebP, lossless, alpha | `assets/dungeon-shop/pets/DUNGEON_PET_SUNSCAR_001_Vaultscarab.webp` |
| `assets/dungeon-shop/pets/medium/<stem>.webp` | 256×256 WebP, lossless, alpha | `assets/dungeon-shop/pets/medium/DUNGEON_PET_SUNSCAR_001_Vaultscarab.webp` |
| `assets/dungeon-shop/pets/portraits/<stem>.png` | 512×512 PNG, alpha | `assets/dungeon-shop/pets/portraits/DUNGEON_PET_SUNSCAR_001_Vaultscarab.png` |

### F. Boss artwork (3 bosses × 2 files = 6 files)

The boss alone, facing the viewer, no party characters, no ground plane wider than the boss.

| File | Format | Use |
| --- | --- | --- |
| `assets/world-bosses/<bossId>/master.webp` | 768×640 WebP, lossy quality ~90, alpha, ≤ 120 KB | The boss in the fight screen |
| `assets/world-bosses/<bossId>/portrait.webp` | 384×480 WebP, lossy quality ~90, alpha, ≤ 80 KB | Event overview and shop header |

`<bossId>` is `hollowroot`, `sunscar`, `frostmarch`. Sibling for style and for the portrait format: `assets/guild-bosses/frostbell_herald.webp`. The portrait is a tighter crop of the same design as the master, not a different drawing.

## Priority 2 — polish, can ship later

Per boss, on the **same 768×640 canvas and aligned pixel for pixel with `master.webp`** so swapping frames never jitters. Path `assets/world-bosses/<bossId>/`. Same format as `master.webp`.

| File | Content |
| --- | --- |
| `phase-armored.webp`, `phase-exposed.webp`, `phase-enraged.webp` | The boss in each phase |
| `windup-<ability>.webp`, `impact-<ability>.webp` | One wind-up and one impact frame per signature ability |

| Boss | Armored → Exposed → Enraged | Abilities (`<ability>` in lower case) |
| --- | --- | --- |
| `hollowroot` | thick bark plate → glowing exposed core → red-orange splitting roots | `root_slam`, `sporeburst`, `splinterstorm` |
| `sunscar` | sand armour → bright exposed seams → storm-blown fury | `sandbreaker`, `burning_tempest`, `solar_collapse` |
| `frostmarch` | solid aegis → fractured shield → whiteout rage | `ice_spear`, `freezing_chains`, `whiteout` |

That is 9 files per boss, 27 in total.

## Already done — do not regenerate

- 30 gathering equipment icons: `assets/equipment-v2/icons/EQ2_WORLDBOSS_*.webp`
- 3 chests: `assets/reward-chests/WORLD_BOSS_CACHE_{ROOTBOUND,SUNFORGED,RIMEBOUND}.webp`
- Music: `assets/audio/music/world_boss*.mp3`

## Before you finish

1. Check every file's pixel size, format, alpha and byte size against its table row. A file that does not match is not done.
2. Confirm no existing file changed: `git status` must list only new files under the paths above.
3. Write `docs/roadmap/world-boss-art-delivery-v112.md` listing each delivered file with its size in pixels and KB, and anything you could not produce.

Priority 1 is 25 files (1 + 3 + 3 + 3 + 9 + 6). Priority 2 is 27 files.
