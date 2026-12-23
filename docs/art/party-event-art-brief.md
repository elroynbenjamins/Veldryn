# Party Events: art brief

Everything Party Events needs drawn, with the exact file name, folder and size for each piece.

**Status (checked 2026-12-23 against the game's item, shop and cosmetic definitions):**

- **Delivered and in the game:** sections 1 to 5. All 67 gear icons, the 27 weapon combat
  sprites, the 4 gear chests, the Party Sigil, both frame and background pairs, both pets (3 sizes
  each) and the companion are on disk at the paths below, at the sizes below. Every item, name,
  tier and story in the tables matches the game's current lineup. These sections now serve as the
  record of what each file is, and as the spec for a redraw.
- **Still to draw:** section 6. The 4 finale boss portraits and 2 story banners.
- **Not yet in the game:** Tier 6 gear. It is planned for later and needs its own brief then.

**Totals:** 67 gear icons, 27 weapon combat sprites, 4 gear chests, 1 currency icon, 2 profile
frames, 2 profile backgrounds, 2 pets (3 sizes each), 1 companion, 4 finale boss portraits and
2 story banners. Titles and the ranking badge need no new art.

**Style:** gear follows the Equipment 2.0 standard in
[EQUIPMENT_2_0_ICON_STANDARD.md](EQUIPMENT_2_0_ICON_STANDARD.md) (Style 4, painterly storybook,
192x192, transparent background). Party gear is stronger than crafted gear of its tier, so it
should read one step richer than the crafted piece it stands in for: same silhouette family,
more ornament, and the story's own colour.

Story looks:

- **The Broken Caravan:** road-worn travel gear. Lantern brass, oiled leather, canvas, wagon iron, warm amber light.
- **The Nightfall Hunt:** night hunter gear. Moon silver, dark fur, bone charms, deep indigo, a cold pale glow.
- **The Broken Wards:** rune-warden gear. Carved ward stone, teal rune light, cracked seals, verdigris bronze.
- **The Lost Reliquary:** vault-keeper gear. Tarnished gold, violet echo crystal, dust-grey cloth, reliquary filigree.

## 1. Gear

How to install: put the file in the folder named below, then regenerate the art registries
(`apps/mobile/src/theme/equipment-v2-runtime-art.generated.ts` for icons,
`tools/generate-chat-icon-registries.mjs` for weapon art). The last column names the crafted
item whose picture is the fallback: it shows only if a party item's own file is missing
(`apps/mobile/src/content/party-event-art-stand-ins.ts`).

### 1a. Weapons (27): icon and weapon art

Each weapon needs two files with the same name: the inventory icon in `apps/mobile/assets/equipment-v2/icons/` and the combat weapon art in `apps/mobile/assets/equipment-v2/weapons/`. Both are 192x192 WebP.

| File name (add `.webp`) | Item | Tier | Class | Hands | Story look | Fallback if the file is missing |
|---|---|---|---|---|---|---|
| `EQ2_PARTY_WEAPON_T2_IRONWARDEN` | Roadbreaker Oathbound Sword | T2 | IRONWARDEN | one | Broken Caravan | `EQ2_WEAPON_T2_IRONWARDEN` |
| `EQ2_PARTY_WEAPON_T2_BASTION` | Roadbreaker Citadel Shieldblade | T2 | BASTION | one | Broken Caravan | `EQ2_WEAPON_T2_BASTION` |
| `EQ2_PARTY_WEAPON_T2_DREADGUARD` | Roadbreaker Chained Scourge | T2 | DREADGUARD | two | Broken Caravan | `EQ2_WEAPON_T2_DREADGUARD` |
| `EQ2_PARTY_WEAPON_T2_WAYFINDER` | Roadbreaker Wayfinder Bow | T2 | WAYFINDER | two | Broken Caravan | `EQ2_WEAPON_T2_WAYFINDER` |
| `EQ2_PARTY_WEAPON_T2_RAVAGER` | Roadbreaker Ravager Greatblade | T2 | RAVAGER | two | Broken Caravan | `EQ2_WEAPON_T2_RAVAGER` |
| `EQ2_PARTY_WEAPON_T2_HEXWEAVER` | Roadbreaker Hexweaver Wand | T2 | HEXWEAVER | one | Broken Caravan | `EQ2_WEAPON_T2_HEXWEAVER` |
| `EQ2_PARTY_WEAPON_T2_KNIFE_DANCER` | Roadbreaker Knife Dancer Blades | T2 | KNIFE_DANCER | dual | Broken Caravan | `EQ2_WEAPON_T2_KNIFE_DANCER` |
| `EQ2_PARTY_WEAPON_T2_DAWNKEEPER` | Roadbreaker Dawnkeeper Mace | T2 | DAWNKEEPER | one | Broken Caravan | `EQ2_WEAPON_T2_DAWNKEEPER` |
| `EQ2_PARTY_WEAPON_T2_STONECALLER` | Roadbreaker Stonecaller Staff | T2 | STONECALLER | two | Broken Caravan | `EQ2_WEAPON_T2_STONECALLER` |
| `EQ2_PARTY_WEAPON_T3_IRONWARDEN` | Nightfall Oathbound Sword | T3 | IRONWARDEN | one | Nightfall Hunt | `EQ2_WEAPON_T3_IRONWARDEN` |
| `EQ2_PARTY_WEAPON_T3_BASTION` | Nightfall Citadel Shieldblade | T3 | BASTION | one | Nightfall Hunt | `EQ2_WEAPON_T3_BASTION` |
| `EQ2_PARTY_WEAPON_T3_DREADGUARD` | Nightfall Chained Scourge | T3 | DREADGUARD | two | Nightfall Hunt | `EQ2_WEAPON_T3_DREADGUARD` |
| `EQ2_PARTY_WEAPON_T3_WAYFINDER` | Nightfall Wayfinder Bow | T3 | WAYFINDER | two | Nightfall Hunt | `EQ2_WEAPON_T3_WAYFINDER` |
| `EQ2_PARTY_WEAPON_T3_RAVAGER` | Nightfall Ravager Greatblade | T3 | RAVAGER | two | Nightfall Hunt | `EQ2_WEAPON_T3_RAVAGER` |
| `EQ2_PARTY_WEAPON_T3_HEXWEAVER` | Nightfall Hexweaver Wand | T3 | HEXWEAVER | one | Nightfall Hunt | `EQ2_WEAPON_T3_HEXWEAVER` |
| `EQ2_PARTY_WEAPON_T3_KNIFE_DANCER` | Nightfall Knife Dancer Blades | T3 | KNIFE_DANCER | dual | Nightfall Hunt | `EQ2_WEAPON_T3_KNIFE_DANCER` |
| `EQ2_PARTY_WEAPON_T3_DAWNKEEPER` | Nightfall Dawnkeeper Mace | T3 | DAWNKEEPER | one | Nightfall Hunt | `EQ2_WEAPON_T3_DAWNKEEPER` |
| `EQ2_PARTY_WEAPON_T3_STONECALLER` | Nightfall Stonecaller Staff | T3 | STONECALLER | two | Nightfall Hunt | `EQ2_WEAPON_T3_STONECALLER` |
| `EQ2_PARTY_WEAPON_T5_IRONWARDEN` | Unbound Oathbound Sword | T5 | IRONWARDEN | one | Broken Wards | `EQ2_WEAPON_T5_IRONWARDEN` |
| `EQ2_PARTY_WEAPON_T5_BASTION` | Unbound Citadel Shieldblade | T5 | BASTION | one | Broken Wards | `EQ2_WEAPON_T5_BASTION` |
| `EQ2_PARTY_WEAPON_T5_DREADGUARD` | Unbound Chained Scourge | T5 | DREADGUARD | two | Broken Wards | `EQ2_WEAPON_T5_DREADGUARD` |
| `EQ2_PARTY_WEAPON_T5_WAYFINDER` | Unbound Wayfinder Bow | T5 | WAYFINDER | two | Broken Wards | `EQ2_WEAPON_T5_WAYFINDER` |
| `EQ2_PARTY_WEAPON_T5_RAVAGER` | Unbound Ravager Greatblade | T5 | RAVAGER | two | Broken Wards | `EQ2_WEAPON_T5_RAVAGER` |
| `EQ2_PARTY_WEAPON_T5_HEXWEAVER` | Unbound Hexweaver Wand | T5 | HEXWEAVER | one | Broken Wards | `EQ2_WEAPON_T5_HEXWEAVER` |
| `EQ2_PARTY_WEAPON_T5_KNIFE_DANCER` | Unbound Knife Dancer Blades | T5 | KNIFE_DANCER | dual | Broken Wards | `EQ2_WEAPON_T5_KNIFE_DANCER` |
| `EQ2_PARTY_WEAPON_T5_DAWNKEEPER` | Unbound Dawnkeeper Mace | T5 | DAWNKEEPER | one | Broken Wards | `EQ2_WEAPON_T5_DAWNKEEPER` |
| `EQ2_PARTY_WEAPON_T5_STONECALLER` | Unbound Stonecaller Staff | T5 | STONECALLER | two | Broken Wards | `EQ2_WEAPON_T5_STONECALLER` |

### 1b. Set pieces (40): icon only

Files go in `apps/mobile/assets/equipment-v2/icons/`, 192x192 WebP. The T3 and T4 versions of a piece are the same design; make T4 the richer, more ornate version.

| File name (add `.webp`) | Item | Tier | Set | Slot | Story look | Fallback if the file is missing |
|---|---|---|---|---|---|---|
| `EQ2_PARTY_T3_WAYFARERS_PACT_BOOTS` | Wayfarer's Pact Boots | T3 | Wayfarer's Pact | boots | Broken Caravan | `EQ2_LAUNCH_T3_QUICKSTEP_BOOTS` |
| `EQ2_PARTY_T3_WAYFARERS_PACT_GLOVES` | Wayfarer's Pact Gloves | T3 | Wayfarer's Pact | gloves | Broken Caravan | `EQ2_LAUNCH_T3_QUICKSTEP_GLOVES` |
| `EQ2_PARTY_T3_WAYFARERS_PACT_CAPE` | Wayfarer's Pact Cloak | T3 | Wayfarer's Pact | cape | Broken Caravan | `EQ2_LAUNCH_T3_QUICKSTEP_CAPE` |
| `EQ2_PARTY_T3_SMUGGLERS_GUILE_RING` | Smuggler's Guile Ring | T3 | Smuggler's Guile | ring | Broken Caravan | `EQ2_LAUNCH_T3_ECHOHIDE_RING` |
| `EQ2_PARTY_T3_SMUGGLERS_GUILE_AMULET` | Smuggler's Guile Amulet | T3 | Smuggler's Guile | amulet | Broken Caravan | `EQ2_LAUNCH_T3_HORIZON_AMULET` |
| `EQ2_PARTY_T3_MOONFANG_PURSUIT_BOOTS` | Moonfang Pursuit Boots | T3 | Moonfang Pursuit | boots | Nightfall Hunt | `EQ2_LAUNCH_T3_VIGILHIDE_BOOTS` |
| `EQ2_PARTY_T3_MOONFANG_PURSUIT_GLOVES` | Moonfang Pursuit Gloves | T3 | Moonfang Pursuit | gloves | Nightfall Hunt | `EQ2_LAUNCH_T3_VIGILHIDE_GLOVES` |
| `EQ2_PARTY_T3_MOONFANG_PURSUIT_CAPE` | Moonfang Pursuit Pelt | T3 | Moonfang Pursuit | cape | Nightfall Hunt | `EQ2_LAUNCH_T3_BLACKSCRIPT_CAPE` |
| `EQ2_PARTY_T3_PREDATORS_MARK_RING` | Predator's Mark Ring | T3 | Predator's Mark | ring | Nightfall Hunt | `EQ2_LAUNCH_T3_BLOODSTEEL_RING` |
| `EQ2_PARTY_T3_PREDATORS_MARK_AMULET` | Predator's Mark Amulet | T3 | Predator's Mark | amulet | Nightfall Hunt | `EQ2_LAUNCH_T3_BLOODSTEEL_AMULET` |
| `EQ2_PARTY_T3_RUNEBOUND_VIGIL_BOOTS` | Runebound Vigil Boots | T3 | Runebound Vigil | boots | Broken Wards | `EQ2_LAUNCH_T3_ROOTSHIELD_BOOTS` |
| `EQ2_PARTY_T3_RUNEBOUND_VIGIL_GLOVES` | Runebound Vigil Gloves | T3 | Runebound Vigil | gloves | Broken Wards | `EQ2_LAUNCH_T3_STORMTHREAD_GLOVES` |
| `EQ2_PARTY_T3_RUNEBOUND_VIGIL_CAPE` | Runebound Vigil Mantle | T3 | Runebound Vigil | cape | Broken Wards | `EQ2_LAUNCH_T3_ROOTSHIELD_CAPE` |
| `EQ2_PARTY_T3_WARDENS_SEAL_RING` | Warden's Seal Ring | T3 | Warden's Seal | ring | Broken Wards | `EQ2_LAUNCH_T3_ROOTSHIELD_RING` |
| `EQ2_PARTY_T3_WARDENS_SEAL_AMULET` | Warden's Seal Amulet | T3 | Warden's Seal | amulet | Broken Wards | `EQ2_LAUNCH_T3_BREAKERFORGE_AMULET` |
| `EQ2_PARTY_T3_ECHOHEART_VESTMENT_BOOTS` | Echoheart Vestment Boots | T3 | Echoheart Vestment | boots | Lost Reliquary | `EQ2_LAUNCH_T3_STORMTHREAD_BOOTS` |
| `EQ2_PARTY_T3_ECHOHEART_VESTMENT_GLOVES` | Echoheart Vestment Gloves | T3 | Echoheart Vestment | gloves | Lost Reliquary | `EQ2_LAUNCH_T3_BRIGHTWEAVE_GLOVES` |
| `EQ2_PARTY_T3_ECHOHEART_VESTMENT_CAPE` | Echoheart Vestment Shroud | T3 | Echoheart Vestment | cape | Lost Reliquary | `EQ2_LAUNCH_T3_BRIGHTWEAVE_CAPE` |
| `EQ2_PARTY_T3_CURATORS_OATH_RING` | Curator's Oath Ring | T3 | Curator's Oath | ring | Lost Reliquary | `EQ2_LAUNCH_T3_HORIZON_RING` |
| `EQ2_PARTY_T3_CURATORS_OATH_AMULET` | Curator's Oath Amulet | T3 | Curator's Oath | amulet | Lost Reliquary | `EQ2_LAUNCH_T3_BRIGHTWEAVE_AMULET` |
| `EQ2_PARTY_T4_WAYFARERS_PACT_BOOTS` | Wayfarer's Pact Boots | T4 | Wayfarer's Pact | boots | Broken Caravan | `EQ2_LAUNCH_T4_QUICKSTEP_BOOTS` |
| `EQ2_PARTY_T4_WAYFARERS_PACT_GLOVES` | Wayfarer's Pact Gloves | T4 | Wayfarer's Pact | gloves | Broken Caravan | `EQ2_LAUNCH_T4_QUICKSTEP_GLOVES` |
| `EQ2_PARTY_T4_WAYFARERS_PACT_CAPE` | Wayfarer's Pact Cloak | T4 | Wayfarer's Pact | cape | Broken Caravan | `EQ2_LAUNCH_T4_QUICKSTEP_CAPE` |
| `EQ2_PARTY_T4_SMUGGLERS_GUILE_RING` | Smuggler's Guile Ring | T4 | Smuggler's Guile | ring | Broken Caravan | `EQ2_LAUNCH_T4_ECHOHIDE_RING` |
| `EQ2_PARTY_T4_SMUGGLERS_GUILE_AMULET` | Smuggler's Guile Amulet | T4 | Smuggler's Guile | amulet | Broken Caravan | `EQ2_LAUNCH_T4_HORIZON_AMULET` |
| `EQ2_PARTY_T4_MOONFANG_PURSUIT_BOOTS` | Moonfang Pursuit Boots | T4 | Moonfang Pursuit | boots | Nightfall Hunt | `EQ2_LAUNCH_T4_VIGILHIDE_BOOTS` |
| `EQ2_PARTY_T4_MOONFANG_PURSUIT_GLOVES` | Moonfang Pursuit Gloves | T4 | Moonfang Pursuit | gloves | Nightfall Hunt | `EQ2_LAUNCH_T4_VIGILHIDE_GLOVES` |
| `EQ2_PARTY_T4_MOONFANG_PURSUIT_CAPE` | Moonfang Pursuit Pelt | T4 | Moonfang Pursuit | cape | Nightfall Hunt | `EQ2_LAUNCH_T4_BLACKSCRIPT_CAPE` |
| `EQ2_PARTY_T4_PREDATORS_MARK_RING` | Predator's Mark Ring | T4 | Predator's Mark | ring | Nightfall Hunt | `EQ2_LAUNCH_T4_BLOODSTEEL_RING` |
| `EQ2_PARTY_T4_PREDATORS_MARK_AMULET` | Predator's Mark Amulet | T4 | Predator's Mark | amulet | Nightfall Hunt | `EQ2_LAUNCH_T4_BLOODSTEEL_AMULET` |
| `EQ2_PARTY_T4_RUNEBOUND_VIGIL_BOOTS` | Runebound Vigil Boots | T4 | Runebound Vigil | boots | Broken Wards | `EQ2_LAUNCH_T4_ROOTSHIELD_BOOTS` |
| `EQ2_PARTY_T4_RUNEBOUND_VIGIL_GLOVES` | Runebound Vigil Gloves | T4 | Runebound Vigil | gloves | Broken Wards | `EQ2_LAUNCH_T4_STORMTHREAD_GLOVES` |
| `EQ2_PARTY_T4_RUNEBOUND_VIGIL_CAPE` | Runebound Vigil Mantle | T4 | Runebound Vigil | cape | Broken Wards | `EQ2_LAUNCH_T4_ROOTSHIELD_CAPE` |
| `EQ2_PARTY_T4_WARDENS_SEAL_RING` | Warden's Seal Ring | T4 | Warden's Seal | ring | Broken Wards | `EQ2_LAUNCH_T4_ROOTSHIELD_RING` |
| `EQ2_PARTY_T4_WARDENS_SEAL_AMULET` | Warden's Seal Amulet | T4 | Warden's Seal | amulet | Broken Wards | `EQ2_LAUNCH_T4_BREAKERFORGE_AMULET` |
| `EQ2_PARTY_T4_ECHOHEART_VESTMENT_BOOTS` | Echoheart Vestment Boots | T4 | Echoheart Vestment | boots | Lost Reliquary | `EQ2_LAUNCH_T4_STORMTHREAD_BOOTS` |
| `EQ2_PARTY_T4_ECHOHEART_VESTMENT_GLOVES` | Echoheart Vestment Gloves | T4 | Echoheart Vestment | gloves | Lost Reliquary | `EQ2_LAUNCH_T4_BRIGHTWEAVE_GLOVES` |
| `EQ2_PARTY_T4_ECHOHEART_VESTMENT_CAPE` | Echoheart Vestment Shroud | T4 | Echoheart Vestment | cape | Lost Reliquary | `EQ2_LAUNCH_T4_BRIGHTWEAVE_CAPE` |
| `EQ2_PARTY_T4_CURATORS_OATH_RING` | Curator's Oath Ring | T4 | Curator's Oath | ring | Lost Reliquary | `EQ2_LAUNCH_T4_HORIZON_RING` |
| `EQ2_PARTY_T4_CURATORS_OATH_AMULET` | Curator's Oath Amulet | T4 | Curator's Oath | amulet | Lost Reliquary | `EQ2_LAUNCH_T4_BRIGHTWEAVE_AMULET` |

## 2. Sigil shop and currency

Each of these is one `require` line. To redraw one, replace the file in place.

| What | File to deliver | Size | Subject | Where it is wired |
|---|---|---|---|---|
| Party Sigil (currency) | `apps/mobile/assets/currency/party-sigil.webp` | 256x256 | A round wax-seal token stamped with four linked rings, one per story colour (amber, silver, teal, violet). Must read at 20px. | `partySigilArt` in `apps/mobile/src/theme/party-event-art.ts` |
| Roadbreaker Arms Chest (T2) | `apps/mobile/assets/reward-chests/PARTY_GEAR_CHEST_T2.webp` | 192x192 | Iron-banded wagon strongbox, lantern hung on the side. | `psigil_gear_chest_t2` in `party-event-art.ts` |
| Nightfall Spoils Chest (T3) | `apps/mobile/assets/reward-chests/PARTY_GEAR_CHEST_T3.webp` | 192x192 | Dark fur-wrapped hunter's trunk with moon-silver clasps. | `psigil_gear_chest_t3` |
| Reliquary Regalia Chest (T4) | `apps/mobile/assets/reward-chests/PARTY_GEAR_CHEST_T4.webp` | 192x192 | Gilded reliquary casket, violet crystal lock. | `psigil_gear_chest_t4` |
| Unbound Arms Chest (T5) | `apps/mobile/assets/reward-chests/PARTY_GEAR_CHEST_T5.webp` | 192x192 | Carved ward-stone coffer, teal runes glowing through cracks. The richest of the four. | `psigil_gear_chest_t5` |

## 3. Profile sets

Two matching frame and background pairs. Each pair should look like one design when worn together.
Follow the existing Dungeon Marks shop frames and backgrounds for layout and safe areas.

| What | File to deliver | Size | Subject |
|---|---|---|---|
| Caravan Lantern Frame | `apps/mobile/assets/profile-borders/party-broken-caravan-lantern-frame.webp` | 1024x576, transparent centre | Rope and brass frame with a lit lantern at each top corner. |
| Broken Caravan Road | `apps/mobile/assets/profile-backgrounds/party-broken-caravan-road.webp` | 320x180 | A trade road at dusk, an overturned wagon, lantern light on the dust. |
| Moonfang Frame | `apps/mobile/assets/profile-borders/party-nightfall-hunt-moonfang-frame.webp` | 1024x576, transparent centre | Dark antler and fang frame, a crescent moon at the top centre. |
| Nightfall Hunting Grounds | `apps/mobile/assets/profile-backgrounds/party-nightfall-hunt-hunting-grounds.webp` | 320x180 | Moonlit forest clearing, pale mist, distant eyes in the treeline. |

Where they are wired: `PARTY_EVENT_BORDER_ART` and `PARTY_EVENT_BACKGROUND_ART` in
`apps/mobile/src/theme/party-event-cosmetic-art.ts`, plus the shop tile lines
`psigil_caravan_border`, `psigil_caravan_background`, `psigil_nightfall_border` and
`psigil_nightfall_background` in `party-event-art.ts`.

## 4. Pets

Same three files per pet as the Dungeon Marks shop pets (see `apps/mobile/assets/dungeon-shop/pets/`).

| Pet | Id | Files to deliver | Subject |
|---|---|---|---|
| Lantern Pack Mule | `PARTY_PET_CARAVAN_001` | `apps/mobile/assets/party-events/pets/PARTY_PET_CARAVAN_001_Lantern_Pack_Mule.webp` (72x72), `pets/medium/` same name (256x256), `pets/portraits/` same name `.png` (512x512) | A small stubborn mule with oversized saddlebags and a lantern on a pole. |
| Moonfang Pup | `PARTY_PET_NIGHTFALL_001` | `apps/mobile/assets/party-events/pets/PARTY_PET_NIGHTFALL_001_Moonfang_Pup.webp` (72x72), `pets/medium/` (256x256), `pets/portraits/` `.png` (512x512) | A silver wolf pup with a crescent mark on its brow and one pale glowing eye. |

Where they are wired: `PARTY_EVENT_PET_ART` in `apps/mobile/src/theme/party-event-cosmetic-art.ts`,
plus `psigil_pet_pack_mule` and `psigil_pet_moon_pup` in `party-event-art.ts`.

## 5. Companion

| Companion | Id | File to deliver | Size | Subject |
|---|---|---|---|---|
| Runebound Wardling | `PARTY_COMPANION_WARDLING` | `apps/mobile/assets/party-events/companions/PARTY_COMPANION_WARDLING.webp` | 512x512 | A knee-high ward-stone golem, mossy, with a single teal rune for a face and a floating shard above each shoulder. Support role: it should look protective, not aggressive. |

Where it is wired: `PARTY_EVENT_COMPANION_ART` in `apps/mobile/src/theme/party-event-cosmetic-art.ts` and
`psigil_companion_wardling` in `party-event-art.ts`.

## 6. Finale bosses and story banners (still to draw)

### 6a. Finale boss portraits (4)

Shown on the boss card at the top of the finale replay, in a small square slot (about 52px on a
phone), so the face or silhouette must read at thumbnail size: head and shoulders, centred, strong
outline, no small detail. Same painterly storybook style as the dungeon enemy portraits in
`apps/mobile/assets/dungeon-enemies-v1/`. Today the slot shows a crop of the story banner, or the
Sigil for the two stories without a banner.

The portraits are named after the bosses as the app shows them. The server's combat data calls
the same four bosses by other names (for example "Roadbreaker Captain" for the Raider Warlord);
the names still have to be aligned, and the app's names are the ones players see.

| Boss | File to deliver | Size | Subject |
|---|---|---|---|
| The Raider Warlord | `apps/mobile/assets/party-events/bosses/party-boss-broken-caravan.webp` | 256x256 | A scarred raider captain in mismatched plundered armour, wagon-iron pauldron, a heavy cleaver over one shoulder, lantern light from below. |
| The Nightfall Beast | `apps/mobile/assets/party-events/bosses/party-boss-nightfall-hunt.webp` | 256x256 | A huge dark-furred predator, half wolf half stag, pale moonlit eyes, bone charms tangled in its antlers. |
| The Unbound | `apps/mobile/assets/party-events/bosses/party-boss-broken-wards.webp` | 256x256 | A figure of cracked ward stone coming apart, teal rune light pouring through the breaks, broken seals orbiting it. |
| The Reliquary Guardian | `apps/mobile/assets/party-events/bosses/party-boss-lost-reliquary.webp` | 256x256 | A tall tarnished-gold vault sentinel with a violet crystal where its face should be, filigree armour, dust falling from it. |

Lines to change: add one line per story to `FAMILY_BOSS` in
`apps/mobile/src/theme/party-event-art.ts`. Nothing else changes.

### 6b. Story banners (2 missing)

The Broken Caravan and The Nightfall Hunt have banners; these two do not and show a flat tinted
panel. The banner is used wide and low (event header, finale strip), so keep the subject in the
middle third and the top and bottom free of anything important. The two existing banners are the
stories' profile backgrounds (320x180 WebP in `apps/mobile/assets/profile-backgrounds/`); match
them for size, format and painting style exactly.

| Story | File to deliver | Subject | Line to change |
|---|---|---|---|
| The Broken Wards | `apps/mobile/assets/party-events/banners/party-broken-wards.webp` | A ring of standing ward stones at dusk, one split open and leaking teal light into the mist. | `FAMILY_BANNER` in `party-event-art.ts` |
| The Lost Reliquary | `apps/mobile/assets/party-events/banners/party-lost-reliquary.webp` | A vast vault door standing half open underground, violet light and drifting dust beyond it, tarnished gold reliefs on the frame. | `FAMILY_BANNER` in `party-event-art.ts` |

## 7. No art needed

- **Name colours** (Lantern Gold, Moonfang Silver, Wardlight Teal, Reliquary Violet, Finale Radiance) are drawn by the game from colour values.
- **Ranking titles** (Finale Champion, Finale Vanguard, Finale Contender, Heroic Conqueror) are text.
- **Ranking badge** reuses the existing Event Champion badge.
- **Finale fight effects** (slashes, bolts, arrows, impacts) reuse the game's existing combat effect sprites.
- **Party member portraits** in the finale use each player's own class portrait.
