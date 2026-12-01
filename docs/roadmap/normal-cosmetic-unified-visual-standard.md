# Normal animated cosmetics — unified visual standard

Owner direction: make all eight normal animated collections feel uniform. Sunforged Crown Pass 10 is the restraint benchmark; Veilbreak is the artwork/detail benchmark. This document governs new and retained normal collections, not premium or Ascendant.

## Asset and composition targets
- Frame: 768×432 RGBA PNG, narrow metal/wood/crystal rails; no large hanging banners, bulky wings or oversized crowns. Keep existing segmented renderer contract; actual anchor registration is required.
- Frame alpha coverage target 12–15% at alpha >=128; review above 15%, rather than automatically clipping or dilating artwork. Fully transparent central rectangle x=[154,614), y=[86,346). Frame anchors and alignment must be tested at all native card sizes. Match 10–18 px typical rail thickness away from ornaments; isolated ornament details may be thicker but must stay clear of UI. Similar outer bounds and rail alignment across sets; no arbitrary stretching.
- Portraits: 1254×1254 master, 256×256 RGBA runtime; consistent head/bust framing, eye line, margins, edge treatment and detail. Preview at 64px and 96px. Distinct male/female presentation options independently selectable by everyone.
- Profile scene: 320×180; optional square variant 320×320; preserve source master. True pixel-art visual target, quiet readable middle, similar contrast and depth; no labels or frame baked in. No stat modifiers.
- Particles: 64×64 RGBA, eight-cell 512×64 strips where animated, each cell distinct, clean transparent gutters. 768×432 static overlay; no full-screen flashes or heavy center glow. Eight ornament anchors maximum, one existing shared clock, seven-track normal motion budget, reduced-motion fallback and viewport gating. Similar apparent brightness and density across themes, not identical shapes or motions.
- Five pieces per new candidate set (frame/effect/two portraits/scene), same account-wide ownership and independent equip UX; no new prices or grants in this design pass.
- Each collection gets its own palette, silhouette motif, and signature effect, but no normal collection should appear materially heavier or more elaborate than the others.

## Candidate measurement — current exports, 1 Dec 2026
Alpha coverage uses alpha >=128; rail medians use the middle sections away from central/corner motifs (horizontal x=26–39% of width; vertical y=27–39% of height, separate halves). These measurements are from external reviewed runtime ZIPs, not committed assets.
| Collection | Coverage | Top/bottom median px | Left/right median px | Center alpha max |
|---|---:|---:|---:|---:|
| Nightreaver | 12.44% | 12 / 12 | 15 / 16 | 0 |
| Moonblossom Veil | 13.53% | 11 / 11 | 24 / 26 | 0 |
| Sunforged Crown | 12.60% | 15 / 17 | 14 / 14 | 0 |

All six portraits are 256×256 RGBA. Portrait occupied area at alpha >=128 ranges from 63.7% to 71.4%; use as a screening measure only, not a substitute for checking eye line/head scale. All three frame coverage and central transparency checks meet targets. Moonblossom's side ornaments exceed the typical rail thickness target: review slimmer sides before art freeze; preserve approved blossoms and crescent identity. Sunforged bottom rail alignment should be reviewed with actual renderer, since source outer bounds differ. Do not silently modify previously approved artwork or update a pinned manifest.

## Acceptance
Compare all eight at identical sizes on neutral background and their matching scenes, then native 104×72, 260×174 and 340×205 plus 64/96px portrait previews. Confirm comparable legibility, no clipping, stable motion and no additional animation overhead. Do not certify visual parity with Veilbreak from dimensions alone. Existing ownership, receipts and premium sets remain untouched. Candidate art is not yet imported into the repository.
