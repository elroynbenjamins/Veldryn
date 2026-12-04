-- VELDRYN 2.0.0 What's New — UNPUBLISHED DRAFT ONLY.
-- Manual application only after release manager verifies the final scope.
-- Not a migration; does not publish notes or change app_release_policy.
BEGIN;
DO $already_published$
BEGIN
 IF EXISTS (SELECT 1 FROM public.app_release_notes
            WHERE platform='android' AND version='2.0.0' AND is_published=true)
 THEN RAISE EXCEPTION 'Refusing to modify published 2.0.0 android notes'; END IF;
 IF EXISTS (SELECT 1 FROM public.app_release_notes
            WHERE platform='ios' AND version='2.0.0' AND is_published=true)
 THEN RAISE EXCEPTION 'Refusing to modify published 2.0.0 ios notes'; END IF;
END $already_published$;

-- Android 2.0.0
INSERT INTO public.app_release_notes
 (platform, version, title, highlights, published_at, is_published, updated_at)
VALUES
 ('android','2.0.0','Now on iOS & Combat 2.0',jsonb_build_array(
  'iOS Launch: Veldryn is now available on iPhone and iPad with Apple sign-in and universal progress.',
  'Combat 2.0: Elemental effects, three-frame animations, persistent status overlays and seven authored boss tells.',
  'Equipment Overhaul: Over 200 new items across 12 set families with dedicated artwork, stat bonuses and threshold set effects.',
  'Exploration & Scouting: Expanded companion-driven expeditions with refined economy, online reviews and custody tracking.',
  'Redesigned UI: Every screen rebuilt for clarity — compact headers, one-tap quest claims, wardrobe, journal and grouped reward shops.',
  'Tutorials: Rebuilt starter experience, companion guides and Help navigation for smoother first hours.',
  'Frostfall: Refined visuals, Winter Hearth improvements, Frostbell Herald and clearer seasonal rewards.',
  'Performance: Fewer server round trips, pinned Edge regions, receipt retention and faster loading.',
  jsonb_build_object(
   'kind','detailed-patch-notes-v1',
   'sections',jsonb_build_array(
    jsonb_build_object('category','Combat & Skills','entries',jsonb_build_array(
     'Combat 2.0: elemental damage types with three-frame playback animations (anticipation, impact, dissipation).',
     'Persistent status effects projected from verified actor snapshots in a fixed-height overlay.',
     'Seven authored boss tells visible during validated boss combat replay projection.',
     'Unified Healing & Shielding stat combines healing bonus with shield scaling.',
     'Out-of-combat HP recovery: consistent five-minute cadence.',
     'Faith queue: more reliable resource reservation and Holy Water usage.'
    )),
    jsonb_build_object('category','Equipment & Companions','entries',jsonb_build_array(
     '200+ Equipment v2 items spanning 12 families with dedicated WebP artwork and runtime art registry.',
     'Set threshold bonuses (2-piece through full-set) with static stat or reactive engine effects.',
     'Clearer base-stat, rarity, quality and bonus-roll inspection.',
     'Companion team pickers: clearer portraits, roles, affinities, power and save feedback.',
     'Companion expedition custody preserved across runtime and scouting dispatch.'
    )),
    jsonb_build_object('category','Crafting & Gathering','entries',jsonb_build_array(
     'Private exact-ID material icon registry with existing-art fallback.',
     'Blueprint artwork shown with master recipe requirements.',
     'Compact production layout with clearer quantity, cost and action grouping.',
     'Improved recipe scanning on smaller phones and larger text sizes.'
    )),
    jsonb_build_object('category','Content & Events','entries',jsonb_build_array(
     'Frostfall: refined snowfall, icy accents and combat readability in Aurora Hollow.',
     'Frostbell Herald guild boss artwork bundled for frostfall raid.',
     'Seasonal reputation rebalance and bulk crafting allowance.',
     'Clearer surplus-resource exchange eligibility, settlement and retry feedback.'
    )),
    jsonb_build_object('category','UI & Quality of Life','entries',jsonb_build_array(
     'Every major screen rebuilt: Home, World, Character, gathering, storage, Settings, Faith, pets, quests, crafting, equipment, dungeons.',
     'Profile wardrobe with account-wide title receipts from investigation evidence.',
     'Journal separated with unified recurring quest handling.',
     'One-tap quest claims with non-blocking reward receipts.',
     'Grouped reward shop catalogues for seasonal and event purchases.',
     'Compact activity queue with immediate task switching.',
     'German, Spanish and Russian localization expanded across redesigned screens.'
    )),
    jsonb_build_object('category','Server & Performance','entries',jsonb_build_array(
     'Online gateway round trips cut, Edge region pinned for lower latency.',
     'Receipt retention for completed purchases across network failures.',
     'Social notification polling batched into one authenticated snapshot.',
     'Reduced guild lookups, idle dungeon scans and Q-Mode probes.'
    )),
    jsonb_build_object('category','Bug Fixes','entries',jsonb_build_array(
     'Fixed Frostfall offline reward summary, frame-safe rendering and exchange layout.',
     'Fixed guild raid personal contribution cap.',
     'Fixed negative currency banner in event hub.',
     'Fixed shared equipment artwork resolution across EQ2 items.',
     'Corrected Exploration skill ID in Guide topic navigation.'
    ))
   )
  )
 ),now(),false,now())
ON CONFLICT(platform,version) DO UPDATE
 SET title=excluded.title, highlights=excluded.highlights, updated_at=now()
 WHERE public.app_release_notes.is_published=false;

-- iOS 2.0.0 (first release — same content)
INSERT INTO public.app_release_notes
 (platform, version, title, highlights, published_at, is_published, updated_at)
VALUES
 ('ios','2.0.0','Welcome to Veldryn',jsonb_build_array(
  'Welcome to Veldryn on iOS! Play on iPhone and iPad with Apple sign-in and universal progress.',
  'Combat 2.0: Elemental effects, three-frame animations, persistent status overlays and seven authored boss tells.',
  'Equipment Overhaul: Over 200 new items across 12 set families with dedicated artwork, stat bonuses and threshold set effects.',
  'Exploration & Scouting: Expanded companion-driven expeditions with refined economy, online reviews and custody tracking.',
  'Redesigned UI: Every screen rebuilt for clarity — compact headers, one-tap quest claims, wardrobe, journal and grouped reward shops.',
  'Tutorials: Rebuilt starter experience, companion guides and Help navigation for smoother first hours.',
  'Frostfall: Refined visuals, Winter Hearth improvements, Frostbell Herald and clearer seasonal rewards.',
  'Performance: Fewer server round trips, pinned Edge regions, receipt retention and faster loading.',
  jsonb_build_object(
   'kind','detailed-patch-notes-v1',
   'sections',jsonb_build_array(
    jsonb_build_object('category','Combat & Skills','entries',jsonb_build_array(
     'Combat 2.0: elemental damage types with three-frame playback animations (anticipation, impact, dissipation).',
     'Persistent status effects projected from verified actor snapshots in a fixed-height overlay.',
     'Seven authored boss tells visible during validated boss combat replay projection.',
     'Unified Healing & Shielding stat combines healing bonus with shield scaling.',
     'Out-of-combat HP recovery: consistent five-minute cadence.',
     'Faith queue: more reliable resource reservation and Holy Water usage.'
    )),
    jsonb_build_object('category','Equipment & Companions','entries',jsonb_build_array(
     '200+ Equipment v2 items spanning 12 families with dedicated WebP artwork and runtime art registry.',
     'Set threshold bonuses (2-piece through full-set) with static stat or reactive engine effects.',
     'Clearer base-stat, rarity, quality and bonus-roll inspection.',
     'Companion team pickers: clearer portraits, roles, affinities, power and save feedback.',
     'Companion expedition custody preserved across runtime and scouting dispatch.'
    )),
    jsonb_build_object('category','Crafting & Gathering','entries',jsonb_build_array(
     'Private exact-ID material icon registry with existing-art fallback.',
     'Blueprint artwork shown with master recipe requirements.',
     'Compact production layout with clearer quantity, cost and action grouping.',
     'Improved recipe scanning on smaller phones and larger text sizes.'
    )),
    jsonb_build_object('category','Content & Events','entries',jsonb_build_array(
     'Frostfall: refined snowfall, icy accents and combat readability in Aurora Hollow.',
     'Frostbell Herald guild boss artwork bundled for frostfall raid.',
     'Seasonal reputation rebalance and bulk crafting allowance.',
     'Clearer surplus-resource exchange eligibility, settlement and retry feedback.'
    )),
    jsonb_build_object('category','UI & Quality of Life','entries',jsonb_build_array(
     'Every major screen rebuilt: Home, World, Character, gathering, storage, Settings, Faith, pets, quests, crafting, equipment, dungeons.',
     'Profile wardrobe with account-wide title receipts from investigation evidence.',
     'Journal separated with unified recurring quest handling.',
     'One-tap quest claims with non-blocking reward receipts.',
     'Grouped reward shop catalogues for seasonal and event purchases.',
     'Compact activity queue with immediate task switching.',
     'German, Spanish and Russian localization expanded across redesigned screens.'
    )),
    jsonb_build_object('category','Server & Performance','entries',jsonb_build_array(
     'Online gateway round trips cut, Edge region pinned for lower latency.',
     'Receipt retention for completed purchases across network failures.',
     'Social notification polling batched into one authenticated snapshot.',
     'Reduced guild lookups, idle dungeon scans and Q-Mode probes.'
    )),
    jsonb_build_object('category','Bug Fixes','entries',jsonb_build_array(
     'Fixed Frostfall offline reward summary, frame-safe rendering and exchange layout.',
     'Fixed guild raid personal contribution cap.',
     'Fixed negative currency banner in event hub.',
     'Fixed shared equipment artwork resolution across EQ2 items.',
     'Corrected Exploration skill ID in Guide topic navigation.'
    ))
   )
  )
 ),now(),false,now())
ON CONFLICT(platform,version) DO UPDATE
 SET title=excluded.title, highlights=excluded.highlights, updated_at=now()
 WHERE public.app_release_notes.is_published=false;

-- Verify both rows exist unpublished
DO $verify$
BEGIN
 IF NOT EXISTS (
   SELECT 1 FROM public.app_release_notes
    WHERE platform='android' AND version='2.0.0'
      AND title='Now on iOS & Combat 2.0' AND is_published=false
 ) THEN RAISE EXCEPTION 'Unpublished android 2.0.0 release note verification failed'; END IF;
 IF NOT EXISTS (
   SELECT 1 FROM public.app_release_notes
    WHERE platform='ios' AND version='2.0.0'
      AND title='Welcome to Veldryn' AND is_published=false
 ) THEN RAISE EXCEPTION 'Unpublished ios 2.0.0 release note verification failed'; END IF;
END $verify$;
COMMIT;
-- Publication is a separate explicitly approved action after store availability.
