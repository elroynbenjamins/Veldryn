# World Boss chat emotes: art brief for Codex (V112)

Paste everything below the line into Codex. It is self-contained.

---

You are producing game art for **Veldryn**, a pixel-art idle RPG (React Native / Expo). Generate the three image files listed below and save each at the exact path, size and format given. Each path already holds a plain coloured stand-in disc: overwrite it. Do not edit any code. Do not rename, move or delete any other file.

These are **chat emotes**: small stickers players send in chat. They replace the three World Boss profile portraits from the earlier brief (`world-boss-art-brief-codex-v112.md`, section B), which are no longer used. One emote per World Boss, sold in that boss's World Sigil Shop collection.

## Format (all three files)

| Property | Value |
| --- | --- |
| Size | 128×128 px |
| Format | PNG, 8-bit RGBA, transparent background |
| Weight | about 20–30 KB, like the siblings |
| Siblings to match | `src/features/chat-pilot/assets/emotes/pet_set_a_01.png` and `male_01.png` (64 files in that folder, all 128×128 PNG) |

All paths are relative to `apps/mobile/`.

## Style rules

- Veldryn pixel art, the same look as the existing emotes: chunky readable shapes, dark outline, clean pixel clusters, hard edges, no blur, no airbrushed gradients.
- The emote must read at **32 px** in a chat line. One subject, one expression, one clear idea. Test it scaled down before saving.
- Subject centred, filling about 85% of the canvas, with 4–6 px of transparent margin on every side.
- Exaggerated, slightly comic expression. These are reactions, not portraits.
- No text, letters, numbers, speech bubbles, UI frames, borders, watermarks or signatures.
- Fully transparent background. No shadow or glow baked outside the subject.
- Lighting from the top-left, like the siblings.
- The adventurer in emotes 1 and 3 is the generic adventurer of the `male_*` / `female_*` emotes: same head proportions, skin and outline weight. Open `male_01.png` first and match it.

## The three emotes

| File | Boss | Name | What it shows | Meaning in chat | Palette |
| --- | --- | --- | --- | --- | --- |
| `assets/world-bosses/emotes/emote_rooted.png` | Hollowroot | Rooted | The adventurer, head and shoulders, wrapped to the chin in thick tangled roots with a few moss tufts and one small amber spark. Arms pinned; the adventurer gives a resigned shrug with eyebrows and a flat mouth, eyes glancing sideways. | "I'm stuck", waiting, AFK | forest green `#365746`, bark `#6A5643`, amber `#F3B45C` |
| `assets/world-bosses/emotes/emote_sunforged_flex.png` | Solbrand | Sunforged Flex | Solbrand, the plated desert wyrm titan, bust view, flexing one armoured arm so the plates bulge and the ember seams between them glow. Smug half-lidded eyes, a small confident grin on the obsidian jaws, two or three sparks flying off the bicep. | Big hit, "let's go", showing off | rust `#B65F38`, sand `#D9AA68`, obsidian `#352F35`, ember `#F3A147` |
| `assets/world-bosses/emotes/emote_frozen_tears.png` | Rimewarden | Frozen Tears | The adventurer, head and shoulders, crying hard: wide wobbling mouth, big watery eyes. The tears freeze as they fall into two long icicles hanging from the cheeks; a little frost on the hair and a blue tint on the nose. | Sad, "we wiped", unlucky drop | ice cyan `#7AC9E2`, steel blue `#496A91`, night navy `#253B58`, cold white |

For reference, the bosses themselves are at `assets/world-bosses/<hollowroot|sunscar|frostmarch>/master.webp`. Solbrand in emote 2 must be recognisably that creature. The roots in emote 1 and the ice in emote 3 should use the same materials and colours as their boss.

## Checks before you finish

1. Each file is exactly 128×128, PNG, RGBA, with a fully transparent background (corner pixels alpha 0).
2. Each file is at the exact path in the table and no other file changed.
3. At 32 px each emote is still readable and the three are clearly different from each other.
4. Side by side with `pet_set_a_01.png` and `male_01.png`, the outline weight, level of detail and canvas fill match.

Report the three file paths with their pixel size and byte size when done.
