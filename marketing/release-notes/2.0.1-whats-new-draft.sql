-- Veldryn 2.0.1: UNPUBLISHED release-note data draft, not a schema migration.
-- Manual release-manager application after checking the final signed build and
-- production feature scope against 2.0.1.md. Never publish by running this file.
-- No app_release_policy, grants, RLS or gameplay changes.
BEGIN;
LOCK TABLE public.app_release_notes IN SHARE ROW EXCLUSIVE MODE;
DO $guard$
BEGIN
 IF EXISTS (SELECT 1 FROM public.app_release_notes
  WHERE platform IN ('android','ios') AND version='2.0.1' AND is_published=true)
 THEN RAISE EXCEPTION 'Refusing to overwrite published 2.0.1 release notes'; END IF;
END $guard$;
INSERT INTO public.app_release_notes
 (platform,version,title,highlights,published_at,is_published,updated_at)
SELECT platform,'2.0.1','Refinements & Improvements',
 $notes$[
  "Frostfall: Aurora Hollow has tougher higher tiers, optional elite encounters and 50% more dungeon rewards.",
  "Combat: Improved regional enemy and boss balance, Combat XP consistency and activity loadout selection.",
  "Gem economy: Ordinary gem and legacy shard drop rates reduced by 75%; existing gems are preserved.",
  "Guilds: Fixed the Guild screen crash and improved Winter Hearth donation rewards.",
  "Crafting & inventory: Improved batch queuing, restored category filters and expanded Resource Codex access.",
  "Companions: Improved the Companion Hub, guides and independent starter unlocks.",
  "Quality of life: Dedicated Stats and Abilities screens, clearer mobile layouts and additional stability fixes.",
  {
    "kind": "detailed-patch-notes-v1",
    "sections": [
      {
        "category": "Loot & Drop Rates",
        "entries": [
          "Ordinary Grade I raw gem drops reduced by 75%: Asterfall base chances 0.4–0.6% → 0.1–0.15%; Sunscar standard chance 0.1875% → 0.046875%.",
          "Ordinary Ember, Ward and Vitality Shards: base drop chance 0.4% → 0.1% each.",
          "Elite, boss and dungeon gem odds, pity and weekly earned gem caches are unchanged by this adjustment. Existing gem holdings are preserved.",
          "Updated regional and Gem Codex drop information to match the revised rates."
        ]
      },
      {
        "category": "Economy & Gold",
        "entries": [
          "Winter Hearth log donations award 1 Gold and 1–6 Woodcutting XP per log (tiers 1–6 respectively).",
          "Improved consistency of Winter Hearth personal donation rewards."
        ]
      },
      {
        "category": "Combat & Skills",
        "entries": [
          "Rebalanced regional ordinary hunts and story bosses, including enemy scaling across equipment tiers and character roles.",
          "Improved consistency of Combat XP progression.",
          "Improved automatic activity loadout routing."
        ]
      },
      {
        "category": "Crafting & Gathering",
        "entries": [
          "Unified crafting batch selection and queue controls, including resource requirement displays.",
          "Material inspection is available from more crafting recipes, gathering drops and tool recipes without losing the originating recipe selection."
        ]
      },
      {
        "category": "Equipment & Companions",
        "entries": [
          "Improved Companion Hub guides, navigation and accessibility.",
          "Corrected independent starter companion unlocks.",
          "Corrected several equipment artwork and catalogue display issues."
        ]
      },
      {
        "category": "Content & Events",
        "entries": [
          "Aurora Hollow Tier 1 enemy attack reduced by 5%; boss attack reduced by 10%. Higher tiers and deeper rooms scale more strongly.",
          "Warmth has stronger consequences at higher Frostfall tiers.",
          "Added optional deeper elite encounters featuring an interruptible frost ability.",
          "Frostfall dungeon rewards increased by 50% for new eligible runs; daily rewarded-clear limits remain unchanged and practice runs award no currency.",
          "Improved Frostfall reward previews and visibility of remaining daily rewarded clears."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "entries": [
          "Separated Stats and Abilities into dedicated screens for easier character building.",
          "Restored inventory category filters.",
          "Expanded Resource Codex details with acquisition sources, drop chances, crafting uses and owned quantities.",
          "Restored solid backgrounds on login and character creation panels.",
          "Improved compact mobile layouts, readability, touch targets and combat portrait presentation.",
          "Restored Dungeon Candy artwork in active bonus displays.",
          "Improved regional story objective navigation."
        ]
      },
      {
        "category": "Server & Performance",
        "entries": [
          "Improved account synchronization diagnostics and mobile platform compatibility.",
          "Improved account authentication and deletion handling."
        ]
      },
      {
        "category": "Bug Fixes",
        "entries": [
          "Fixed a crash when opening the Guild screen.",
          "Improved stackable reward distribution to prevent incorrect grants across duplicate stacks.",
          "Corrected several activity routing and navigation issues."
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
  WHERE platform IN ('android','ios') AND version='2.0.1'
   AND is_published=false AND published_at='2099-01-01T00:00:00Z'::timestamptz
   AND title='Refinements & Improvements'
   AND jsonb_typeof(highlights)='array'
   AND jsonb_array_length(highlights)=8
   AND highlights->7->>'kind'='detailed-patch-notes-v1') <> 2
 THEN RAISE EXCEPTION '2.0.1 unpublished release-note verification failed'; END IF;
END $verify$;
COMMIT;
-- Publication is a separate, platform-specific action AFTER production QA
-- and store availability. Both is_published and published_at must be set.
