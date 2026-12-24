# Veldryn — 2.0 class skill icon art standard

**Status:** authoring/QA contract only. No art is generated, no release flag is
enabled, and no gameplay value is defined by this document.

**Scope:** the 54 active skills and 18 level-50 capstones of the nine 2.0
classes — 72 marks in total. Discipline icons
(`assets/class-skill-icons-v1`, Guardcraft, Warding, Might, …) are a separate,
already-complete set and are **not** covered here. Passive tree nodes draw their
own shapes in `PassiveTreeV2Modal` and are also out of scope.

**Source of truth:** [`skill-icons-2-0-generation-queue.json`](skill-icons-2-0-generation-queue.json)
— 72 entries with the exact filename, class, accent colour, effect shape,
variant list and per-skill art direction. Regenerate it rather than editing
names by hand; skill identity comes from
`apps/mobile/src/content/skills-v2-preview.ts` and
`apps/mobile/src/content/skill-effects-v2.ts`, never from this document.

## Current state

Every one of the 72 names renders today as a procedurally drawn mark
(`SkillIconV2`), built from the same effect-shape and class-colour vocabulary
the combat animations use. That is a floor, not the target. Painted art
replaces it **per file**: `SkillIconV2` prefers a registered image and falls
back to the drawn mark for anything not yet painted, so the set can land one
icon at a time and no screen is ever left without one.

## Technical lock: `veldryn-skill-icon-v1`

| Property | Rule |
| --- | --- |
| Canvas | **128 × 128**, as in the delivered set of 72 painted icons |
| Format | WebP, at most 16 KB |
| Directory | `apps/mobile/assets/class-skill-icons-v3` |
| Filename | snake_case of the skill name — `Rune Challenge` → `rune_challenge.webp` |
| Background | **None.** No frame, border, ring, plate, halo or glow |
| Variants | One file per base skill. Variants tint accents in-app; they get no art |
| Review sizes | 20, 28, 38, 46 and 64 px, on both the Obsidian and Paper Mint themes |

The app draws the plate, the class-colour halo, the bloom and the locked state
around the art. Baking any of those into the file double-renders them and
breaks the locked treatment. Deliver the subject on transparency only.

## Composition

- One dominant silhouette that survives at 20 px. If it needs a second glance at
  that size, it is too busy — these sit in dense skill rows, not on a detail page.
- Keep the read of the drawn mark it replaces: the queue names the motif and
  repeat count for each entry, and that shape is what players will already have
  learned. A 3-blade flurry should not become a single sword.
- Class accent colour from the queue carries the lighting. Classes must stay
  separable at a glance across a mixed row.
- Capstones pitch one step grander than their class's actives without changing
  subject family.
- About 88% meaningful silhouette on the longest axis, balanced transparent
  margins, no watermark.

## Gates

```powershell
node tools/generate-skill-icon-art-registry.mjs
```

```powershell
node tools/validate-skill-icon-art.mjs
```

The generator rebuilds `apps/mobile/src/theme/skill-icon-art.generated.ts` from
whatever is installed — Metro needs static `require()`, so a runtime scan is not
possible. The validator rejects a wrong canvas, a file that is too large, a filename that
matches no skill, and a registry left stale after new art lands. Partial
coverage passes by design; it reports how many marks are still drawn.

Both run in `npm run test:skill-icon-art` from `apps/mobile`.
