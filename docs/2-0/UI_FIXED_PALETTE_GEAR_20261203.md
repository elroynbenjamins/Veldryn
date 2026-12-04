# UI 2.0 pass 09A — fixed visual identity and gear editor

Decision: retire selectable visual themes in 2.0. Private shell uses a single cool charcoal/navy palette, warm neutral accent, high contrast buttons, ten domain colors, semantic statuses, separate item rarity colors. Compatibility id obsidian is only for shared helpers. Old 1.x preference IDs and theme context unchanged; no account/settings write or migration yet. Full retirement requires actual 2.0 app root provider and settings cleanup once release routing exists. Keep accessibility text scaling, reduced motion and other options.

Optional domain icon tint (legacy default unchanged), selected tab background, section heading and directory rails. Private gear selection: slot summary, current/candidate comparison, flat stat sections, rarity names from existing metadata, no invented roll quality or CP. Existing save and exact-copy validation untouched. Complete equipment catalogue still missing from core; do not copy older balance definitions. No native build or release integration yet.

Contrast checked programmatically for 105 domain/text and semantic/button pairs, minimum 5.05:1. Native visual verification outstanding. Run apps/mobile/tests/ui-v2-fixed-palette.cjs. Legacy ThemeContext/theme.ts and App.tsx unchanged.
