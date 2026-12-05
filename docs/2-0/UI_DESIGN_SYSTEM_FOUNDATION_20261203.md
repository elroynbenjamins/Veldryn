# UI 2.0 foundation — pass 01 (2026-12-03)

Scope: isolated 2.0 development, not the 1.2.0 release. Extend UI_UX_STANDARD_REVIEW.md; do not replace its accessibility or server safety rules.

## Design rules
- Preserve Blackout, Ember and Paper Mint preferences. Gameplay identity is a separate accent layer: combat red, gathering green, crafting copper, magic violet, dungeon blue, social teal, events rose, companions warm sand, quests amber, inventory indigo.
- Use accent on neutral surfaces for titles, section markers and selected navigation; never substitute it for rarity, success/error, lock states or selection semantics. Text, labels and accessible states convey meaning without color. No full-screen color wash.
- Existing spacing, typography, 44/48 dp targets and translation headroom remain the baseline. Flatten nested containers, reserve elevated panels for decisions, show one primary action and disclose advanced details.
- Pilot: private Skills and Equipment/Crafting previews. Skills initially hides expanded skill details, uses accent headings and normal text for the warning notice. Equipment uses a crafting accent and clearer header spacing. No live routing, gameplay changes, new theme or migration.

## Rollout
1. Foundation + preview pilot (this pass).
2. Global shell, navigation, top/activity/chat bars; preserve contextual hiding and five main destinations.
3. Combat, gathering and World; artwork-led summaries, one action, optional advanced detail.
4. Crafting, equipment, inventory and comparisons; separate rarity and roll quality from gameplay identity.
5. Skills, quest/journal, faith and tutorial; reduce duplication and retain advanced choices.
6. Social, dungeons, events, companions, pets, shops and wardrobe.
7. Native QA on Android/iOS: 320/360/384 dp widths, landscape, enlarged text, all themes, long translations, screen reader and task completion. Compare taps, errors and completion with existing UI; no device QA claims from static checks.

The palette is provisional; assess in-game artwork and status distinction before widening adoption. The contrast regression covers four neutral surfaces in each of three themes, not arbitrary tinted backgrounds or imagery. Run from apps/mobile: node tests/gameplay-identity-v2.cjs. Existing Skills preview regression and full typecheck still required. No merge to main requested.
