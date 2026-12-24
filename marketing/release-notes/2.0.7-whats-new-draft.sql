-- Veldryn 2.0.7: UNPUBLISHED release-note data draft, not a schema migration.
-- Manual release-manager application after checking the final signed build and
-- production feature scope against 2.0.7.md. Never publish by running this file.
-- No app_release_policy, grants, RLS or gameplay changes.
BEGIN;
LOCK TABLE public.app_release_notes IN SHARE ROW EXCLUSIVE MODE;
DO $guard$
BEGIN
 IF EXISTS (SELECT 1 FROM public.app_release_notes
  WHERE platform IN ('android','ios') AND version='2.0.7' AND is_published=true)
 THEN RAISE EXCEPTION 'Refusing to overwrite published 2.0.7 release notes'; END IF;
END $guard$;
INSERT INTO public.app_release_notes
 (platform,version,title,highlights,published_at,is_published,updated_at)
SELECT platform,'2.0.7','Frostmarch, Leaderboards & Gem Rerolls',
 $notes$[
  "Frostmarch Dungeon: the fifth expedition dungeon is live. Fight the Bellbeast and Cantor across three tiers, retuned so every party composition can clear Tier I.",
  "Leaderboards: 37 ranking boards for accounts, professions, dungeons, events and guilds with podium display, neighborhood view, dungeon tier picker and scope filters.",
  "Gem Rerolls & Merge Panel: equipment screens show your rolled gem bonuses. Spend a duplicate gem to reroll and keep the higher result. The Enchanting Refinery has a dedicated Gem Merge section with batch controls and success odds.",
  "Speed & Ability Power: Haste and Evasion are now Speed (40% cap). Healing Power, Potency and Ability Damage are now Ability Power, one stat that boosts class-skill damage, healing and shields equally. Existing gear is unchanged.",
  "Supporter Subscriptions: quarterly (~17% off) and semi-annual (~33% off) billing options on Google Play and the App Store.",
  "Expedition Screen: the Prepare step is gone. Pick a party and launch directly with tappable role slots that filter allies by Tank, Damage or Support.",
  "Skilling Rally Marks: pure skillers now earn meaningful muster points from crafting and gathering actions, making Rally Marks reachable without combat.",
  "Zone-Aware Scouting: tutorial steps name specific zones. Region transition nudges appear on the World screen when you're ready for a new route.",
  "Economy Rebalance: oversupplied material drops cut 40-50%, tempering dust boss drops cut ~60%, enhancement costs increased, potion costs up with matching XP gains. Healing potions consumable from the guild bank.",
  "Guild Focus Panel: redesigned with a progress ring, type icon and compact resource grid. Guild guide shortcut moved into the guild identity card.",
  "Profile Equipment Inspector: gear pop-ups show tier badges, rarity symbols, roll quality bars, compact base stats and expandable set bonuses.",
  "App size reduced by 57 MB through asset optimization.",
  {
    "kind": "detailed-patch-notes-v1",
    "sections": [
      {
        "category": "Combat & Stats",
        "entries": [
          "Haste and Evasion merged into Speed, one stat with a 40% Stat Tree cap. Equipment and profile displays updated.",
          "Healing Power, Potency and Ability Damage merged into Ability Power. Every AP roll now boosts class-skill damage, healing and shields by its full value.",
          "Stat tree cards show the accurate capped Speed value instead of two hidden sub-stats.",
          "Temporary rating-only Combat Power reductions added for dungeon bracket placement; actual combat stats are unaffected.",
          "Frost Wyrm story boss retuned against crafted Forge gear. Talent, gem and lifesteal heals now log correctly.",
          "Shadowblade evasion spec modifier corrected (1000x typo fixed).",
          "Active bonus rows in the All Stats sheet now show bonus names alongside percentages."
        ]
      },
      {
        "category": "Dungeons & Content",
        "entries": [
          "Frostmarch dungeon (EXP_005) is live with Bellbeast and Cantor boss rotation and loot settlement.",
          "Frostmarch Tier I retuned: enemy HP, defense and attack reduced so all 24 party compositions clear at 85%+. Tiers II and III brought in line with Asterfall and Sunscar.",
          "Hexweaver synthetic test kit replaced with proper shadow and arcane caster abilities.",
          "Leaderboards: one ranking system serving 37 boards across accounts, professions, dungeons, events and guilds. Podium display with top-3, neighborhood view, dungeon tier and scope picker. Release-gated.",
          "Pure skillers now earn meaningful muster points from crafting and gathering actions (up to 35 per receipt), making Rally Marks reachable without combat.",
          "Event claim-all now falls back to repeat caches (aurora chimes) when all milestones are claimed.",
          "Third chat channel renamed to French. Fourth channel exposed as a language-agnostic World channel.",
          "Crafting announcement toggle moved from the chat panel to the System tab."
        ]
      },
      {
        "category": "Crafting & Economy",
        "entries": [
          "Gem Merge section added to the Enchanting Refinery with batch controls, cost preview, success odds and confirmation modal.",
          "Equipment screens now show actual rolled gem bonuses (name, grade, bonus percentage). Rerolls enabled for current-generation gems: spend one duplicate, keep the higher roll, capped at 120%.",
          "Effect gem resonance tiers now show plain-language descriptions of what stacking unlocks, with active versus locked indicators.",
          "Equipment V2 affixes merged from 12 to 9: tenacity, potency and healing power removed from the crafting pool (folded into armor and ability damage). Dungeon chest weapon drops now filter to account classes only.",
          "Tempering Dust boss drops cut ~60%, Wisp Dust from high-level mobs cut ~50%, enhancement costs increased ~65-70%. New sink recipes convert excess Asterfall essences into late-game materials. Gem combine dust costs up ~60%.",
          "Drop rates cut 40-50% for nine oversupplied materials (Oathglass, Gloam Dust and others). Potion and tonic costs up ~50%, XP up ~40%. Healing potions and tonics can be consumed directly from the guild bank.",
          "Dungeon shop rebalanced: cheaper chests, pricier cosmetics. Database prices synced with the catalog."
        ]
      },
      {
        "category": "Subscriptions & Purchases",
        "entries": [
          "Quarterly (~17% discount) and semi-annual (~33% discount) Supporter subscription plans added on Google Play and the App Store.",
          "Unverified Google Play purchases are now persisted locally and automatically retried on app restart, foreground resume or manual refresh.",
          "Unlinked-buyer warning restored in the Google Play billing handler with a 60-second retry."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "entries": [
          "Expedition screen streamlined: the Prepare step removed, party picker and Launch shown directly. Tappable role slots filter the ally list by Tank, Damage and Support.",
          "Zone-aware scouting guide: tutorial steps name specific zones. Region transition nudges appear on the World screen when you are ready to scout a new route.",
          "Favorite skill and companion cards now sit side by side on all screen widths.",
          "Guild guide shortcut moved into the guild identity card next to Members.",
          "Guild focus panel redesigned with a circular progress ring, type icon and two-column resource grid with checkmarks for funded items.",
          "Profile equipment pop-up inspector upgraded: tier badge, rarity symbol, color-coded quality bar, roll quality progress bars, compact base stats and expandable set bonus section.",
          "Dungeon chest purchase split into Buy 1 and Buy All buttons when multiple purchases remain.",
          "Equipping a standard cosmetic set now automatically applies the matching accent name color.",
          "UI polish pass: missing glyphs added, light-theme contrast fixed for guild names, tags and raid ranks, cramped layouts fixed on narrow phones, Journal progress and formatting corrected.",
          "T4 Sphinxclaw Glassfin Longbow icon regenerated to match the dark bronze and gold Sphinxclaw style."
        ]
      },
      {
        "category": "Server & Performance",
        "entries": [
          "Game assets reduced from 203 MB to 146 MB via WebP conversion and oversized image resizing.",
          "Monthly activity rollup: pre-aggregated analytics, bounded daily pruning and 14-day presence retention replace unbounded table scans.",
          "Equipment custody conflicts in co-op entry now return 400 instead of 503.",
          "Edge bundles regenerated from the shared combat engine after all stat merges."
        ]
      },
      {
        "category": "Bug Fixes",
        "entries": [
          "Fixed cross-character scouting: stale pending from one character no longer blocks scouting for others on the same account.",
          "Fixed post-migration scouting: characters that progressed naturally after the migration are no longer flagged for reconciliation.",
          "Fixed 17 type errors, save loading failures for changed Alchemy recipes and broken Hexweaver player skills after the synthetic kit change.",
          "Fixed event claim-all button appearing when only non-milestone rewards are ready.",
          "Fixed guild bank donate button stuck disabled by transient bank snapshot failures. Retry button added to the warning banner.",
          "Fixed missing CraftedGearInstance records for regional chest equipment drops.",
          "Fixed cosmetic set name color saving via the correct server path. Luxe set equip retries on readback failure.",
          "Fixed Next Steps recommending monsters outside Easy difficulty.",
          "Fixed EffectGem chest drop missing after recent function rewrites."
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
  WHERE platform IN ('android','ios') AND version='2.0.7'
   AND is_published=false AND published_at='2099-01-01T00:00:00Z'::timestamptz
   AND title='Frostmarch, Leaderboards & Gem Rerolls'
   AND jsonb_typeof(highlights)='array'
   AND jsonb_array_length(highlights)=13
   AND highlights->12->>'kind'='detailed-patch-notes-v1') <> 2
 THEN RAISE EXCEPTION '2.0.7 unpublished release-note verification failed'; END IF;
END $verify$;
COMMIT;
-- Publication is a separate, platform-specific action AFTER production QA
-- and store availability. Both is_published and published_at must be set.
