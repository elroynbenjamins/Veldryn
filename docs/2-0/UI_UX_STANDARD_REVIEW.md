# Veldryn 2.0 — compact mobile UX standard

Owner-approved direction: friendly, compact, clear hierarchy, minimal necessary copy. These are review acceptance criteria for future 2.0 work, not permission to redesign live screens.

- One obvious primary action per task or card; selected/active state has a text label in addition to color. Destructive actions separated, explicit confirmation. No accidental spend, activation, or loss of unsaved choices.
- Summary first; drill into details, search long collections, use one scrolling region and fixed essential action area. Do not display every possible item, stat or explanation on the first screen.
- Use current theme typography and spacing tokens (4/8/12/16/24), meaningful section headers, at least 44 dp touch targets, preferably 48 dp for primary actions. Compactness means fewer redundant rows, not tiny touch targets or unreadable text.
- Flexible layout at narrow widths and enlarged font scale. Avoid clipping essential names, numeric values and action labels; do not rely on icons or color alone. Support native screen reader labels, selected/disabled state and polite recovery announcements.
- Short natural labels; expose consequences at the relevant action. Avoid raw IDs and backend error text; preserve translation headroom and use shared localization before release.
- Distinguish request pending, combat lock, unavailable/locked choice, recoverable error and empty state. Combat lock must not trap a user in a screen. Uncertain changes recover with their original request ID, never silently send another action. Respect existing modal swipe-back constraints.
- Release QA: real Android and iOS, small phones/landscape, enlarged system font, all three themes, English/German/Spanish strings, long names and large collections, no network/slow network/retry, accessibility navigation. No claim of passing device QA from a static assertion.

## Pass 26 applied

Hidden loadout cards: remove repeated explanatory text, compact status/count/progress, explicit activation as primary, secondary tree/auxiliary actions stack on narrow widths or fontScale >1.2. Auxiliary selection editor: full-screen safe-area summary, category/collection drill-down, searchable virtualized picker, readable selected and busy states, explicit first-save confirmation and unsaved-discard confirmation, fixed action footer. Separate combat lock and network pending. On uncertain save, recovery refreshes authoritative state before returning to selector. Presets retain choices; no changes to ownership, point budgets or combat effects.

Passive tree: remove duplicate spent row, shorter context copy, show next step and gain preview only once path pinned, move reset to Stats with confirmation, route option hit areas 44 dp, slightly larger map labels and legend. Swipe-dismissal prevention retained. Previous allocation and routing algorithms unchanged.

Independent readback verified 23 structural checks; theme audit of 21 foreground/background pairs identified warning text on Paper Mint warning surface (4.14:1). Use normal text on local tinted recovery notices rather than altering global theme. Static checks do not prove actual layout, font rendering or interaction performance. Dedicated CI queued; no native screenshots or device QA available. Full skill/gear editor and production binding remain outstanding. No live redesign, migration, merge or deployment.
