# Localization status

## Names: what is translated and what stays English

Translated: gear, equipment sets, monsters and bosses, enemy attacks, events, cosmetics, titles, pets and companions. English in every language: zones and regions, the nine class names, people, brands and the game's name. What players type (their own names, own titles, Guild names) is never translated.

- **Gear** is composed from two halves in `src/i18n/gear-names/<language>.ts`: `TYPES` (`'Tower Shield':'Turmschild'`), `THEMES` with `{type}` exactly once (`'Last Gate':'{type} des Letzten Tores'`) and `FULL` for complete names that the pattern reads badly. If either half is missing the whole name stays English. A new item type also goes into `GEAR_TYPES` in `src/i18n/gear-names.ts`.
- **Every other name** is a row in `src/i18n/gap-rows/<language>-names.ts`, keyed by the exact English name. A row that repeats the English text keeps the name on purpose.
- Screens show a name through `contentText(language,name)`, `localizedItemName(language,itemId)` or `profileTitleText`. Saves, requests, artwork keys and comparisons keep the English name. Name searches use `matchesName`, which accepts the shown and the English name.
- `node tools/validate-localization-coverage.mjs --todo <dir>` lists missing rows, missing gear halves and translated sentences that still use the English form of a name. `tests/gear-names.cjs` checks every gear name in every language.

## November 14, 2026: Russian authored Companion combat skills and Trial names

- Localized **38 Combat Companion active ability names, 38 Bond traits, 58 authored technique names, 22 Trial attack/phase names, and 16 authored combat descriptions** that previously used English in Russian display paths.
- Retained the original companion's proper name and translated only the generic `Signature` label for 12 legacy companion battle-replay abilities.
- All active/Bond names require immutable companion ID and exact original source text; custom techniques are restricted to known companion-technique IDs. Unknown/player/server-renamed copy stays unchanged. German and other languages are unaffected.
- Added regression coverage for source parity, other-locale isolation, Trial UI wiring and source-drift fallbacks; this is a dynamic-content extension beyond the source-catalog coverage percentage.

## November 14, 2026: Russian localization release validation and dynamic Sanctuary names

- Fixed a stale Turkish regression expectation for `Secured`: Russian now correctly translates it to `Защищено`, and Turkish/German locale separation remains unchanged.
- Translated two new Forge labels, `Keep best {count}` and `Per equipment type`, found in the expanded authored gameplay catalog. The authored Russian source inventory now covers all nontechnical player-facing source keys on this branch; the existing server identifiers and canonical names remain unchanged.
- Added source-guarded Russian display names for **all 17 Sanctuary Expedition missions**, plus the two expedition-only material labels (`SUPPLIES` and `TRIAL_SANCTUARY_MATERIAL`). Unknown or renamed mission text remains verbatim.
- Kept the live Sanctuary UI's existing shared name/material helper; German outputs and all other locales remain isolated. Added the focused Russian mission regression to the complete localization CI suite.
- This documents source coverage and static wiring only. Native-speaker proofreading and Android small-screen verification remain necessary before claiming all Russian copy is polished.

## November 14, 2026: German Guild Skills and upgrade guidance

- Localized all **three Guild Skill branches** and **nine authored Guild Skill nodes** (names, scopes, descriptions and effect labels). Node IDs and all server-owned values remain canonical.
- Localized Guild Skill overview, active effects, rank comparison, bank costs, warning copy, unreleased-state guidance and the **second-step upgrade confirmation modal**, including accessibility labels.
- Localized the live Guild Skills panel's loading/update prompts, guild permissions, upgrade errors and success messages; the result notice color now depends on explicit success state rather than English substrings.
- Kept English and other non-German locales unchanged by applying exact-source translations only when the active language is German. Server-verified rank values, Guild Bank material counts, permissions, idempotency keys and upgrade requests are unmodified.
- Registered a focused regression check for the 9-node skill catalog, authored UI messages, localization wiring and the upgrade safety boundaries. CI and handset layout checks remain necessary.

## November 14, 2026: German Sunscar special encounters

- Localized **five** authored optional Sunscar encounters (name and gameplay summary), and added German-only labels for gem grade, pity guarantee, cooldown/daily limits, combat and replay cues, reward outcomes and accessibility hints.
- Connected the source-guarded gameplay translation to the Regional Combat panel's displayed encounter names, replay cue types, item rewards, confirmation messages and button/status copy. Player and opponent names from replay receipts remain unchanged.
- Server-calculated combat outcomes, random rewards, cadence limits, pity progress, receipt identity and persisted encounter/zone IDs remain untouched.
- Added a regression test for exact parity with the five authored catalog entries, UI translations, and the server-authoritative call boundaries; registered it in the mobile localization suite. GitHub CI and device QA remain the release gate.

## November 14, 2026: German World Boss and Regional Crisis content

- Added exact-source German translations for the **two authored World Boss names/descriptions**, **three boss phases**, **three Regional Crisis names/descriptions**, and **three crisis stages** (22 authored strings), plus five status/counter labels.
- Wired the safe fallback translation into World Boss and Regional Crisis detail screens and the shared-world overview. The overview now uses localized section prefixes and German percentage spacing, while retaining canonical region IDs.
- English and every non-German locale retain their source/canonical behavior. Player names, unknown server responses, template keys, phase identifiers, state and scoring are untouched.
- Added source-parity checks against authoritative backend definitions, plus UI-callsite assertions, to the localization regression suite. TypeScript/CI and device text-expansion checks are still needed.

## November 14, 2026: German class disciplines and Combat XP split

- Added exact-source German display translations for all **14 authored class disciplines**, their **14 skill themes**, and the **Max HP** label in the Skill Guide. Class skill IDs, experience calculation, combat balance and saved character state remain unchanged.
- Localized the two discipline labels in the Combat XP allocation panel, including its radiogroup and radio-option accessibility labels. Non-German locales retain their established translations or source fallback.
- Registered a focused regression for authored catalog parity, Skill Guide and XP split UI wiring, and safe fallback for unknown server text. Full TypeScript/CI checks and device text-expansion QA remain to be performed.

## November 14, 2026: Russian near-complete authored UI coverage

- Added **539** additional exact-source Russian translations across Account and records (**187**), Companion expeditions and profile showcase (**88**), Inventory/Gem/crafting/forging (**120**), World progression and seasonal UI (**92**), and Party/dungeon feedback (**52**).
- Authored source coverage is now **7,223 / 7,228 (99.9%)**, compared with 6,684 / 7,228 (92.5%) before this pass. The five remaining English keys are technical category identifiers (`guild_recruiting`, `looking_for_guild`, `party_recruiting`) and canonical names (`NPC`, `Rootbound Colossus`), deliberately not reworded.
- All new catalogs are loaded through `earlyLocaleText`; Russian source regression tests now validate their exact keys, nonblank translations, duplicate isolation and interpolation token parity. No gameplay identifiers, server-owned fields or reward logic changed.
- Full GitHub CI and in-app narrow-screen/native-speaker proofreading are still required before marking the locale release-ready.


## November 14, 2026: Russian progression, weather, profiles and co-op follow-up

- Added **738** exact-source Russian UI strings across four focused catalogs: **165** progression/weather/events, **199** profile/build guides, **199** Account actions/goal prompts, and **175** social/Guild/Party/live dungeon states.
- Total authored Russian coverage increased to **6,684 / 7,228 (92.5%)** with **544** authored strings still falling back to English. This includes the prior continuation pass and existing starter translations.
- Source audit found no duplicate catalog keys, missing authored keys in the new catalogs, blank translations or interpolation-token mismatches; canonical/server-owned values continue to bypass translation.
- Loaded each catalog through `earlyLocaleText` and extended `russian-focus-localization.cjs` to reject future cross-catalog collisions and validate runtime lookup. Full CI, native-speaker review and narrow-screen UI verification remain pending.

## November 14, 2026: Russian Guild, Party, Account and gameplay continuation

- Added **376** new exact-source Russian UI translations, increasing authored coverage from **5,570 / 7,228 (77.1%)** to **5,946 / 7,228 (82.3%)**; **1,282** authored strings remain English fallback.
- Covered Account error and daily-claim states, Help & Game Guide, Guild discovery/management/projects, Party invitations/contracts, player reports, equipment actions, Gem Codex/refinement, saved loadouts, boss/region labels, and combat/profile descriptions.
- Added `russian-continuation.ts`, wired its entries into the shared RU translator and expanded localization regression assertions; existing Russian, Turkish and other locale entries remain intact.
- Audited all added keys against the 10 authored source catalogs: no missing keys, blank values, starter overlaps, or placeholder mismatches. Full app CI, native-language review and narrow-screen testing remain pending.


Selectable languages: English (`en`), German (`de`), Spanish (`es`), Dutch (`nl`), Italian (`it`), French (`fr`), Russian (`ru`), Turkish (`tr`), and Indonesian (`id`).

Indonesian is a dictionary locale: `src/i18n/indonesian-rows-*.ts` maps exact English source text to Indonesian, with English fallback. It is machine-drafted and still needs native-speaker and small-screen review. New English copy needs a matching row.

Russian and Turkish have expanded but still incomplete coverage. English remains the fallback for all untranslated copy. Existing DE/ES/NL/IT/FR catalog rows are preserved.

## November 14, 2026: German Companion combat descriptions and Trials

- Translated the 16 remaining authored Event companion and custom technique descriptions not yet covered by the shared companion catalog. The shared `companionContent` path only resolves exact authored German text, preserving English and all other locales.
- Translated 22 authored Companion Trial enemy abilities and boss phase labels in both preview cards and live combat/cast cues. Boss phase effect descriptions use the shared localized companion catalog.
- Normalized the 12 original server-defined `Signature` ability labels to German during Trial replay. Player and unknown server text remains untouched; combat IDs and mechanics are unchanged.
- Localized shield accessibility labels, German battle number formatting, and German player-market price-chart grouping (`de-DE`), resolving the chart's German formatting assertion.
- Added content-parity and UI-wiring assertions. Other existing mobile CI checks still require separate fixes; these tests have not been validated on an Android build.

## November 14, 2026: German Party Events and Guild identity

- Added guarded German names and descriptions for all **5 authored Party Live Ops event templates**. Both the English event name and description must match the backend template; unknown, modified and player-authored Party names remain unmodified.
- Localized **9 template event tags**, **4 server-defined ranked-eligibility reasons**, and **8 Party Event activity names**. Event contribution points, scoring, party IDs and reward eligibility remain unchanged.
- Wired the German copy into the Party Event hub and event contribution breakdown; all displayed breakdown totals use locale-aware number grouping.
- Localized **4 Guild identity loading/error/retry labels** and existing Guild roster role names, and formatted roster contribution numbers according to the selected language.
- Registered two focused regression tests that verify content parity against server/client source catalogues, other-language fallback, stale-source protection and render-path wiring. Full CI and Android visual QA are still required.

## November 14, 2026: German Guild membership and recruitment discovery

- Added **40 reviewed German UI translations** for Guild member management and recruitment discovery, covering promotions, demotions, leadership transfer, removal confirmations, safety explanations, filter headings, chips, advanced filters and listing labels.
- Guarded source strings and substituted player names/objectives by safe placeholder callbacks; user-authored Party/Guild names, recruitment descriptions, tags and backend permission rules are unchanged.
- Localized the Guild member join date and role presentation, extended management action descriptions to three lines for longer German wording, and preserved the existing scrollable confirmation sheet.
- Localized recruitment activity/focus badges and expiry labels in German, leaving the existing card ranking, search/filter IDs, expiry calculations and non-German locale behavior unchanged.
- Registered a dedicated German social-management regression test for 40 reviewed strings, source fallback, runtime substitution and critical UI/permission paths. Full TypeScript/CI and Android visual QA remain outstanding.

## November 14, 2026: German Party Hub and Guild Muster refinement

- Added nine exact-English-keyed German Party Hub guide and control translations, including section help, empty weekly contract, Party search and preference controls. Other locales and player-authored text retain their existing wording.
- Localized Party activity labels in the header and options, existing private-invite copy, member roles and contract categories using the reviewed social catalog.
- Shortened German minimum-level presentation from "Lv." to "St." in the Party Hub and recruitment editor without changing level requirements or submit payloads.
- Applied locale-specific number grouping to Party Contract progress, personal contributions and large Guild Muster daily/weekly totals; point calculations remain numeric and unchanged.
- Registered a focused static/runtime regression for language isolation, source fallback, UI wiring and preserved gameplay guards. TypeScript, full CI and Android layout checks remain pending.

## November 14, 2026: German Guild Bank and Project detail polish

- Added ID- and exact-English-source-guarded German display names and short labels for all eight published Guild Construction materials in the Guild Bank, without changing storage, crafting or donation IDs.
- German and English resource search remain usable; unknown material labels and server errors are preserved.
- Applied selected-language number formatting to Guild Bank, Guild Project contribution totals, project progress, resource goals and supply donations, including large amounts and accessible labels.
- Reused translated Guild member roles and Guild-material labels on Project detail and contribution surfaces, with new regression guards. CI and narrow-device visual review remain outstanding.

## November 14, 2026: German Companion combat terminology

- Added exact-source, per-companion German display names for **38 authored combat companion active abilities** and **38 Bond traits** across Asterfall, Sunscar, Frostmarch, Ashlands, Guild and released/event companion content.
- Translated the **52 custom authored Companion technique names** and **6 shared fallback techniques**, leaving the technique IDs, equip actions, progression, stat modifiers and online combat data untouched.
- Wired the translations into Training's Skills/Bond panels, the Companion Codex active-ability heading and the Trial formation preview. Unknown or renamed ability names retain the source wording.
- Added a new dedicated regression that compares every named ability/trait and technique against authored content, checks language isolation and guards the UI call sites; full CI and narrow-screen device visual tests are still required.

## November 14, 2026: German Expedition Shop and Sanctuary missions

- Localized the Expedition Shop UI, 17 ID/source-guarded shop offers, verified offer descriptions and eligibility messages; German currency counts and prices use local number grouping.
- Completed German display names for all 17 authored Sanctuary Expedition missions, including the active mission list, mission board, preparation, confirmation, claim receipts and accessibility labels. Source IDs and mission names in server state are not mutated.
- Reused existing localized item names for mission food and reward materials, with explicit German display names for two mission-only resource IDs. Companion names, arbitrary server responses, and player-authored content remain protected from automatic translation.
- Added independent German catalog/source-drift checks to the existing mobile localization suite. Full TypeScript/CI validation and Android narrow-screen visual review are still required; German is not yet release-complete.

## Russian focused coverage (November 2026)

- This follow-up also aligns Russian focus entries with the expanded RU/TR starter catalog (19 duplicate strings removed). The Russian test now verifies Turkish translations remain independent, even when Turkish has a valid translation rather than an English fallback.

- Across the 10 authored source catalogs, **5,570 of 7,228 unique messages (77.1%)** currently have a Russian translation including pre-existing starter strings; other messages use English fallback. This is catalog-key coverage, not a measure of live screen usage.

- A focused Russian expansion now adds **4,930 exact, authored UI translations** across Companion Index, Sanctuary/Trials/Expeditions, Dungeon setup and Expedition Shop, Guild Rally, guild controls, account recovery and inbox, settings and interactive Game Guide, crafting and food, equipment preview and profile showcase, World Boss and world travel, contracts and achievements, class/combat guidance, Pet Collection and Bestiary, seasonal event calendar and rewards, guild/party chat, interface themes, accessibility and account privacy, companion missions/training and Tower battles, online dungeon matchmaking, guild moderation and account sign-in/security.
- The expansion is applied centrally through the shared translator to exact catalog-owned English strings. It does not translate live server text, dynamic player content, canonical item identifiers, or unknown messages, and leaves Turkish and the established five languages unchanged.
- This continuation adds 379 Russian translations for class abilities, first-run quests, pet and guild introductions, dungeon matchmaking, party and guild boss rewards, achievements and collections, interactive account guidance, activity queues, auto-travel and crafting controls. Gameplay and server-owned text are unchanged.
- The next pass adds 476 new Russian translations for Companion Collection, Sanctuary, Trials, unlocks and combat statuses; Profile cosmetics and equipment guidance; Skills, food, combat XP distribution, and activity queue controls. Russian authored-key coverage reaches 55.0%. No game rules or backend code changed.
- The latest pass adds 488 exact Russian translations covering Inventory and Bank filters, multi-select/sell/salvage, protected equipment and food, Account navigation and Daily Supplies, Companion Expedition requirements and error states, and Forge, gem refinement, equipment enhancement and Faith. This moves the authored-key coverage to 61.8%; game rules and backend behavior remain unchanged.
- A further 509 exact-source Russian translations cover Profile privacy, titles and player showcase; Companion seasonal roles, skills and Bond 10 traits; event schedules, rewards and Mastery Hall; character management and deletion warnings, Daily Supplies bonus descriptions and purchase states; Skill training, tool blueprints and queue recovery. This increases authored-source coverage to 68.8%, without changing game logic or backend behavior.
- After the merger of PR #1107, the subsequent translation pass adds 195 not-yet-merged strings for World Boss and regional progress, goal and AFK safety rules, equipment transitions, offline reward summaries and crafting/harvest filters. Concurrent main changes also introduced three distinct Russian translations. The consolidated catalog now covers 5,570 / 7,228 distinct authored keys, without changing game or server behavior.
- The dedicated Russian regression test checks all 4,930 exact catalog keys, placeholders, fallback semantics, language isolation and representative translated interpolation. Russian remains incomplete across the game and requires native-speaker and narrow-screen review.


## November 13, 2026: recently changed screens

- Added 168 reviewed eight-language source keys (English plus DE/ES/NL/IT/FR/RU/TR) in `src/i18n/recent-screens.ts` covering the Community Roadmap, the not-yet-released Market Inbox, Player Badge settings, and authored regional Journal goals/achievement ladders.
- Roadmap entries from the four November 10 authoritative migrations have matching localized titles/descriptions and category labels. Unknown or changed server entries still display their original source text rather than being translated speculatively.
- Added placeholder, locale coverage, badge metadata, authored Journal source, and Roadmap SQL source checks in `tests/recent-ui-localization.cjs`, wired into the localization test runner.
- The hidden Market price-history chart has localized period labels, price/sale explanations and screen-reader descriptions, with number formatting for every supported language; this does not change sample requirements or generated data. The Rewards Inbox Market tab and remaining Settings update/developer labels are translated.
- Continued Home/account localization: 91 additional Russian/Turkish translations now cover the Home dashboard, session status, character-management and deletion warnings, and Account Bonuses. The Home Quick Actions panel is now fully localized (including accessibility labels) for all eight languages; tiles allow two text lines and their heading can wrap on narrow screens.
- `account-localization.cjs` scans the actual authored text calls across Home, Home Session, Home Adventure Header, character management, and Account Bonuses for RU/TR coverage and placeholder safety. `recent-ui-localization.cjs` protects the Quick Actions labels and compact layout. Player names, future server content, and unknown dynamic text remain unchanged.

- The Market Inbox now uses the existing item-name locale registry and language-aware number formatting. Regional Journal objectives/Echo labels and the generated nine-by-five achievement ladder display reviewed translations while unknown names remain untouched.
- Russian and Turkish remain starter-level across the **rest** of the game. Unreviewed, data-driven, and new interface text may still fall back to English. Native-speaker review and narrow-screen text-expansion QA remain open.


## Spanish gap review · 2026-11-13

- New exact-English-source Spanish translations cover Resource Codex searches/sources/recipes, Market Inbox deliveries and claim states, More navigation, release information, Settings, the Community Roadmap, the activity queue, Store headers and Event calendar/teasers.
- The new food queue's Health and Auto-Eat headings and carry/empty-state helper copy are translated; Companion Mastery and Training Ground explanations, requirements and controls no longer show English in Spanish mode.
- Reviewed strings pass through `accountText` and keep numeric placeholders intact. Proper names, player text, server identifiers and unrecognized messages remain unchanged; other languages retain their prior fallback behavior.
- The localization-catalog validator now checks Spanish overlay placeholder parity and the relevant screens' static translation call sites.

## Implemented

- Typed eight-language catalog with English as the default and fallback language.
- Language selection during character creation and in Settings.
- Localized primary phone navigation, secondary destination titles, back control, More screen, character-creation headings, and Settings section headings.
- Localized critical save-recovery controls, crafting and combat outcomes, live-combat labels, inventory overflow recovery, permanent-skin states, and world/guild chat controls.
- The language preference is stored separately from the main save so a damaged-save recovery screen can still use the player's chosen language.
- Save migration and normalization preserve all eight supported language codes.
- Legacy-catalog validation and save-roundtrip coverage for all selectable languages.

## Current 1.0.6 redesign alignment

- The redesigned Party creation/preferences sheet, Party recruitment editor, Recruitment board, and private friend-invitation sheet use the shared typed social translation catalog rather than English-only buttons and helper text.
- The Cooking/Alchemy workshop now derives player-facing potion effects from current recipe/potion data, and recipe lock/source-help text uses the typed gameplay translation catalog. Dungeon preparation now resolves Russian/Turkish starter phrases through the correct catalog rather than returning English for translated controls.
- Companion unlock requirements, collectible discovery clues, and short Trial effect labels are now translated across all eight selectable languages. Legacy Bond claim notices were also corrected to use the current Essence-only rewards (no obsolete portrait/title promise), with localized quantities and RU/TR progression messages. All 42 authored Companion challenge/objective and regional-bonus descriptions now have explicit translations in DE/ES/NL/IT/FR/RU/TR, checked against backend source text. The QA gap snapshot tracks these as completed. A further 29 Companion guidance/material-source labels and 38 dynamic Companion roadmap, unlock, availability and legacy-profile strings are translated in all seven target languages. Dynamic labels preserve companion names and amounts; the combined level-cap/technique-unlock text and singular/plural boss counts are covered. The QA inventory now retains Equipment 2.0 metadata and data-driven title/name gaps separately.
- The Dungeon/Co-op browser now has full authored Russian and Turkish coverage for its 77 current messages, plus 39 server-verified loadout messages, 30 preparation labels, and five shared policy labels per language. The existing German, Spanish, Dutch, Italian and French translations remain unchanged.
- The seven-step Guild tutorial (title, explanation, tip and action for each step) and 23 guide controls/role-context labels now render in Russian and Turkish; tutorial navigation and progress state are unchanged.
- Equipment 2.0 tier-material metadata is translated in all eight selectable languages through gameplay presentation, with English source text and tier ranges preserved.
- Live Dungeon recruitment descriptions, post expiry/tiers, combat inspection effects and accessibility labels, and expedition terminal reward guidance now use 20 additional authored Social catalog messages in DE/ES/NL/IT/FR/RU/TR. A focused 95-key Russian/Turkish overlay covers frequently used Social, Guild and Dungeon actions/statuses while unknown strings still fall back to English. Translation never rewrites user-authored recruitment notes, usernames, Guild notices or proper names.
- The Guild Quests board and Guild Activity meter now translate 30 additional progress/claim/decay/milestone/accessibility labels in all seven non-English languages. All 10 authoritative Guild Activity milestone names/effects reuse the existing RU/TR and established five-language Social translations without duplicating their catalog entries. Server-provided quest titles/descriptions, objective IDs and player-authored Guild text are never rewritten.
- The five-slot Guild Quest board now localizes 15 known server-authored quest title/description pairs in seven non-English languages (210 authored translations). Exact English title and description and a known `quest_key` family must match a reviewed SQL definition; any unknown or changed content stays verbatim. This changes presentation only, not quest progress or backend data.
- The live Guild Project board, history and candidate cards now localize 14 reviewed authoritative template name/description pairs across seven non-English languages (196 authored translations): the active shared weekly project, nine retained weekly variants, and four development definitions. Both the exact template ID and unchanged English source pair must match; unknown or revised server snapshots stay verbatim. Player-authored Guild text, numeric progress, and gameplay rules are not modified.
- All 12 existing Dungeon room types now have both Russian and Turkish names/descriptions: four missing descriptions were added to the established early-locale catalog. Eight authoritative PvE archetype labels and eleven combat mechanic names/counterplay explanations now translate into all seven non-English languages (210 authored translations). The route encounter-preview renderer verifies the exact server IDs, English source labels, mechanic explanations and summary before translating; revised/unrecognized or event-specific intel passes through unchanged. This is UI-only and never changes routing, combat logic, or rewards.
- The eight seasonal Dungeon events now translate all 62 authored special-room titles in DE/ES/NL/IT/FR/RU/TR (434 localized titles), with exact-English matching and fallback for unknown server titles. Season-specific boss guidance additionally translates 9 profile labels, 7 generated numbered phase families (1–3 only), 6 known named abilities/phases, and 10 immutable English boss summaries in the same seven languages (224 more authored values). The optional boss recap reuses the same reviewed name catalog. Dynamically generated English summaries, new cast names, boss proper names, effects, timings, risks and reward data remain unchanged unless separately reviewed; no battle or server logic is altered.
- The seasonal Dungeon objectives/mechanics panel now translates the eight verified event-specific mechanic labels/descriptions and eight objective labels/descriptions in all seven target languages. Three dynamic boss-attack/reward warnings, five objective consequence formulas, and all eight seasonal boss-summary families now preserve server counts, percentages, statuses and outcomes while translating reviewed wording. Unknown or changed English source templates remain unchanged; event rules and battles are untouched.
- The seasonal expedition preparation screen now reuses verified translations for all eight authored mechanic and objective descriptions. Route cards translate the exact numeric Risk label and known signed mechanic/objective reward changes across all eight UI languages, including their screen-reader labels; unknown or changed server content stays untouched. This is display-only, and counters, risk, rewards and encounters are never recalculated.
- Active co-op Dungeon combat now translates 56 reviewed dynamic replay, combat outcome, route-voting accessibility and known expedition phase labels across DE/ES/NL/IT/FR/RU/TR. Original English playback labels remain unchanged; server-controlled cues, timestamps, damage/healing, unknown skills, boss names, player names, route IDs, vote totals and combat state stay authoritative. RU/TR receive the same reviewed message templates as the other five languages; full app-wide coverage and native-speaker review remain outstanding.
- The online Guild Bank and Guild Token Shop now use 177 additional fixed UI templates (88 Bank + 89 Token Shop) for DE/ES/NL/IT/FR/RU/TR, including bank material requirements, permanent-deposit warnings, confirmation and receipt recovery, balances, search, activity, reward availability, purchase review, weekly and event claim status, and accessible labels. Only verified static shop reward descriptions and known quality/role labels translate; user-authored content, companion descriptions, server identities, raw errors and transaction calculations remain untouched. All spending and claims still use the server-authoritative RPCs.
- Guild Hall and Construction now translate 120 fixed interface messages across DE/ES/NL/IT/FR/RU/TR, including building tabs, facilities, upgrade progress, donation quantities, bank allocation confirmations, retry/discard safeguards and accessible labels. The Guild Notice Board's timestamps and empty-state text are also localized. Member notices, non-reviewed facility/trophy names, resource identifiers and upgrade source details remain unchanged. No guild advancement or bank logic changes.
- The active Online Guild Projects board now translates 70 fixed voting, progress, eligibility, activity and contribution labels/templates across DE/ES/NL/IT/FR/RU/TR. Server-authored project text is translated only when matching the verified authored source; member names, resource labels and unknown server descriptions remain unchanged. Contribution rates, dates and Gold rewards keep their authoritative numbers.
- The retained Live Dungeon queue, ready-check and route-voting panels now translate 14 fixed labels/templates in the same seven languages, reusing translated role labels and mapping only known Low/Medium/High risk values. Unknown room names, warnings, route types and reward hints remain untouched. The route recovery explanation is shortened for players; no server mechanics change.
- A further Guild flow pass now translates 38 fixed labels/templates across seven target languages in Guild Hub tabs, Project choices/detail counters, Decree guidance/dates and Member roster metadata. Member names, user-written bulletins, unverified project descriptions and unknown decree text remain unchanged.
- The Dungeon combat profile cards and status-strip accessibility now translate 12 fixed health, role, barrier, target, inspection and effect-count templates across seven non-English languages. Replay tags, damage amounts, shield values and boss targets remain authoritative and untouched.
- The Dungeon combat inspection view and status-strip accessibility names now translate 14 verified Equipment Gem effects in DE/ES/NL/IT/FR/RU/TR and reuse the existing localized seasonal boss phase/cast labels when recognized. Unknown replay effects remain verbatim, with no status/expiry/combat changes.
- Party Weekly ladders, Party Event milestone panels and the Party Event leaderboard now translate 50 reviewed fixed messages into DE/ES/NL/IT/FR/RU/TR. Tier names, claim/status text, rank labels, progress summaries and eligibility explanations use localized numbers while retaining authoritative server points, reward IDs, claim eligibility and party ranks. Party and player names, event titles/descriptions, event tags and unknown server qualification reasons remain unchanged. The old identity-only weekly-ladder string formatter has been replaced with real language-aware translations.
- The Dungeon combat contribution recap now translates compact damage, healing, damage-taken, interrupt and role abbreviations across DE/ES/NL/IT/FR/RU/TR; the live Safety AI reconnect explanation and unknown-boss-ability fallback are also localized. Combat numbers, roles, player names and server statuses remain untouched; unknown ability/status names continue to be displayed verbatim.
- Chapter I story quests (QST_001–QST_005) now have verified title, objective and lore translations in all eight UI languages, plus the first act title/subtitle. Both Quest layouts use ID-and-exact-source-matched copy, and the Journal search accepts localized as well as English chapter wording. Place/monster names, quest IDs, objective requirements and rewards are unchanged; Other authored quest content, seasonal challenges and UI notices still require translation.
- Act II adds exact-source-matched translations for its five story quests and act heading/subtitle in DE/ES/NL/IT/FR/RU/TR. Original quest mechanics, monster names, rewards and existing Chapter I translations remain unchanged; the active Quest screens automatically use the shared localized copy.
- Act III now covers all five remaining main story quests (titles, objectives and lore) plus its act heading/subtitle across DE/ES/NL/IT/FR/RU/TR. The 15 main-story quests across Acts I–III are fully localized at the authored quest-title/objective/story level; canonical encounter names, rewards and progress requirements remain unchanged.
- The active Quest Journal now translates its 46 previously uncovered fixed UI messages, plus processing and accessible progress summaries, across DE/ES/NL/IT/FR/RU/TR. This includes weekly contract, class objective, reward-claim and error/confirmation copy. Unknown dynamic or player-authored text retains the original wording.
- Class Challenges now translate all 21 generated title templates, four deterministic progress objective formats, five rarity labels, five reward cache names, category tags and claim state across all eight UI languages. Both current and retained Quest presentations use the shared source-guarded adapter; dynamic target counts, claim IDs, reward amounts and other authoritative state are unchanged.
- Weekly Contract Board now localizes 56 authored and generated display templates (hunt/boss titles, destination instructions, reward labels, all 16 regional-event title/lore pairs from Greenfields through Ashlands, and dynamic regional fallback copy) in DE/ES/NL/IT/FR/RU/TR. Existing persistent contract IDs, goals, auto-rewards, navigation objects and dynamic proper monster/action/region names remain unchanged. All 16 authored regional events from Greenfields through Ashlands are now covered, including the dynamic generic regional fallback.
- Quest story unlock hints, class/level prerequisites, weekly order access messages and all authored Quest destination labels/guidance are now localized by 29 source-guarded templates in DE/ES/NL/IT/FR/RU/TR. The live progression, travel, queue and claim logic remains based on the original canonical source; chapter names are localized through the existing ID-guarded story catalog.
- Forty-one canonical starter-resource, enhancement-gem, material and early-food item names now have ID-based translations in DE/ES/NL/IT/FR/RU/TR. Inventory item accessibility labels, quick inspect headers and crafting materials, Quest reward previews, and equipment/gem pouch item name labels use source-guarded display names. Original item IDs, canonical English labels, save data, craft requirements, sale amounts and server commands are unchanged. Unknown items continue to display their exact English catalog names.
- The Gem Pouch now localizes 48 authored controls, accessibility labels, details, upgrade prompts, protection warnings, sell/dismantle confirmations and Enchanting costs in DE/ES/NL/IT/FR/RU/TR. Shared storage, lock/favorite safeguards, command payloads, automatic gem use, and all currency/quantity calculations remain unchanged. Dynamic gem-family names and descriptions not in this specific pass retain their canonical source wording.
- The Equipment Pouch now translates 62 authored controls and notices in DE/ES/NL/IT/FR/RU/TR, including safe multi-sell, sale protections, errors, rarity, capacity upgrades, accessibility labels, and copy management. Shared Gem Pouch terminology is reused. Existing exact-copy sale eligibility, action identifiers, lock and favorite protections and reward calculations are unchanged. Unknown server reasons retain their original text.
- The full original 109-item base catalog now has source-guarded ID-based name translations in all eight UI languages. This adds 68 item names beyond the first 41: starter weapons, regional ores and crafting materials, combat drops, fishing catches, and prepared foods. Inventory, item inspector, reward preview, Gem Pouch, and Equipment Pouch reuse the same display adapter. Unique/generated equipment and other non-base items retain canonical English until separate authored passes. No item IDs, server commands, recipes, drop tables, save identities, or prices have changed.
- Twelve combat/healing potion names and eight equipment infusion materials now have source-guarded, ID-based names in every UI language, including in Cooking/Alchemy workshops, inventory and inspection. The redesigned Equipment Enhancement popup also has Russian and Turkish translations for its five new control and stat labels. Potion effects, recipe requirements, resource costs, and commands remain authoritative.
- Crafting names now localize 17 source-guarded smithing/cooking/synthesis action names and three exceptional recipes through twelve reviewed patterns. Recipes named after their output reuse the full item-name catalog, with bilingual recipe search and translated recipe cards, ingredient lists and item-inspection guidance. No changes to recipe IDs, resource costs, unlocks or production commands.
- The five established translations (DE, ES, NL, IT, FR) remain available. Russian and Turkish still have partial game-wide coverage; other untranslated material continues to fall back to English.
- All eight UI languages can be selected as Party *communication preferences*. These preferences must not restrict joining a Party. The corresponding database change is in `backend/supabase/migrations/20261104121600_party_language_preferences_eight_locales.sql` and requires database deployment for backend acceptance.
- Existing catalog entries for legacy Social/Party flows are retained where they may still be referenced by history, saved shortcuts, tests or server-provided state. Do not delete by name alone; verify active call sites before pruning.
- Chat channel choices (for example English, Spanish and global rooms) are separate from the UI language and should not be changed simply because new interface locales were added.

## Still required before localization is release-complete

- Translate gameplay screens, content descriptions, item/class/quest data, dialogs, validation messages, online/chat surfaces, and accessibility hints.
- Perform native-speaker linguistic review for every non-English catalog.
- Test text expansion, wrapping, screen-reader pronunciation, and truncation on narrow phones.

Until a string is moved into the catalog, the app intentionally displays its existing English copy. The Settings copy states this limitation so a selectable language is not mistaken for complete translation coverage.
