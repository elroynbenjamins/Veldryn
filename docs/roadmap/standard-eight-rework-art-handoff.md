# Standard animated cosmetics: eight-set rework art handoff

Status: staged target definitions; no production activation or migration.

## Verified inventory
- Seven retained target thumbnails are present under apps/mobile/assets/profile-backgrounds/bg_<set_key>.webp (hyphens become underscores). The Amethyst Sanctum replacement background variants have been prepared separately for upload; Moonblossom Veil is superseded and must not be activated.
- The previous audit found no corresponding wide or square assets in apps/mobile/assets/card-backgrounds; the current standard scene art registry has no delivered entries. Amethyst Sanctum wide and square variants are prepared pending upload verification.
- Existing Frostbound, Amberglass, Briarbound, Tideborne and Crimson Oath frame, effect and two portrait identities stay unchanged.
- Nightreaver, Amethyst Sanctum and Sunforged Crown require complete native art bundles. Their IDs are reserved by profile-standard-rework.ts, not certified.
- Legacy Gloamward, Clockwork and Stormforged remain available to their current owners. Do not remove any premium or Luxe definition.

## Deliverables
For every target scene: recover the approved high-resolution source if available; otherwise recreate it against the approved thumbnail. Export 1672x941 wide and 1254x1254 square WebP, using intentional composition/crops and not thumbnail upscaling. Keep the existing 320x180 thumbnail until visual parity is accepted.

For each replacement, use the existing Tideborne and Crimson Oath standard renderer as a format reference:
- Transparent illustrated frame, 768x432 RGBA PNG, slim edges and clear center.
- Two independent borderless 256x256 RGBA profile portraits (female/male), readable at 64px.
- Three distinct 64x64 RGBA particle sprites and a 768x432 transparent static effect fallback.
- Manifest with exact dimensions, byte counts and SHA-256 hashes, 8 authored glow anchors and 5 authored motion tracks, 12-second glow clock, 10.8–13.2-second scene cycle. Verify restrained effects, clipping, seamless wrap and reduced-motion behavior.

Suggested motif direction (not final art approval): Nightreaver — dark silver, moonlit blades and wisps; Amethyst Sanctum — violet crystals, obsidian ornaments and floating refracted crystal fragments; Sunforged Crown — warm gold and restrained solar sparks. Match each approved background's actual palette; keep standard-tier motion budget.

## Owner acceptance and cutover
Production read-only audit found the owner account already has all four pieces of each retained set plus existing legacy preview entitlement. All three replacement sets still lack runtime assets and ownership. Keep account-wide grants as ordinary permanent ownership, not username allowlists or new tester-only flags. Once artwork, mobile/server catalogue and public projections are certified, use an authorized idempotent grant for the three new four-piece sets; their matching scene is derived from owning the frame. Verify both portrait choices, individual equip, full set equip including registered scene, reload, character switching and visibility to other viewers. Test a non-owner cannot discover/equip unowned animated sets. Preserve all prior ownership and current selections. Do not apply a grant for pending IDs or remove legacy grants.


## December 9 — uniform profile artwork correction

Amethyst Sanctum's three background variants were read back from main: 320x180, 1672x941 and 1254x1254, all lossless WebP. The new oval/ring frame candidate is rejected: it is not compatible with the full-profile frame geometry. Use Crimson Oath's actual rectangular oathguard.png as the frame format reference and profile-frame-layout.ts as the clipping contract. Do not stretch an oval into a rectangle. Build four edge-aligned straight rails, restrained corner ornaments, centered rail accents and an entirely transparent interior on 768x432. Check the existing segmented perimeter stencil at 104x72, 260x174, 340x205 and 480x270 before certification.

Profile icon audit: the first four animated sets use a 512x256 atlas with 128x128 cells, while Wave 2 uses separate 256x256 PNGs. Tideborne Siren has a visibly different dark backdrop and closer crop than Crimson Justicar. Existing starter Hooded Ranger and Frostfall Maiden provide a more coherent illustrated head-and-shoulders style. SocialIdentity currently scales three starter portraits by 1.20–1.24 but ProfileIcon does not use this calibration; audit across both renderers.

Proposed unified human portrait standard: grounded illustrated fantasy, crisp contours with restrained painterly shading, consistent three-quarter bust framing, comparable face and eye scale, full head/hood and shoulders, roughly 4–6% top/side breathing room, transparent background and no separate border, no scene or typography. Author at high resolution, deliver 512x512 lossless WebP where supported (or RGBA PNG for the existing native Wave 2 bundle until coordinated migration), preserve every cosmetic ID. Compare at 44, 64, 96 and 128 logical px in actual wardrobe, public showcase, chat, guild and dungeon UI. Keep existing creature, emblem and object identities, normalize them to the same canvas and visual weight without turning them into human portraits. Premium distinction should come from design and animated showcase features rather than mismatched portrait resolution or cropping. Start by matching the Amethyst pair to the starter/event reference, then audit all older families; regenerate only inconsistent art, do not upscale the 128px atlas as a substitute for true source quality. No new art approved for runtime by this note; no grants, flag changes or player selection resets.
