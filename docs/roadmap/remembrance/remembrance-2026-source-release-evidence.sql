-- READ ONLY. Aggregate production publication evidence, not an attestation write.
-- The enabled-row update marks are not independently proven first launch times.
-- Any later metadata change requires renewed evidence review, not guessed dates.
with expected(event_id,release_mark,window_start,window_end,grace_end) as (values
 ('EVT_ANNUAL_010_2026',timestamptz '2026-10-10 12:14:50.6233+00',timestamptz '2026-10-10 00:00+00',timestamptz '2026-11-03 00:00+00',timestamptz '2026-11-06 00:00+00'),
 ('EVT_ANNUAL_012_2026',timestamptz '2026-12-03 00:00:00.117635+00',timestamptz '2026-12-03 00:00+00',timestamptz '2026-12-27 00:00+00',timestamptz '2026-12-29 00:00+00')
), catalog(event_id,reward_id) as (values
 ('EVT_ANNUAL_010_2026','EVT_PET_013'),
 ('EVT_ANNUAL_010_2026','EVT_PET_014'),
 ('EVT_ANNUAL_010_2026','EVT_UNIT_007'),
 ('EVT_ANNUAL_010_2026','EVT_UNIT_008'),
 ('EVT_ANNUAL_010_2026','EVT_UNIT_011'),
 ('EVT_ANNUAL_010_2026','emote_lantern_watch'),
 ('EVT_ANNUAL_010_2026','emote_laughing_crow'),
 ('EVT_ANNUAL_010_2026','emote_veil_salute'),
 ('EVT_ANNUAL_010_2026','emote_candle_circle'),
 ('EVT_ANNUAL_010_2026','emote_sleeping_scarecrow'),
 ('EVT_ANNUAL_012_2026','EVT_PET_015'),
 ('EVT_ANNUAL_012_2026','EVT_PET_017'),
 ('EVT_ANNUAL_012_2026','EVT_UNIT_009'),
 ('EVT_ANNUAL_012_2026','EVT_UNIT_012'),
 ('EVT_ANNUAL_012_2026','EVT_UNIT_013'),
 ('EVT_ANNUAL_012_2026','emote_snowbell_ring'),
 ('EVT_ANNUAL_012_2026','emote_frostfall_wave'),
 ('EVT_ANNUAL_012_2026','emote_aurora_chime'),
 ('EVT_ANNUAL_012_2026','emote_cozy_hearth'),
 ('EVT_ANNUAL_012_2026','emote_snowball_attack')
), eligible as materialized (
 select account_id,state->'account' account from public.online_game_states
 where private.remembrance_eligible_receipt_account_2026(account_id)
), owned as (
 select distinct s.account_id, reward#>>'{}' reward_id
 from eligible s cross join lateral (values('unlockedCosmeticPetIds'),('unlockedCombatCompanionIds'),('unlockedEmoteIds')) k(key)
 cross join lateral jsonb_array_elements(case when jsonb_typeof(s.account->k.key)='array' then s.account->k.key else '[]'::jsonb end) reward
), rewards as (
 select c.event_id,c.reward_id,count(o.account_id) owners from catalog c left join owned o using(reward_id)
 group by c.event_id,c.reward_id
), progress as (
 select x.event_id,count(*) filter(where case when jsonb_typeof(s.account#>array['eventProgressById',x.event_id])='number'
  then (s.account#>>array['eventProgressById',x.event_id])::numeric>0 else false end) positive_progress_accounts
 from expected x cross join eligible s group by x.event_id
)
select x.event_id,x.release_mark,l.updated_at observed_updated_at,
 coalesce(l.enabled and l.updated_at=x.release_mark and l.starts_at=x.window_start and l.ends_at=x.window_end
  and l.grace_ends_at=x.grace_end and x.release_mark>=x.window_start and x.release_mark<x.window_end,false) runtime_matches,
 coalesce(p.positive_progress_accounts,0) positive_progress_accounts,
 count(r.reward_id) expected_rewards,count(r.reward_id) filter(where r.owners>0) owned_rewards,
 jsonb_object_agg(r.reward_id,r.owners order by r.reward_id) ownership_counts
from expected x left join public.live_events l using(event_id) left join progress p using(event_id) join rewards r using(event_id)
group by x.event_id,x.release_mark,x.window_start,x.window_end,x.grace_end,l.enabled,l.updated_at,l.starts_at,l.ends_at,l.grace_ends_at,p.positive_progress_accounts
order by x.event_id;
