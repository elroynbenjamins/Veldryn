# Veldryn profile icon art standard — Frostfall reference

Owner direction, 2026-12-09: use the existing Frostfall 2026 icons as the visual baseline for the entire profile icon catalogue. Do not regenerate, reframe, recolor, upscale or re-encode those three originals.

## Protected reference assets

| Registry ID | Runtime asset | Use |
| --- | --- | --- |
| event:frostfall-2026-maiden | frostfall-2026-maiden.webp | Female human bust, facial proportions, cloth and hair shading |
| event:frostfall-2026-adventurer | frostfall-2026-adventurer.webp | Male human bust, facial proportions, metal and cloth shading |
| event:frostfall-2026-snowbell | frostfall-2026-snowman.webp | Non-human silhouette and optical weight |

All three are under `apps/mobile/assets/profile-icons-v1/`. The review tool checks their existing Git blob hashes and copies the original files unchanged to its references directory, never to its replacement candidates. Hooded Ranger is a secondary reference and a provisional keep; it is not a locked reference. The Frostfall design language takes precedence over older art prompts.

## Art standard

- Author independent high-resolution artwork; deliver 512 × 512 square transparent lossless WebP (or RGBA PNG where an existing renderer requires it until coordinated migration). No baked frame, backdrop, typography, watermark, floor or backdrop glow.
- Grounded fantasy illustration in the Frostfall style: detailed but readable, restrained painterly shading, subtle crisp pixel-like contours, warm directional highlights, believable materials. Avoid coarse pixel clusters, glossy plastic, photo-real rendering, flat vector styling and blurred gradients.
- Human portraits: close head-and-shoulders three-quarter bust, complete head/hat, natural facial proportions, comparable head/face scale and eye-line; keep strong readable silhouettes. Use the actual Frostfall originals side by side for framing; approximately 2–6% breathing room for important edges, allowing an intentional lower bust crop. Do not mechanically force all subjects to one bounding box.
- Objects and class/guild emblems: retain identity, shape, palette and recognizable motifs; match optical weight, material quality and readability. Keep the existing class-emblem designs as symbols, not human portraits.
- Premium/Luxe icons meet the identical technical and stylistic floor. Richer materials and motifs are appropriate; premium distinction also comes from separate showcase effects, not oversized heads or a different art style.
- Compare on dark UI at 32, 44, 64, 96 and 160px; verify both ProfileIcon and SocialIdentity, wardrobe, chat, guild roster, dungeon party, player inspection and showcase. Do not double-scale normalized assets via legacy per-icon zoom.

## Current registry inventory (46 entries)

| Group | Count | Initial disposition |
| --- | ---: | --- |
| Frostfall event | 3 | Locked; no changes |
| Starter portraits | 9 | Review; Hooded Ranger provisional keep; Dune Warden, Gilded Duelist and Runic Scholar framing priority |
| Class emblems | 9 | Preserve designs; review optical weight and edge clearance |
| Standard animated atlas | 8 | Recover high-resolution masters or redraw retained portraits; 128px cells are insufficient |
| Wave-two animated | 8 | Review/redraw retained portraits; Tideborne Siren backdrop/crop is a known mismatch |
| Other events | 3 | Review; preserve Spirit Lantern and Veilbreak identities |
| Dungeon | 3 | Detail and style review |
| Guild | 1 | Stormwatch Crest low-resolution; recover or redraw |
| Ascendant symbols | 2 | Recover or redraw dedicated high-resolution profile masters |

This is a registry count, not a count of approved redraws. The review tool inventories both existing asset maps and atlas cells; new independent registries must be added explicitly. No upscaled candidate constitutes a visual approval.

## Animated set coordination

PR #2432 stages five retained normal sets (Frostbound, Amberglass, Briarbound, Tideborne, Crimson Oath) and three new normal sets (Nightreaver, Amethyst Sanctum, Sunforged Crown). The ten retained portraits keep existing IDs; the six new candidate portraits must follow this standard from the start. Deliver two independent 512px portraits per new set, not a low-resolution atlas.

Gloamward, Clockwork and normal Stormforged account for six legacy portraits; defer costly redraws until their ownership-preserving cutover is decided. Do not remove the legacy artwork, IDs or grants. Normal Stormforged is distinct from the Luxe collection. Coordinate any Luxe additions with their separately approved catalogue; no premium grant, pet or ownership change is part of this art pass.

## Rollout

1. Inspect protected references and full registry contact sheets, assign keep / reframe / recover / redraw / legacy-defer per ID. Check small-size readability and genuine alpha, not only silhouette measurements.
2. First new pair: Amethyst Sanctum female/male, using Frostfall references with an amethyst/obsidian theme, without hats or winter clothing. Then handle retained low-resolution animated portraits and inconsistent starters; use small batches for approval.
3. Recover or redraw weak dungeon, guild and Ascendant sources; retain existing icon identities. New Nightreaver and Sunforged pairs use the same style.
4. Only after visual approval, integrate individual assets and resolve atlas precedence and old compact avatar zoom in a separately tested runtime change. Preserve selections, unlock requirements, ownership, database IDs, release flags and public visibility.
5. Check native screenshots at compact and showcase sizes, alpha and bundle sizes, existing selection and public projection; ship only approved art.

Profile borders (including the separate rectangular Amethyst frame), pets, backgrounds, navigation glyphs, and badges are outside this profile-icon workstream. No runtime file or release switch is changed by the review workflow.

Owner direction: creature, monster, boss, pet and companion-derived profile icons are retired, including the legacy Fallen Knight reward. Do not generate replacement art for them. Actual gameplay entities and standalone festival mascots (including Frostfall Snowbell) are unaffected.

## 2.0.1 approved portrait integration

The owner-approved 40-portrait package is imported byte-for-byte; see `apps/mobile/art-review/manifest.json` for source and runtime paths, IDs, SHA-256 and Git blob hashes. Nine starter portraits, three dungeon portraits, two Veilbreak portraits, 16 normal-set portraits, eight Luxe portraits and two Guildmasters. The three Frostfall references and class emblems are unchanged. Existing male Guildmaster buyers keep `guild:stormwatch-crest`; the female is a separate server-authoritative Level 4 / 1,000-token purchase. Spirit Lantern joins the retired avatar IDs. Legacy Gloamward, Clockwork and normal Stormforged artwork/ownership must survive until the separate normal-set cutover. No automatic production grants. Register and stage SQL drafts before enabling new server-backed entitlements.
