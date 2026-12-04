-- Veldryn Android 1.2.0 release-control draft.
-- REVIEW ONLY. This file intentionally lives under docs/operations/sql-drafts
-- and must not be picked up by normal Supabase migration tooling.
--
-- Phase A: only after the exact signed 1.2.0 AAB is accepted and available on
-- the intended Play track. Keep 1.0.13 supported while store propagation and
-- initial rollout are observed.
--
-- Phase B: only after Play availability and production acceptance are confirmed.
-- Publish the notes and require 1.2.0.
--
-- Never run both phases blindly. Read back state between phases.

-- =====================================================================
-- PHASE A — advertise 1.2.0, keep 1.0.13 minimum
-- =====================================================================
begin;

do $guard$
begin
  if not exists (
    select 1
    from public.app_release_policy
    where platform = 'android'
      and latest_version = '1.0.13'
      and minimum_version = '1.0.13'
      and maintenance_mode = false
  ) then
    raise exception 'ANDROID_RELEASE_POLICY_BASELINE_CHANGED';
  end if;

  if exists (
    select 1
    from public.app_release_notes
    where platform = 'android'
      and version = '1.2.0'
      and is_published
  ) then
    raise exception 'ANDROID_1_2_0_NOTES_ALREADY_PUBLISHED';
  end if;
end
$guard$;

insert into public.app_release_notes (
  platform, version, title, highlights, is_published, published_at, updated_at
)
values (
  'android',
  '1.2.0',
  'Refined Adventures',
  jsonb_build_array(
    'Frostfall features refined snowfall, seasonal loading artwork and festive music, Winter Hearth scaling and clearer reward details.',
    'Home, World, Character, gathering, storage, Settings, Faith, pets and quests use more compact, readable mobile layouts.',
    'Dungeon preparation is clearer, rewards are easier to inspect and reward totals are simpler to understand.',
    'Crafting and equipment screens provide clearer recipe, rarity, quality and bonus-roll information.',
    'A dedicated Journal and unified recurring quests make story progress and routine rewards easier to manage.',
    'Out-of-combat HP recovery and several stale-state and reward presentation paths are more reliable.',
    'Reduced redundant social, guild and dungeon requests improve everyday server efficiency.',
    jsonb_build_object(
      'kind','detailed-patch-notes-v1',
      'sections',jsonb_build_array(
        jsonb_build_object(
          'category','Combat & Skills',
          'entries',jsonb_build_array(
            'Out-of-combat passive HP recovery now progresses on a consistent five-minute cadence while preserving activity and character-specific state.',
            'Faith queue handling more reliably preserves reserved resources and can use the available Holy Water needed for queued practice.',
            'Seasonal XP settlement and previews were tightened so completion timing and eligible bonuses remain consistent across supported activities.'
          )
        ),
        jsonb_build_object(
          'category','Crafting & Gathering',
          'entries',jsonb_build_array(
            'Equipment crafting now uses a more compact production layout with clearer quantity, cost and action grouping.',
            'Cooking and Alchemy recipe rows are easier to scan on smaller phones and at larger text sizes.',
            'Recipe search and filtering were consolidated to make large recipe lists easier to navigate, including craftable ingots.',
            'Mining, Woodcutting and Fishing tool panels use a compact tier selector with clearer equipped and locked states.',
            'Equipment recipe details expose rarity, quality and possible bonus rolls more directly.'
          )
        ),
        jsonb_build_object(
          'category','Equipment & Companions',
          'entries',jsonb_build_array(
            'Equipment inspection and crafting details received clearer base-stat, rarity, quality and bonus-roll presentation.',
            'Companion Trial and Expedition team pickers provide clearer portraits, roles, affinities, power information and save feedback.',
            'Event pet and cosmetic reward inspection more clearly explains gameplay bonuses or cosmetic-only status where applicable.'
          )
        ),
        jsonb_build_object(
          'category','Content & Events',
          'entries',jsonb_build_array(
            'Frostfall uses server-owned activation and claim windows. Seasonal loading artwork and festive startup and town music follow the published festival schedule.',
            'Winter Hearth launch logic, guild-size goal scaling, contribution presentation and seasonal bonus handling received additional release safeguards.',
            'Frostfall event and Aurora Hollow surfaces received refined snowfall, icy accents and improved combat readability.',
            'Seasonal reward inspection was expanded across event trails, reward cards and milestone details.',
            'Sunscar ordinary hunts have more distinct material specialties and alternate sources; combat stats, direct gold and XP are unchanged.',
            'Christmas Lights, Frostbell Tokens and Aurora Chimes have distinct artwork, and missing material and Bondstone icons were corrected.'
          )
        ),
        jsonb_build_object(
          'category','UI & Quality of Life',
          'entries',jsonb_build_array(
            'Home, World, Character, gathering and storage headers were compacted for better use of mobile screen space.',
            'Quest, Settings, Faith and pet screens received additional layout polish and clearer navigation.',
            'Personal quest rewards use a more direct one-tap claim flow while retaining non-blocking reward feedback.',
            'The Journal is a standalone story and records destination; daily, weekly and monthly recurring quests are grouped in Quests.',
            'Event, Guild Token and Dungeon Marks shops group rewards by category with clearer rarity and purchase details.',
            'Profile customization separates identity, appearance and showcase controls into a more organized wardrobe.',
            'Dungeon preparation presents key information more directly, with rewards and drop rates available without an extra disclosure step.',
            'German, Spanish and Russian localization coverage and responsive text handling were expanded across recent screens.'
          )
        ),
        jsonb_build_object(
          'category','Server & Performance',
          'entries',jsonb_build_array(
            'Social notification polling batches friend requests, invitations and chat attention into one authenticated snapshot and adapts polling frequency to account activity.',
            'Repeated guild membership lookups can be coalesced instead of issuing duplicate simultaneous requests.',
            'Idle dungeon worker scans, redundant safety-presence updates, repeated reminder registrations and unnecessary Q-Mode probes were reduced.',
            'Guild project reward attention and board detail reads were consolidated.'
          )
        ),
        jsonb_build_object(
          'category','Bug Fixes',
          'entries',jsonb_build_array(
            'Fixed several reward-detail scrolling and inspection edge cases.',
            'Improved stale refresh handling so temporary network failures do not silently allow outdated seasonal actions.',
            'Strengthened Faith reservation recovery across interrupted or queued actions.',
            'Improved compact-layout behavior and text wrapping across localized interfaces.',
            'Corrected several seasonal timing, XP and reward-display edge cases found during release validation.'
          )
        )
      )
    )
  ),
  false,
  null,
  clock_timestamp()
)
on conflict (platform, version) do update
set title = excluded.title,
    highlights = excluded.highlights,
    updated_at = clock_timestamp()
where public.app_release_notes.is_published = false;

update public.app_release_policy
set latest_version = '1.2.0',
    minimum_version = '1.0.13',
    force_after = null,
    maintenance_mode = false,
    updated_at = clock_timestamp()
where platform = 'android'
  and latest_version = '1.0.13'
  and minimum_version = '1.0.13'
  and maintenance_mode = false;

do $verify$
begin
  if not exists (
    select 1 from public.app_release_policy
    where platform='android'
      and latest_version='1.2.0'
      and minimum_version='1.0.13'
      and maintenance_mode=false
  ) then
    raise exception 'ANDROID_1_2_0_PHASE_A_FAILED';
  end if;

  if not exists (
    select 1 from public.app_release_notes
    where platform='android'
      and version='1.2.0'
      and is_published=false
      and published_at is null
  ) then
    raise exception 'ANDROID_1_2_0_DRAFT_NOTES_FAILED';
  end if;
end
$verify$;

commit;

-- READ BACK AND OBSERVE BEFORE PHASE B:
-- select platform,latest_version,minimum_version,force_after,maintenance_mode,updated_at
-- from public.app_release_policy where platform='android';
-- select platform,version,title,is_published,published_at,updated_at
-- from public.app_release_notes where platform='android' and version='1.2.0';

-- =====================================================================
-- PHASE B — publish notes and require 1.2.0
-- =====================================================================
-- Run only after the exact accepted AAB is confirmed available to the target
-- Play audience and Phase A production telemetry is healthy.
--
-- begin;
--
-- do $guard$
-- begin
--   if not exists (
--     select 1 from public.app_release_policy
--     where platform='android'
--       and latest_version='1.2.0'
--       and minimum_version='1.0.13'
--       and maintenance_mode=false
--   ) then
--     raise exception 'ANDROID_1_2_0_PHASE_A_BASELINE_CHANGED';
--   end if;
--
--   if not exists (
--     select 1 from public.app_release_notes
--     where platform='android'
--       and version='1.2.0'
--       and is_published=false
--       and published_at is null
--   ) then
--     raise exception 'ANDROID_1_2_0_DRAFT_NOTES_STATE_CHANGED';
--   end if;
-- end
-- $guard$;
--
-- update public.app_release_notes
-- set is_published=true,
--     published_at=clock_timestamp(),
--     updated_at=clock_timestamp()
-- where platform='android'
--   and version='1.2.0'
--   and is_published=false
--   and published_at is null;
--
-- update public.app_release_policy
-- set minimum_version='1.2.0',
--     force_after=null,
--     maintenance_mode=false,
--     updated_at=clock_timestamp()
-- where platform='android'
--   and latest_version='1.2.0'
--   and minimum_version='1.0.13'
--   and maintenance_mode=false;
--
-- do $verify$
-- begin
--   if not exists (
--     select 1 from public.app_release_policy
--     where platform='android'
--       and latest_version='1.2.0'
--       and minimum_version='1.2.0'
--       and maintenance_mode=false
--   ) then
--     raise exception 'ANDROID_1_2_0_PHASE_B_POLICY_FAILED';
--   end if;
--
--   if not exists (
--     select 1 from public.app_release_notes
--     where platform='android'
--       and version='1.2.0'
--       and is_published=true
--       and published_at is not null
--   ) then
--     raise exception 'ANDROID_1_2_0_PHASE_B_NOTES_FAILED';
--   end if;
-- end
-- $verify$;
--
-- commit;
