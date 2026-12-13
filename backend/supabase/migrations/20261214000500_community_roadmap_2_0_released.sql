-- Mark the shipped 2.0 roadmap items as released, and record which version
-- delivered each. All nine were still in_progress after 2.0.0 shipped on
-- 2026-12-08, so the in-app roadmap showed "iOS Release — in progress" to
-- players reading it on iOS.
--
-- release_version has been NULL on every row since the table was created; this
-- is the first use of it, so these rows set the convention: the version that
-- delivered the item.
--
-- The roadmap screen groups by status into tabs, so this moves all nine into
-- the Released tab and leaves In Progress empty. That is accurate -- 2.0 is
-- done and 2.1 has not started -- and the screen already has an empty state.
update public.community_roadmap_features
set status = 'released',
    release_version = '2.0.0',
    updated_at = now()
where id in (
  'veldryn_2_0',
  'ios_release',
  'class_combat_refinement',
  'enemies_bosses_2_0',
  'equipment_crafting_2_0',
  'gathering_crafting_2_0',
  'adventurers_codex'
)
  and status = 'in_progress';

-- Exploration 2.0 and the interface/onboarding work were not finished at the
-- 2.0.0 launch: account-wide Scouting landed in 2.0.1, the Missions tab and the
-- rebuilt tutorial in 2.0.2. Credit those to the version that completed them.
update public.community_roadmap_features
set status = 'released',
    release_version = '2.0.2',
    updated_at = now()
where id in ('exploration_expansion', 'interface_onboarding_2_0')
  and status = 'in_progress';
