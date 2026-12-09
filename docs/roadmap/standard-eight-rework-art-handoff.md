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
