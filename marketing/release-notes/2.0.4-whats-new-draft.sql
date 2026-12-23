-- Player-facing 2.0.4 release notes for both platforms.
-- Inserted unpublished on purpose: publication stays with the explicit
-- release-launch step, as with every prior version.
--
-- highlights is the short, friendly What's New list shown first. Its final
-- element is the detailed-patch-notes-v1 block the Details view expands.
insert into public.app_release_notes (platform, version, title, highlights, is_published)
select
  platform,
  '2.0.4',
  'Gems & Exploration',
  jsonb_build_array(
    'Gems 2.0: 21 gem families, refinement, merging and conversion.',
    'New Grade I Effect Gem Chest in the Dungeon Shop.',
    'Gem and keystone combat integration improvements.',
    'Companion Expedition Board: up to six missions, rotating every eight hours.',
    'New recycling recipes and resource economy balancing.',
    'Faster dungeon transitions and automatic recovery.',
    'Tutorial, event artwork and stability fixes.',
    $json${
      "kind": "detailed-patch-notes-v1",
      "sections": [
        {
          "category": "Gems 2.0",
          "entries": [
            "Introducing 21 native gem families, including stat and effect gems.",
            "New unrefined and refined gems, with refinement, merging and conversion options.",
            "Retired legacy gems from ordinary hunt drops and the Codex.",
            "Added the Grade I Effect Gem Chest for 1,000 Dungeon Marks, with equal chances for eligible effect gems."
          ]
        },
        {
          "category": "Combat & Stat Tree",
          "entries": [
            "Gems 2.0 activates native stat and effect gem support.",
            "Improved integration of the existing gem-inspired keystones with regular monster hunting.",
            "Keystone combat effects initially apply to ordinary hunts; the larger class-specific Talent overhaul is not included."
          ]
        },
        {
          "category": "Exploration & Scouting",
          "entries": [
            "New rotating companion Expedition Board under Missions.",
            "Up to six offers refresh every eight hours, with a countdown to the next rotation.",
            "Missions vary by region, requirements, duration and rewards.",
            "Improved account-wide Exploration progression, experience requirements and companion dispatch handling."
          ]
        },
        {
          "category": "Resource Economy & Crafting",
          "entries": [
            "Reduced ordinary hunt drop rates for selected abundant materials and rebalanced their sale values.",
            "Added optional recycling and reclamation recipes that reuse Asterfall materials in Sunscar equipment processing.",
            "Added more uses for surplus materials in guild construction components.",
            "Standard crafting routes remain available; guaranteed boss rewards are unchanged."
          ]
        },
        {
          "category": "Dungeons",
          "entries": [
            "Removed the countdown between completed dungeon rooms and the next encounter.",
            "Added automatic recovery for abandoned solo dungeon locks and eligible untouched event practice reservations.",
            "Improved activity-state and reward protection."
          ]
        },
        {
          "category": "Tutorial & Interface",
          "entries": [
            "Corrected routing for selected tutorial steps and improved long player name display.",
            "Restored the dedicated Frostbell Herald event boss artwork."
          ]
        },
        {
          "category": "Server & Stability",
          "entries": [
            "Improved activity-duration tracking, gameplay synchronization and Exploration migration consistency.",
            "Various interface and backend stability improvements."
          ]
        }
      ]
    }$json$::jsonb
  ),
  false
from (values ('android'), ('ios')) as p(platform)
on conflict (platform, version) do update
set title = excluded.title,
    highlights = excluded.highlights,
    updated_at = now()
where public.app_release_notes.is_published = false;
