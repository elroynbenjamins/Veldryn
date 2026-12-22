-- Player-facing 2.0.3 release notes for both platforms.
-- Inserted unpublished on purpose: publication stays with the explicit
-- release-launch step, as with every prior version.
--
-- highlights is the short, friendly What's New list shown first. Its final
-- element is the detailed-patch-notes-v1 block the Details view expands.
insert into public.app_release_notes (platform, version, title, highlights, is_published)
select
  platform,
  '2.0.3',
  'Specialization & Quality of Life',
  jsonb_build_array(
    'Stat Tree: All nine classes now have three distinct gem-inspired keystone effects.',
    'Gathering: Rebalanced tool speed, XP and rarity bonuses across tiers.',
    'Dungeons: Improved Run Again and party requeuing.',
    'Profiles: Fixed clipped frames, duplicate cosmetics and preview inconsistencies.',
    'Improved activity handling, performance and stability.',
    $json${
      "kind": "detailed-patch-notes-v1",
      "sections": [
        {
          "category": "Combat & Stat Tree",
          "entries": [
            "Reworked keystones across all 27 specialization paths to display gem-inspired effects alongside their stat bonuses.",
            "Fourteen effect families give each class three different keystone choices. Full native gem combat activation is part of 2.0.4.",
            "Improved Stat Tree allocation and active gameplay integration."
          ]
        },
        {
          "category": "Gathering & Crafting",
          "entries": [
            "Rebalanced gathering speed, experience and rarity bonuses on tools.",
            "Improved minimum bonus floors and higher-tier bonus potential."
          ]
        },
        {
          "category": "Dungeons",
          "entries": [
            "Improved Run Again and requeuing with the same party.",
            "Improved dungeon recovery and activity-state handling."
          ]
        },
        {
          "category": "Profiles & Cosmetics",
          "entries": [
            "Corrected decorative frame clipping and duplicate premium wardrobe entries.",
            "Improved consistency between profile previews and public profiles."
          ]
        },
        {
          "category": "Performance & Stability",
          "entries": [
            "Improved activity previews, animations and screen transitions.",
            "Various synchronization, rendering and stability fixes."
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
