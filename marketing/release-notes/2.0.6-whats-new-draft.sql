-- Veldryn 2.0.6: UNPUBLISHED release-note data draft, not a schema migration.
-- Manual release-manager application after checking the final signed build and
-- production feature scope against 2.0.6.md. Never publish by running this file.
-- No app_release_policy, grants, RLS or gameplay changes.
BEGIN;
LOCK TABLE public.app_release_notes IN SHARE ROW EXCLUSIVE MODE;
DO $guard$
BEGIN
 IF EXISTS (SELECT 1 FROM public.app_release_notes
  WHERE platform IN ('android','ios') AND version='2.0.6' AND is_published=true)
 THEN RAISE EXCEPTION 'Refusing to overwrite published 2.0.6 release notes'; END IF;
END $guard$;
INSERT INTO public.app_release_notes
 (platform,version,title,highlights,published_at,is_published,updated_at)
SELECT platform,'2.0.6','Talents, Enchanting & Guilds',
 $notes$[
  "Talents: 81 Stat Tree talents now activate during ordinary hunts, adding cooldown abilities, shields and damage spikes to your build.",
  "Account-wide Enchanting: all characters share one Enchanting ledger. Existing progress is merged on activation.",
  "Guild Boss Arena: contribution leaderboards, a dungeon-style battle screen, named bank activity and Officer Focus in Guild Chat.",
  "Companions: each companion now has one free signature technique. The Codex is a tile grid with tabbed detail sheets. Exploration grants extra Camp slots at levels 25 and 50.",
  "Animated Profile Sets: all ten cosmetic sets are now purchasable. Each standard set grants an animated frame, background, scene effect, two portrait icons and a matching name color. Luxe sets include an exclusive title, badge and animated name style.",
  "Faster Early Game: actions take 40% of their normal time at skill level 1, scaling to full by level 10. Tutorial objectives now name clear targets.",
  "Haste and Evasion merged into Speed on equipment bonus rolls. Existing gear is unchanged.",
  "Gathering rebalanced: steeper XP curve past level 25, herbalism parity fix, tool bonus cap halved to 30%.",
  "Frostmarch dungeon prepared for release. Frostfall 2026 gift redeem code activated.",
  "Forge craft-to-equip flow shortened; direct gear equips added from the equipment pouch.",
  "Dungeon equipment drops, rebalanced shop prices, and depth pressure v2: deeper rooms buy risk, not just time.",
  "Event Hub rebuilt with Festival pouch, localized in all eight languages. Guild Boss HP scales for strong guilds.",
  {
    "kind": "detailed-patch-notes-v1",
    "sections": [
      {
        "category": "Combat & Skills",
        "entries": [
          "81 authored Major and Bridge talents now run during ordinary hunts. Talents include cooldown abilities, shields, damage spikes and survival effects. Keystone replacements remain tester-only.",
          "Talent allocation freezes at hunt start: changing your Stat Tree mid-hunt does not affect the active encounter.",
          "Talent cooldowns and consumed flags checkpoint per enemy boundary and survive app restarts.",
          "The shared combat engine now compiles the live Stat Tree, unifying the hunt and co-op calculation paths.",
          "Haste and Evasion bonus stats merged into a single Speed stat across weapon and equipment rolls. Crafted gear instances, profile displays and offhand contracts updated. Existing items are unchanged.",
          "Speed uses the Stat Tree curve: full value to 20%, half above, 50% cap.",
          "All class weapons are now one-handed; offhands are always additive.",
          "Story boss error handling improved. Speed stat precision corrected.",
          "Loadout picker display fixed for all eight activity bindings."
        ]
      },
      {
        "category": "Crafting & Gathering",
        "entries": [
          "Enchanting is now account-wide. A single ledger replaces per-character rows; existing XP is merged on activation. In-flight Forge gem jobs keep the level captured at reservation.",
          "T5 crafting professions corrected.",
          "Gem batch quantity stepper added.",
          "Forge craft-to-equip path shortened: finished gear can be equipped directly from the result screen.",
          "Direct gear equips added from the equipment pouch.",
          "Gathering XP curve steepened past level 25 (1.0x at 25, ramping to 3.5x at 85+). Herbalism nodes now match mining/woodcutting/fishing pacing. Gathering tool XP bonus cap halved from 60% to 30%.",
          "Dungeon equipment drops added to regional reward chests.",
          "Dungeon shop rebalanced: cheaper chests, pricier cosmetics, chest resource yields halved.",
          "Depth pressure v2: deeper rooms buy risk, not just time."
        ]
      },
      {
        "category": "Equipment & Companions",
        "entries": [
          "Each companion now has one signature technique, applied automatically at Ascension II or Bond 7, free and with nothing to select. Retired techniques are inert; no migration required.",
          "Companion Codex redesigned as a tile grid (3 across on phone, 6 on tablet). Each tile shows art, rarity, role badge, name and state. Tapping opens a full sheet with Overview, Skills and Progression tabs.",
          "Exploration grants one extra Scouting Camp slot at level 25 and another at level 50, for a maximum of 5.",
          "Any character on the account can now collect camp and special Scouting reports.",
          "Native gem stats and artwork corrected in public equipment profiles."
        ]
      },
      {
        "category": "Content & Events",
        "entries": [
          "Frostmarch dungeon (EXP_005) prepared for release behind a single switch. Bellbeast and Cantor boss rotation authored with loot settlement.",
          "Frostfall 2026 gift redeem code activated: 500 Frostbell Tokens, Frostfall reputation and 2 Aurora Chimes, one claim per account.",
          "Event Hub rebuilt with new layout and Festival pouch. Localized in all eight languages.",
          "Social allies now allowed in event dungeons.",
          "Player levels preserved correctly in event dungeons.",
          "Early-game action pacing: gathering, refining, crafting and scouting actions take 40% of their authored time at skill level 1, scaling to full by level 10. XP, yields and drop chances are unchanged.",
          "Tutorial objectives now name clear targets: the Ironwood preparation step shows progress, and character-level objectives open the correct screen."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "entries": [
          "Guild Boss: contribution leaderboard with top 3 ranked (gold/silver/bronze) and expandable full list. Dungeon-style battle screen with boss HP header, combat feed and party cards.",
          "Guild Bank activity names the donor and spender. Per-member Guild Project claims merged into one row per project.",
          "Officer Focus: leaders and officers can pin a Guild Chat card with live material counters, an in-chat donate sheet and an officer picker for constructions and skill ranks.",
          "Guild screens simplified; Muster and Rally explained inline.",
          "Profile showcase pickers shown as icon grids.",
          "Animated profile sets: new sprites and fuller scene effects for all eight standard sets. Centre identity banners. One matching background series per set. Luxe showcases reworked.",
          "Cosmetic Store launched: all ten sets are purchasable via Google Play. Standard sets grant frame, background, effect, two portraits and a solid accent name color. Luxe sets add title, badge and animated name style. Gloamward, Celestial Sovereign and Abyssal Majesty sets deleted; saved ids dropped on load. Sakura and Stormforged Luxe sets enabled.",
          "Home Command Deck queue composer layout rebuilt and localized. Redeem reward receipt screen added.",
          "Class Guides redesigned: all nine classes with gem icons, colored stat bars reflecting actual proportions, three builds per class and recommended skills on each build card.",
          "Region profile card backgrounds completed.",
          "Android home screen app name changed from VELDRYN to Veldryn.",
          "Mobile artwork bundle optimised."
        ]
      },
      {
        "category": "Server & Performance",
        "entries": [
          "Talent runtime uses a production adapter with an independent gate. Requires the compact skill compiler and a valid active-from clock. Admin QA is excluded.",
          "Weekly Guild Boss HP now scales for guilds that clear it too easily.",
          "Co-op run runtime tables now retain data for post-run stats.",
          "Edge bundles regenerated from the shared engine after all merges.",
          "Client crash capture: global error handler and root error boundary report unhandled errors.",
          "Localization job cleared.",
          "Five inherited mobile-core gate failures cleared."
        ]
      },
      {
        "category": "Bug Fixes",
        "entries": [
          "Fixed story boss error when entering certain encounters.",
          "Fixed loadouts with all eight activity bindings.",
          "Fixed Speed stat precision in character displays.",
          "Repaired two UI contracts broken by the Guild UI merge.",
          "Fixed Scouting post-migration roster handling.",
          "Processing card clarity improved in the Codex.",
          "Inventory freeze when inspecting Tempering Dust.",
          "Loadout stats and Combat Power now report the selected build, not the worn one.",
          "Frozen event expeditions no longer publish an echo.",
          "Wardrobe recovers after a refused save; frame and banner motion only runs when animated.",
          "Gem batch cap set to 99. Store preview sized correctly on small phones.",
          "Guard itemDef calls in loadout render paths to prevent crash on missing items.",
          "Fix undefined frameMotion in the public profile scene; drop unused portrait atlas.",
          "Stat bar widths now reflect actual class stat proportions.",
          "Sakura and Stormforged frame outer edges closed."
        ]
      }
    ]
  }
]$notes$::jsonb,
 '2099-01-01T00:00:00Z'::timestamptz,false,now()
FROM (VALUES ('android'),('ios')) AS platforms(platform)
ON CONFLICT(platform,version) DO UPDATE SET
 title=excluded.title,highlights=excluded.highlights,
 published_at=excluded.published_at,updated_at=now()
WHERE public.app_release_notes.is_published=false;
DO $verify$
BEGIN
 IF (SELECT count(*) FROM public.app_release_notes
  WHERE platform IN ('android','ios') AND version='2.0.6'
   AND is_published=false AND published_at='2099-01-01T00:00:00Z'::timestamptz
   AND title='Talents, Enchanting & Guilds'
   AND jsonb_typeof(highlights)='array'
   AND jsonb_array_length(highlights)=13
   AND highlights->8->>'kind'='detailed-patch-notes-v1') <> 2
 THEN RAISE EXCEPTION '2.0.6 unpublished release-note verification failed'; END IF;
END $verify$;
COMMIT;
-- Publication is a separate, platform-specific action AFTER production QA
-- and store availability. Both is_published and published_at must be set.
