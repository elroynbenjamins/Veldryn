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
SELECT platform,'2.0.1','Refinements & Fixes',
 $notes$[
  "Scouting now uses account-wide Exploration and requires companions for new dispatches; starter recruitment happens earlier.",
  "Aurora Hollow: 50% more eligible rewards, optional elite encounters and revised difficulty scaling.",
  "Ordinary Grade I gem and legacy shard drop rates reduced by 75%; existing holdings are unchanged.",
  "Corrected character-unlock skill totals, Gear pouch handling, crafting capacity and queued activity transitions.",
  "Refreshed existing profile portraits, guild progression borders and gathering tool blueprint icons.",
  "Improved Guild Hall and raid recovery, player blocking/reporting, and Winter Hearth donation rewards.",
  "Fixed premature solo dungeon replay dismissal and improved account switching, request efficiency and mobile controls.",
  {
    "kind": "detailed-patch-notes-v1",
    "sections": [
      {
        "category": "Loot & Drop Rates",
        "entries": [
          "Ordinary Grade I raw gem drops reduced by 75%: Asterfall base chances 0.4–0.6% → 0.1–0.15%; Sunscar standard chance 0.1875% → 0.046875%.",
          "Ordinary Ember, Ward and Vitality Shards: base drop chance 0.4% → 0.1% each.",
          "Elite, boss and dungeon gem odds, pity and guaranteed weekly gem caches remain unchanged by this adjustment. Existing gem holdings are preserved.",
          "Updated gem drop information to match revised rates."
        ]
      },
      {
        "category": "Economy & Gold",
        "entries": [
          "Winter Hearth log donations award 1 Gold and 1–6 Woodcutting XP per log (tiers 1–6 respectively).",
          "Corrected personal Winter Hearth donation reward handling."
        ]
      },
      {
        "category": "Combat & Skills",
        "entries": [
          "Adjusted regional hunt and story boss balance across equipment tiers and roles.",
          "Corrected Combat XP consistency and automatic activity loadout routing.",
          "Character-unlock skill totals now count account-wide Faith and Exploration once each, and combined Combat once per character. The 250/800 thresholds are unchanged."
        ]
      },
      {
        "category": "Crafting & Gathering",
        "entries": [
          "Unified crafting batch Start/Queue controls and prevented duplicate submissions.",
          "Corrected Processing and Alchemy queue capacity checks and automatic activity handoffs.",
          "Added material inspection from more recipes and gathering drops, preserving the selected recipe.",
          "Added dedicated T2–T5 gathering tool blueprint artwork."
        ]
      },
      {
        "category": "Equipment & Companions",
        "entries": [
          "Corrected novice gear progression and Equip All handling across storage locations; displaced gear returns to the Gear pouch first when space permits.",
          "Corrected independent starter companion unlocks and made the first starter available after the first two story claims.",
          "Improved companion recruitment through regional Scouting and Monster Mastery."
        ]
      },
      {
        "category": "Content & Events",
        "entries": [
          "Account-wide Scouting replaces legacy personal Exploration activities. New dispatches require a companion, and the tutorial now recruits one before the first dispatch.",
          "Existing Exploration progress and outstanding eligible reports are preserved through the transition.",
          "Aurora Hollow Tier 1 enemy attack reduced by 5%; boss attack reduced by 10%. Higher tiers and deeper rooms scale more strongly.",
          "Warmth has stronger consequences at higher Frostfall tiers; added optional deeper elite encounters with an interruptible frost ability.",
          "Eligible new Aurora Hollow runs award 50% more dungeon rewards; daily rewarded-clear limits are unchanged and practice runs award no currency.",
          "Improved Frostfall reward previews and remaining daily rewarded-clear indicators."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "entries": [
          "Separated Stats and Abilities into dedicated screens.",
          "Restored inventory category filters and expanded Resource Codex acquisition, drop chance, crafting-use and ownership details.",
          "Refreshed existing starter, dungeon and Veilbreak profile portraits and eight guild progression borders.",
          "Corrected guild card background alignment and removed redundant guild creation heading.",
          "Added compact contextual item actions and improved quantity-aware sale and transfer controls.",
          "Added account creation date to profile showcases.",
          "Improved the Store shortcut; Settings and Discord now share a row on the Account screen.",
          "Corrected Bestiary heading capitalization and obsolete equipment material labels.",
          "Restored Dungeon Candy artwork in active bonuses and improved regional story navigation."
        ]
      },
      {
        "category": "Server & Performance",
        "entries": [
          "Reduced redundant overlapping authentication, Guild and event requests; improved dungeon entry request coordination.",
          "Improved account switching, stale authentication handling and social request isolation."
        ]
      },
      {
        "category": "Bug Fixes",
        "entries": [
          "Fixed Guild screen crash paths and improved Guild Raid, treasury, bank, shop and Hall recovery.",
          "Improved guild creation error feedback when an account must be linked.",
          "Fixed premature solo dungeon replay dismissal and duplicate route actions.",
          "Improved queue validation and handling of invalid or unavailable activities.",
          "Improved player block/report confirmations and chat safety state.",
          "Corrected stackable reward distribution across duplicate stacks.",
          "Corrected gameplay loading after the Scouting transition."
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
   AND title='Refinements & Fixes'
   AND jsonb_typeof(highlights)='array'
   AND jsonb_array_length(highlights)=8
   AND highlights->7->>'kind'='detailed-patch-notes-v1') <> 2
 THEN RAISE EXCEPTION '2.0.1 unpublished release-note verification failed'; END IF;
END $verify$;
COMMIT;
-- Publication is a separate, platform-specific action AFTER production QA
-- and store availability. Both is_published and published_at must be set.
