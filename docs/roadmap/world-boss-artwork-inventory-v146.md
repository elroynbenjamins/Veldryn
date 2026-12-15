# World Boss 2.2 artwork inventory V146

Source inspection at branch commit `8d93ffca18abcf15341fd65728f7382ba41f9269`: the hidden WB64 catalogue
contains 30 pieces, ten per set. The accepted Equipment 2.0 runtime artwork
manifest has 20 corresponding registered IDs. These have now been mapped
to the WB64 identity in the gathering collection preview. The mapping does
not change reward IDs, item stats, acquisition or combat equipment rules.

| Set | Skill | Registered icon mappings | Remaining verification |
| --- | --- | --- | --- |
| Rootbound Harvester | Woodcutting | 10/10 | Render and master-art QA |
| Sunforged Prospector | Mining | 10/10 | Render and master-art QA |
| Rimebound Angler | Fishing | 0/10 | Find accepted masters or commission missing icons; register exact IDs |
| Hollowroot, Solbrand, Rimewarden | Bosses | Dedicated portrait/sprite not certified | 3 bespoke boss visuals; existing region backdrops are already used |
| Heartwood Sanctuary, Scorched Dominion, Frozen Citadel | Premium cosmetic sets | Not certified | 12 exact wardrobe pieces (icon, border, background, pet); confirm ownership and equip support |
| Boss caches and currencies | Reward/shop | Not fully audited | Reuse existing accepted art where semantically identical; confirm distinct premium/sigil icon |

All gathering slots: helmet, chest, gloves, legs, boots, weapon, offhand,
cape, amulet, ring. Canonical item IDs are `WB64_<SET>_<SLOT>`, while
staged art uses `EQ2_WORLDBOSS_<SKILL>_<SET>_<SLOT>`.

The fishing IDs are a proposed naming mapping, not evidence that the files
exist. Search of the exact branch manifest found no Rimebound Angler
registrations. Before commissioning more, check main and any approved
asset branches for existing masters. No image bytes or render tests were
inspected in this pass. Keep missing art as a glyph in developer preview;
do not allow premium purchases on placeholder artwork. All release flags
remain off.

## V147 follow-up

Main and feature branch share identical artwork manifest and staged identity blobs, with no fishing registrations. Found all three exact World Boss cache registrations in `apps/mobile/src/theme/regional-chest-art.ts`; authenticated raid chest rows now use these plus registered resource icons in receipts. No new images commissioned or rendered. Currency artwork and dedicated boss/cosmetic registrations remain outstanding.
