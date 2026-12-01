# Nightreaver and Moonblossom — Pass 7 integration handoff

The four standalone portrait masters are complete as art candidates. The reviewed runtime-only archive is **veldryn_normal_runtime_candidate.zip** (44 hashed runtime files plus manifest, approximately 1.7 MB). The full review archive includes original masters and previews; do not bundle that archive into the mobile app.

Validated externally: frame 768×432 RGBA with transparent center, profile backgrounds 320×180 and 320×320 WebP, four portraits 256×256 RGBA derived from 1254×1254 masters, seven 64×64 effect sprites, 23 strips of eight distinct 64×64 cells (512×64), two 768×432 static effect overlays, 16 ornament anchors clipped to actual frame pixels. The two approved frames and backgrounds remain byte-identical to Pass 6.

## Exact binary handoff
Supply the runtime ZIP from the review conversation. From repository root:
```sh
python3 scripts/import-normal-fantasy-candidate.py /path/to/veldryn_normal_runtime_candidate.zip --verify-only
python3 scripts/import-normal-fantasy-candidate.py /path/to/veldryn_normal_runtime_candidate.zip
```
The importer pins the manifest SHA-256, checks every binary and stages only a new inactive directory. It does not import masters, GIFs or concept boards. Do not mark the asset directory as present until the command has run successfully and the binaries are committed.

## Native integration gates (not complete)
- Register distinct new artwork IDs; never repurpose Gloamward or Stormforged ownership IDs.
- Match the current segmented frame aperture and use each ornament layout's source rect. Animate the eight-frame atlas from the existing native clock; bound animated ornament and particle counts, use held cells, stop on inactive/reduced motion, preserve static fallback.
- Independently equip frame, effect, portrait or background. Scene grants are account-wide and have zero stat modifiers. Existing entitlements and receipts must remain valid; no checkout/release flag change before review.
- Confirm public-profile projection and server authorization for candidate IDs. Keep this art out of released registries until actual device acceptance.
- Inspect 104×72, 260×174 and 340×205 scenes, 64px icons, small and large phone rendering. Veilbreak quality is a visual target, not a certified in-game match.

This commit is a staging tool and handoff only. The binary archive is still external; no native integration or release has taken place.
