# Normal animated collections — buyer fantasy redesign

Owner-approved direction, 1 December 2026. **Production brief and reserved design IDs only; not a live catalog.** This supersedes the earlier eight-scene art direction for the normal roster. Existing premium/Ascendant collections are out of scope.

## Roster

| Collection | Theme | Action | Priority | Fantasy | Tagline |
|---|---|---|---|---|---|
| Frostbound Chime | ice | Refine | 1 | Frost queen / winter knight | Rule the quiet of winter. |
| Tideborne Grace | water | Refine | 2 | Sea empress / tide corsair | Carry the grace of the sea. |
| Briarbound | nature | Refine | 2 | Verdant ranger / grove warden | Wear the living forest. |
| Amberglass Loop | fire | Refine | 2 | Phoenix duelist / flame vanguard | Rise from the embers. |
| Crimson Oath | crimson | Refine | 1 | Scarlet noble / rose knight | Beauty sworn in scarlet. |
| Nightreaver | shadow | New; supersedes gloamward | 1 | Shadow assassin / eclipse reaper | Become the shadow they fear. |
| Moonblossom Veil | sakura | New; supersedes stormforged | 1 | Blossom priestess / moon guardian | Bloom beneath the moon. |
| Sunforged Crown | radiance | New; supersedes clockwork | 2 | Holy paladin / royal champion | Stand crowned in light. |

## Art briefs

### Frostbound Chime
- Palette: #182E4D, #527EA6, #ACDCEF, #F0FBFF.
- Frame: Frostbound Chime Frame; effect: Winter Veil; scene: Frostglass Hollow.
- Portraits: Frost Oracle / Winter Warden. Different silhouettes with equal detail and matching bust scale; both selectable by every player.
- Silver-blue rails, faceted crystal corners; delicate crystalline snowfall, ice dust, moving specular glints; frozen ruined archways and moonlit peaks.

### Tideborne Grace
- Palette: #103D50, #248E99, #8FE4DB, #F3F4DD.
- Frame: Tideborne Pearlframe; effect: Tidal Reverie; scene: Pearlwater Grotto.
- Portraits: Pearl Siren / Tide Corsair. Different silhouettes with equal detail and matching bust scale; both selectable by every player.
- Curved silver sea-glass and pearl corners; clear drifting bubbles, caustic glints and seafoam; luminous coastal grotto and calm water.

### Briarbound
- Palette: #173B2A, #488454, #9DD681, #EFE2A0.
- Frame: Briarbound Verdant Frame; effect: Verdant Whispers; scene: Verdant Glade.
- Portraits: Verdant Ranger / Grove Warden. Different silhouettes with equal detail and matching bust scale; both selectable by every player.
- Carved wood and slender vines, asymmetric leaves; fluttering foliage and fireflies; mossy woodland ruins, light filtering through trees.

### Amberglass Loop
- Palette: #3E1B1A, #B84720, #FCA44B, #FFE3A0.
- Frame: Amberglass Loop Frame; effect: Ember Motes; scene: Emberglass Forge.
- Portraits: Ember Duelist / Phoenix Vanguard. Different silhouettes with equal detail and matching bust scale; both selectable by every player.
- Tempered dark metal and molten gold seams; rising embers, curling flame trails and rare sparks; ancient basalt forge.

### Crimson Oath
- Palette: #351528, #922D48, #DF7895, #E3D9D9.
- Frame: Crimson Oathguard; effect: Scarlet Reverence; scene: Scarlet Court.
- Portraits: Rose Duelist / Oathguard. Different silhouettes with equal detail and matching bust scale; both selectable by every player.
- Silver heraldic rails, sculpted rose and thorn details; deep red petals and ruby glints; regal gothic court and crimson banners.

### Nightreaver
- Palette: #161725, #3E315C, #7861AB, #C9C4E4.
- Frame: Eclipse Fang; effect: Ravenfall; scene: Eclipsed Keep.
- Portraits: Nightblade / Eclipse Reaper. Different silhouettes with equal detail and matching bust scale; both selectable by every player.
- Obsidian steel, thin blade-like corners and raven-wing motifs; black-violet feather silhouettes, translucent smoke ribbons, silver eclipse glints; ruined keep under a dark moon.

### Moonblossom Veil
- Palette: #352747, #C975A6, #F5B6CE, #F8E8CB.
- Frame: Moonpetal Garland; effect: Blossom Reverie; scene: Moonpetal Shrine.
- Portraits: Blossom Priestess / Moonveil Guardian. Different silhouettes with equal detail and matching bust scale; both selectable by every player.
- Slim pale-gold curved rails, five-petal flowers and crescent ornaments; layered pink sakura petals, curved drift and small moonlit sparkles; shrine courtyard with lanterns and blossom trees.

### Sunforged Crown
- Palette: #18314F, #A87932, #E7C36E, #FFF0C8.
- Frame: Crownspire Aegis; effect: Dawnward Radiance; scene: Crownspire Hall.
- Portraits: Sun Knight / Crown Champion. Different silhouettes with equal detail and matching bust scale; both selectable by every player.
- Polished gold and ivory heraldry, compact crown motifs and sapphire accents; restrained warm rays, dust and traveling metallic gleams; royal hall with stained-glass sunlight.

## Commercial and ownership contract

Every candidate is five independently equippable cosmetic pieces: frame, effect, two portraits, scene. Account-wide ownership; scene has **zero stats, buffs, CP, XP or speed modifiers**. Do not bind a portrait to character class or gender. No prices or purchase enablement in this pass. The audience/appeal descriptions are design hypotheses, not measured sales forecasts.

Keep existing IDs, SKUs, receipts, owned inventory and equipped visuals for Gloamward, Stormforged and Clockwork Covenant. New identities receive distinct new IDs. Do not map the old IDs onto new art or remove owned pieces. Proposed launch behavior: legacy collections retire from new merchandising only once replacements are fully ready; existing owners retain access. Any complementary grants of replacement sets need a separate explicit decision; no automatic replacement grant in this pass.

Retained collections keep their four established piece IDs even if presentation names change. Tideborne Grace is a display name candidate, not an identifier change. Matching scene IDs are new, unique and additive. Existing complete-set owners should receive matching no-buff scenes on release without additional payment; use idempotent canonical grants with server authorization and receipt compatibility. No grants based solely on tester status. Existing commerce validator intentionally requires four pieces; do not broaden it silently.

## Production order

1. Art direction and asset contracts (this pass).
2. Nightreaver and Moonblossom concept/asset review: wide and square scene, transparent frame, two distinct portrait busts, dedicated particle artwork and static reduced-motion samples.
3. Frostbound and Crimson visual benchmark against retained collection artwork.
4. Sunforged, Tideborne, Briarbound and Amberglass complete asset passes.
5. Native integration with responsive segmented frames and existing motion budget: no extra polling or clocks, bounded particles, invisible resets, reduce-motion and viewport gates.
6. Implement new canonical catalog, grant, equip, public-profile projection and safe legacy transition after art is accepted. Keep checkout disabled until product IDs, prices and receipt handling are independently approved.
7. Mobile visual acceptance at 104x72, 260x174, 340x205, and actual small/large phone density; inspect text contrast, both portraits, transparent frame aperture, every particle, independent mixing and no buffs. Validate before merge/release.

Each new asset requires provenance, exact hash, dimensions, transparency review and native integration. A concept collage is not a production asset. No dungeon, event or premium art may be repurposed as a new exclusive set scene.
