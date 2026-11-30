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


## Pass 27 — connected compact skill/talent editor

Existing occupied presets now expose a private skill-only editor, using exact class skill identities, server catalog unlocks and existing point budgets. Skills and Talents tabs show counts, specialization, optional capstone, selected variants on demand and talent rank/signature controls. Pure support selections are allowed, no required damage skill. Fixed save footer, explicit discard, combat-lock vs pending separation, recover current state on uncertain save, native accessibility labels and compact width/font handling. No invented effect coefficients; cooldown label explicitly base. Detailed effect copy and localization remain to be connected.

Server skill-only mutation reconstructs full selection from existing saved equipment and requested skill IDs, revalidates the full build, shares combined revision/receipt transaction and leaves other preset, passive trees, auxiliary choices and active slot unchanged. Exact parser rejects extra equipment/stats, invalid IDs and oversized arrays. Unknown/unavailable selections can be reviewed and removed. Mobile queue captures all arrays/records before asynchronous work. Existing empty slots cannot be created through this editor; creation and exact equipment editor remain separate next work. No new combat effects or balance changes.

Independent readback: 12 structural checks passed; 13 draft assertions executed from committed helper logic after removal of type-only syntax (pure support, slot cap, locked variant, prerequisite, refunds, budget, signature cleanup, capstone). Compiled server tests and native QA pending, dedicated CI still queued. No live routes, database migration, merge or deployment.


## Pass 28 — compact equipment editor and comparison

Added occupied-preset gear-only editing to the private combined loadout contract. ID-only slot map is parsed strictly, validated against trusted inventory/class/role/level/slot/set rules and committed with the same revision and receipt as other loadout edits. Skill choices, talent ranks, passive tree, extras, active slot and other preset are preserved. Offhand requires explicitly trusted one-handed weapon metadata on gear edits, activation and encounter extraction; two-handed, paired or unknown grip cannot silently equip an offhand. Draft keeps the offhand until the player explicitly removes/replaces it. No actual equip, inventory transfer, mint, grant or production effects.

Compact mobile equipment summary leads to searchable slot-filtered owned items, then a focused comparison. Display separates primary, bonus and innate rows; compare exact stat key and unit within each group, show missing values as unavailable (not assumed zero), no invented CP or set-effect calculations. Trusted display metadata is injected; items without details cannot be newly selected through the picker. Shared command recovery, discard confirmation, safe-area navigation, 44 dp touch targets and narrow-screen layout. Loadout edit shortcuts arranged in two balanced rows. Existing owned item projection is not paginated yet; native large-inventory and translation QA required.

Independent source readback: 11 structural checks and 16 executed local draft assertions passed (grip, explicit removal, eligibility, duplicate IDs, stable equality, stat units/missing values). Backend regression authored for ownership, required levels, wrong role/slot, duplicate IDs, injected stats and grip validation; compiled CI pending. No new preset creation, real inventory display/hand metadata resolver, actual equipment activation, full CP/set comparison, live route, migration or deployment. 
