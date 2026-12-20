-- Player-facing 2.0.2 release notes for both platforms.
-- Inserted unpublished on purpose: publication stays with the explicit
-- release-launch step, as with every prior version.
--
-- highlights is the short, friendly What's New list shown first. Its final
-- element is the detailed-patch-notes-v1 block the Details view expands.
--
-- The platform check is widened first. Production already allows 'ios' and has
-- carried ios rows since 2.0.0, but no migration in this repository ever added
-- it, so the constraint was widened out of band and the migration history does
-- not reproduce production. Staging still allows only ('android','other'), which
-- is why inserting the ios row fails there. Widening here idempotently records
-- what production already has and makes this migration work on any environment.
do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.app_release_notes'::regclass
      and conname = 'app_release_notes_platform_check'
      and pg_get_constraintdef(oid) not like '%ios%'
  ) then
    alter table public.app_release_notes
      drop constraint app_release_notes_platform_check;
    alter table public.app_release_notes
      add constraint app_release_notes_platform_check
      check (platform = any (array['android'::text, 'ios'::text, 'other'::text]));
  end if;
end
$$;

insert into public.app_release_notes (platform, version, title, highlights, is_published)
select
  platform,
  '2.0.2',
  'Builds & Loadouts',
  jsonb_build_array(
    'Two Loadouts: Save two complete equipment sets per character and swap between them in one tap. Every account now has both.',
    'Builds 2.0: Your Stat Tree and Skills now save with each build, and the game switches into your boss build when you take on a region boss.',
    'New Offhands: Five defensive offhand types for every class across all five tiers, each fully craftable.',
    'Ward and Penetration are back on armour and weapon rolls. Gear you already own is unchanged.',
    'Missions: Exploration is now Missions, opening straight onto your companion expeditions.',
    'A Clearer Start: The tutorial now tells you what to do next, including setting up food and checking your gear before you travel.',
    'Global Chat: Epic and better crafting results are announced to everyone.',
    'Boss Balance: Fallen Knight and Frost Wyrm difficulty corrected for support classes.',
    $json${
      "kind": "detailed-patch-notes-v1",
      "sections": [
        {
          "category": "Combat & Skills",
          "entries": [
            "Stat Tree and Skills 2.0 are now active, validated server-side.",
            "Stats and skills save per build slot. Two server build slots hold stats and skills; equipment and faith continue to use the client slots.",
            "One-tap saved combat build switching, applied through authoritative commands.",
            "Both build tabs are always visible, and entering a region boss switches to the boss build automatically.",
            "The Stat Tree can now be read and saved during combat.",
            "Stat Tree flat values now match what the Character screen shows.",
            "Stat Tree armour nodes now take the same step as attack. One minor node previously granted four times as much defence.",
            "Accuracy and evasion tree nodes are authored as percentages.",
            "Fallen Knight and Frost Wyrm difficulty corrected. A defensive rework of the protective support sets had traded away attack that support classes could not spare, leaving Dawnkeeper short of the intended win rate at the first story boss; that rework has been reverted."
          ]
        },
        {
          "category": "Equipment & Companions",
          "entries": [
            "Five class-specific defensive offhand archetypes for tiers 1 to 5, with 60 shared offhands covering recipes and exact-copy equipping.",
            "Defensive alternate weapon profiles for ranger, caster and rogue.",
            "Standard armour and weapon rolls versioned to restore Ward and Penetration at slot-scaled budgets. Existing items and receipts stay valid.",
            "Workshop previews now read the actual mint-time roll pools and scaled ranges.",
            "Equipment can be unequipped inline.",
            "The active gear journal connects to the Workshop and respects gear pouch ownership.",
            "Companion mastery modal is more compact and shows current alongside maximum stat bonuses.",
            "Essence artwork added to companion bond reward displays.",
            "Companion guide copy now matches the gameplay that exists, and weekly-only companion guidance is clearer.",
            "Retired unowned legacy equipment artwork."
          ]
        },
        {
          "category": "Crafting & Gathering",
          "entries": [
            "Interactive gathering tool rarity and quality preview.",
            "Smooth shared diminishing returns on gathering tools above 30%.",
            "Crafting materials now process at the level their tier's gear unlocks.",
            "Added a tool crafting tab preview.",
            "Starter gear crafting and journal navigation improved, and the focused tutorial recipe stays open from Skills."
          ]
        },
        {
          "category": "Economy & Gold",
          "entries": [
            "Weekly Frostfall resource bundle prices doubled. Dungeon prices are unchanged.",
            "Gem merging and refinement Gold fees rebalanced."
          ]
        },
        {
          "category": "Content & Events",
          "entries": [
            "Exploration reworked into a Missions tab that opens onto companion expeditions.",
            "Dedicated progressive account Exploration XP curve, with new thresholds and consistent account progression display.",
            "Exploration activity names clarified in all eight supported languages.",
            "Regional Combat remains gated until 2.1."
          ]
        },
        {
          "category": "UI & Quality of Life",
          "entries": [
            "Builds moved into the Loadout Manager.",
            "Character and Journal screens reworked.",
            "Reward highlights redrawn.",
            "Companion hub header layout corrected.",
            "Clearer dungeon entry requirements.",
            "Tutorial copy localized in all eight supported languages.",
            "Character gold identity distinguished from combat power with more restrained accents.",
            "Hunt forecasts are stable and consistent."
          ]
        },
        {
          "category": "Server & Performance",
          "entries": [
            "Authoritative loadout persistence with atomic activation.",
            "Loadouts supported for legacy scoped saves.",
            "Client recovers correctly when loadout saving is unavailable.",
            "Compact skill edge authority guard.",
            "Scouting account pending recovery and mastery XP reports corrected."
          ]
        },
        {
          "category": "Bug Fixes",
          "entries": [
            "Fixed an Inventory text crash and shared activity loadout bindings.",
            "Added safeguards around pending actions.",
            "Corrected the Stormforged motion profile.",
            "Aligned Exploration copy with shared skill wording.",
            "Removed retired companion trial copy from the guide."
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
