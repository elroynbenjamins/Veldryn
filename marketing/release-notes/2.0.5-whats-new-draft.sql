-- Player-facing 2.0.5 release notes for both platforms.
-- Inserted unpublished on purpose: publication stays with the explicit
-- release-launch step, as with every prior version.
--
-- highlights is the short, friendly What's New list shown first. Its final
-- element is the detailed-patch-notes-v1 block the Details view expands.
insert into public.app_release_notes (platform, version, title, highlights, is_published)
select
  platform,
  '2.0.5',
  'Combat Stability & Recovery',
  jsonb_build_array(
    'Improved combat stability and recovery when reopening the game.',
    'Fixed Retaliation and activity queue checkpoint inconsistencies.',
    'Improved combat XP/hour estimates when temporary boosts change.',
    'Improved handling of failed combat previews and reward claims.',
    'Fixed Skills and Talents saving, including loadout selection and locked choices.',
    'Faith, permanent Speed and gathering forecasts now share the corrected gameplay calculations.',
    $json${
      "kind": "detailed-patch-notes-v1",
      "sections": [
        {
          "category": "Combat & Activity Queue",
          "entries": [
            "Fixed an issue where setting a new queue goal could invalidate an active hunt's Retaliation checkpoint.",
            "Queue goal timing and defeat targets are tracked independently from the ongoing combat encounter.",
            "Improved recovery for eligible incomplete combat checkpoints without duplicating rewards or resetting player progress.",
            "When the final queue goal is completed, a continuing hunt retains the actual settled encounter checkpoint."
          ]
        },
        {
          "category": "Stability & Recovery",
          "entries": [
            "Improved startup and combat preview error handling.",
            "Added a recovery experience for combat projections that cannot be displayed safely."
          ]
        },
        {
          "category": "Skill & Loadout Saving",
          "entries": [
            "Only deliberate edits write to the selected server loadout; opening the screen and changing tabs no longer overwrite saved selections.",
            "Improved save confirmation, invalid selection protection, and readback after failed writes. Existing in-combat restrictions remain in place."
          ]
        },
        {
          "category": "Experience & Interface",
          "entries": [
            "Improved combat XP/hour estimates as event candies, daily supplies and guild bonuses change.",
            "Updated mobile runtime dependencies for release compatibility.",
            "Increased profile equipment artwork size and adjusted weapon artwork fit without clipping or obscuring rank and gem indicators."
          ]
        },
        {
          "category": "Character Stats & Activity Rates",
          "entries": [
            "Permanent Speed is capped at 50% and applied through the character stat rather than a second permanent combat multiplier.",
            "Display all selected Faith blessings and permanent activity bonuses. New co-op snapshots carry permanent damage reduction once.",
            "Gathering, combat and crafting forecasts account for applicable current timed bonuses and XP multipliers. Forecasts are current estimates, not a guarantee of an entire offline window.",
            "Group legacy Speed and Ability Power aliases on the Stat Tree and loadout screens without double-counting parallel damage and healing bonuses; retain underlying saved stat keys."
          ]
        },
        {
          "category": "Exploration & Scouting",
          "entries": [
            "Scouting rotating board released with region-based companion expeditions.",
            "Scouting Edge repairs: XP migration corrections, role mismatch fixes and label management improvements.",
            "Exploration XP migration trust and reconciliation improvements."
          ]
        },
        {
          "category": "Dungeons",
          "entries": [
            "Dungeon room transitions now run without delays between completed rooms and the next encounter."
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
