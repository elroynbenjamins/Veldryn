# Region profile background delivery

Source brief: `C:\src\vd\docs\roadmap\region-profile-background-art-brief.md`.

All 16 wide scenes (`1421×800` WebP) and lossless thumbnails (`320×180` WebP) are exported under `apps/mobile/assets/card-backgrounds/` and `apps/mobile/assets/profile-backgrounds/` using the brief's slugs. The four base backgrounds and `old-mines-lanternlight` also have separately generated square (`1254×1254`) and portrait (`800×1421`) compositions and are registered in the profile assets.

The image generation quota was reached before the other variants could be generated. These remain unregistered until each has a square and portrait composition:

| Scene | Missing compositions |
|---|---|
| `greenfields-morning` | square |
| `saffron-gate-caravan` | portrait |
| `scorchwind-glasssands` | square, portrait |
| `mirage-basin-reflections` | square, portrait |
| `tyrants-crown-ruins` | square, portrait |
| `thawgate-bastion` | square, portrait |
| `whitepine-reach` | square, portrait |
| `shiverlake-ice` | square, portrait |
| `wyrmspine-peak` | square, portrait |
| `ashlands-crucible` | square, portrait |
| `veillands-threshold` | square, portrait |

For each pending variant, use its existing wide WebP as a visual reference, preserve the subject from the source brief, and make a new composition for the target aspect ratio rather than cropping. The generation prompt suffix is the one in the source brief, with its square or portrait replacement. Keep the left 40% calm and darker, bottom 20% low in detail, outer 6% clear of key detail, and a focal point to the right of centre.

Once the art is complete, register each scene in `theme/card-background-assets.ts` and `theme/profile-background-assets.ts`, then add its zone level to `core/profile-unlocks.ts`.
