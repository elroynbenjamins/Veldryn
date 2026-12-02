# Ultra Luxe pet atlas review — 27 November 2026

All six actual bundled WebP atlases were visually inspected on the animation-quality branch. The current sprite poses differ only slightly at atlas scale, especially dragon, fox and wolf. Existing atlases are not accepted as meeting the new premium artwork bar. The runtime body reactions and posture accents are an incremental improvement only.

| Pet | Actual atlas | Artwork required for next pass |
| --- | --- | --- |
| Vharaxis | 768×720, 36 cells of 128×120 | Distinct folded-to-raised wing silhouettes, head lift/jaw and tail-tip motion; grounded feet, no full-body rubber stretching. |
| Aetherion | 896×954, 48 cells of 112×159 | Celestial **stag**, not winged angel: head turn, antler light, flowing mane/tail; preserve platform and silhouette. |
| Nhal'Zuun | 672×768, 36 cells of 112×128 | Curved fin and tail undulation, head movement, visible water flow; no rigid translation as substitute. |
| Aeon | 672×768, 36 cells of 112×128 | Distinct mane/ethereal tail and localized shard motion; hover remains independent of pose. |
| Sakura Spirit Fox | 768×768, 36 cells of 128×128 | Tail sweep, ear turn, blink and subtle head tilt; paws stay anchored. |
| Stormforged Direwolf | 768×768, 36 cells of 128×128 | Neck and head raise, ear rotation, chest breathing and tail/coat movement; paws stay anchored. |

## Artwork acceptance
- Begin with Vharaxis, then Aetherion, Nhal'Zuun, Aeon, fox and wolf individually. Approve representative pose keyframes first, then interpolate and inspect the whole loop at actual 74–99 design-pixel showcase size. Preserve the current artwork style, colors, identity, pose direction and transparent background.
- Keep current atlas cell dimensions, count and 12 fps target unless a reviewed format change is necessary. A frame's silhouette and alpha edges must fit its cell, with no neighboring pixels, seam jump, clipped antlers/wings or moving baked ground. Validate the first/last transition and the frame-to-frame motion at native scale. Use static fallback when reduced motion is enabled.
- Independently inspect animated body parts, ambient effects, tap reaction and signature. Do not count simple whole-image lifting or opacity as completion of the authored local pose requirement.
- No new live artwork, asset mapping or grants in this pass. New atlas candidates require actual asset generation, alpha/silhouette checks, file-size review, side-by-side in-game recordings and owner acceptance before release.

## Runtime pass
Celestial, Draconic, Abyssal and Paradox now have bounded matching-pet body movement on the existing tap reaction value, in addition to their localized light response. Sakura and Stormforged have distinct posture accents on their parent clock and an earlier signature accent. All preserve the existing static fallback and no additional ambient loop. These changes do not replace the required art pass.

## November 29 review candidate pass
- Vharaxis exact-head CI run 46116638107 passed: 36 unique decoded frames, 996 vs 719 peak changed native pixels (+38.5%), zero loop seam pixels, 325302 vs 305028 bytes (+6.6%). No asset acceptance or replacement yet. [Comparison artifacts](https://github.com/elroynbenjamins/Veldryn/actions/runs/46116638107).
- Aetherion: distinct local head/crown/mane/tail envelopes on the existing 48-frame 112×159-cell contract. Generate from original stag artwork with fixed lower cell/platform, field Jacobian guard, alpha padding, 70×99 native box comparison, seam and compressed-size gates. New review-only script/workflow; no asset mapping changes. This is a local deformation prototype, not a fully redrawn pose atlas. Exact CI and visual acceptance pending.

## November 29 second candidate pass
- Aetherion first run 46254506880 failed the exact pre-encode stationary pixel comparison. Copy the protected lower region from the unchanged candidate base after warping, rather than passing identity coordinates through bicubic RGBA interpolation. Keep the exact check, displacement/Jacobian/alpha/visibility/size/seam gates. New result pending; this does not prove root cause or visual acceptance.
- Nhal'Zuun and Aeon original atlas orientation inspected. Add separate review generators: Abyssal head/dorsal fins/coil/tail follow-through; Paradox head/mane/ethereal tail/lower wisps. Both preserve 36 frames, 112×128 cells and 12 fps; validate at the actual 76×86 showcase box. Separate matrix jobs retain comparison loops, keyframes and reports even if a preliminary gate fails. No live asset replacement, grants or deployment. Local deformation prototypes only; actual rendered visual acceptance remains required.

## November 29 third candidate pass
- Corrected Aetherion run 46255320064 passed: 47 distinct decoded frames, 920 vs 598 peak native changed pixels, zero seam pixels, 417058 vs 379896 bytes (9.8% increase), minimum sampled Jacobian .2375.
- Abyssal and Paradox run 46255320122: motion and seam metrics improved (1803 vs 477 and 1496 vs 806 native changed pixels; zero seam pixels each), but exceeded 10% compressed budget (260988 vs 224176 and 242648 vs 214792 bytes). Extend WebP quality search to 80, retaining the size gate and decoded alpha/motion/seam gates. Lower quality requires explicit visual review; no size waiver.
- Sakura fox and Stormforged direwolf: original atlases inspected. Add separate local deformation prototypes (fox tail plume, ear perk, head tilt/chest; wolf alert head lift, ear, chest breathing and tail), preserve 36×128×128 cells at 12 FPS and actual 74×76 stage box. Protected lower paw zone copied from candidate base; exact pre-encode check retained. No anatomical redraw, blink artwork, electrical overlay artwork, live registry or entitlement changes. Dedicated matrix CI generates and validates comparison artifacts; pending actual results and native QA.

## November 29 fourth pass: all candidates technically green; distinct effect choreography
- Exact head 95bc00ec37c2127a7db46e6125f016a720285d69: all six sprite candidate jobs passed. Peak native changed pixels old→candidate: Vharaxis 719→996, Aetherion 598→920, Nhal'Zuun 477→1796, Aeon 806→1509, fox 243→1070, wolf 167→1079. All seam counts zero, all under +10% compressed size. Aetherion has 47 unique frames, the others 36. No device visual acceptance or artwork registration.
- Reuse existing themed sprite textures and native clocks: Celestial and Draconic pet-side orbits counter-rotate at different cadences; Abyssal currents follow broad closed circuits and pulse/scale; Paradox shards travel angular folding routes with rotation; Sakura petals visibly descend and tumble while Stormforged motes rise in a zigzag. No new nodes, textures, timers, entitlements, or live atlas changes. Existing signature accents and static badges remain. Independent equivalent geometry checks: 9204 interpolation samples; exact CI and Android visual acceptance pending. These are choreography changes, not newly authored decorative sprites.

## November 29 fifth pass: decorative sprite artwork candidates
- Previous head 4460a4e1dca57ac125126a3ea1f63d74d274ea67: all nine applicable workflows green, AAB parity skipped. Created six original transparent 32×32 RGBA candidate sprites: star, flame, bubble/current, temporal crystal, curled petal, lightning bolt. Deterministic layered polygon art with antialiased edges and limited glow; no existing asset replaced. Stored under docs/art-review/premium-decorative-sprites-v2 with enlarged and 16/12/8-pixel samples in comparison.png, reproducible generator in tools. Geometry/alpha measurements: [{"name":"celestial","opaque":210,"fullyTransparent":424},{"name":"draconic","opaque":320,"fullyTransparent":429},{"name":"abyssal","opaque":397,"fullyTransparent":432},{"name":"paradox","opaque":396,"fullyTransparent":411},{"name":"sakura","opaque":390,"fullyTransparent":427},{"name":"stormforged","opaque":208,"fullyTransparent":421}]. Review-only; not wired into the live or draft native scene until visual acceptance. These are stylized raster candidates, not hand-painted production approval. Native visual and performance verification remain outstanding.
