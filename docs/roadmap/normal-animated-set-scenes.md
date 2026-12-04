# Normal animated collection scenes (design candidate)

Status: artwork and entitlement integration are not released. Do not expose placeholder scenes or grant ownership from this document.

| Collection | Proposed scene ID | Scene name | Art direction |
|---|---|---|---|
| Gloamward | cosmetic:gloamward:scene | Lantern Observatory | Violet crystal observatory, dim stone arches, lanternlight |
| Frostbound Chime | cosmetic:frostbound:scene | Frostglass Hollow | Snow-covered ruins, glacial blue light, distant peaks |
| Amberglass Loop | cosmetic:amberglass:scene | Emberglass Forge | Amber furnace glow, dark basalt and golden reflections |
| Briarbound | cosmetic:briarbound:scene | Verdant Glade | Moss-covered stone, layered woodland and fireflies |
| Tideborne | cosmetic:tideborne:scene | Pearlwater Grotto | Sea-glass cavern, pale turquoise light and calm water |
| Clockwork Covenant | cosmetic:clockwork:scene | Aether Workshop | Brass machinery, clockwork arches and mint-aether lights |
| Stormforged | cosmetic:stormforged:scene | Thunderwatch Spire | High mountain citadel, steel-blue storm horizon |
| Crimson Oath | cosmetic:crimson-oath:scene | Scarlet Court | Crimson banners, silver stone and dim rose light |

## Release requirements
- Commission eight unique backgrounds; preserve readable middle area and provide responsive wide/square crops. No reuse of dungeon, event or premium reward art.
- Cosmetic-only: no speed, XP, CP, gathering, combat or other stat modifier; no full-set stat bonus. Separate scene/effect slots; independent equip and unequip.
- Account-wide ownership. Existing owners of all four exact normal collection pieces should receive the matching scene without a purchase; partial ownership or tester access alone is insufficient. New full-set grants should be idempotent and preserve previous receipts. Wave 2 remains ownership-only until its store policy changes.
- Implement canonical entitlement/command validation first, then wardrobe classification, public-profile projection, scene asset registration, and commerce/admin grant/backfill. Current commerce definitions explicitly require four grants: do not silently expand that invariant without migration and tests.
- Validate account ownership across characters, partial ownership denial, independent equip, public read-only projection, no changes to premium or exclusive rewards, no stats, compact screens and reduced-motion behavior.
- No production backfill, asset registration, or entitlement changes in the effect-only PR.
