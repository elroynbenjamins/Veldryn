# Region profile background delivery

Source brief: `C:\src\vd\docs\roadmap\region-profile-background-art-brief.md`.

All 16 scenes have the four requested exports: wide (`1421×800` WebP), square (`1254×1254` WebP), portrait (`800×1421` WebP), and lossless thumbnail (`320×180` WebP). Files use the brief's slugs under `apps/mobile/assets/card-backgrounds/` and `apps/mobile/assets/profile-backgrounds/`.

Each square and portrait was generated as a separate composition using its wide scene as a visual reference. The four base IDs remain unchanged. All 16 scenes are registered in `theme/card-background-assets.ts`, `theme/profile-background-assets.ts`, and `core/profile-unlocks.ts`.

The Grand Storehouse wardrobe tile also has its own lossless `320×180` thumbnail, `bg_grand_storehouse.webp`, exported from its existing wide art.

Generation prompt set: use the per-scene subject in the source brief, matched to the wide reference. Rebuild the scene for each aspect ratio. Keep the left 40% calm and darker, bottom 20% low in detail, outer 6% clear of key detail, and the focal point right of centre. Finish with the brief's painterly high-fantasy suffix, using its square or portrait replacement as appropriate.
