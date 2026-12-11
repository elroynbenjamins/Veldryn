-- REVIEW CANDIDATE. Do not deploy until the Edge reader and mobile labels accept all keys.
-- Preserves base + food snapshots; no update to existing rows. Progress metric
-- trackedSinceMs is the last observed pre-cutoff state date, NOT a tracking start.
-- Extended capture diagnostics fail closed for the extension, retaining base/food.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
do $$begin
 if clock_timestamp()>=timestamptz '2026-12-31 00:00+00' then raise exception 'chronicle_install_after_cutoff';end if;
 if exists(select 1 from private.remembrance_chronicle_snapshots where season_year=2026) then raise exception 'chronicle_already_frozen';end if;
 if not exists(select 1 from private.remembrance_2026_extended_meta where singleton and backfilled_at is not null and progress_seeded_at is not null) then raise exception 'extended_capture_not_ready';end if;
end$$;
create or replace function private.finalize_remembrance_chronicle_2026()
returns bigint language plpgsql security definer set search_path='' as $$
declare cutoff constant timestamptz:=timestamptz '2026-12-31 00:00:00+00'; captured timestamptz; inserted bigint; completed timestamptz;food_completed timestamptz; extended_ready boolean; skill_ready boolean; scouting_ready boolean; dungeon_ready boolean;
begin
 if clock_timestamp()<cutoff then raise exception 'chronicle_before_cutoff';end if;
 select backfilled_at into completed from private.remembrance_2026_capture where singleton for update;
 if completed is null then raise exception 'chronicle_backfill_incomplete';end if;
 select backfilled_at into food_completed from private.remembrance_2026_food_capture where singleton for update;
 if food_completed is null then raise exception 'chronicle_food_backfill_incomplete';end if;
 -- Bound the barrier; retry in a fresh transaction on lock timeout.
 perform set_config('lock_timeout','2s',true);
 -- Wait for any pre-cutoff progress/receipt transactions before reading capture.
 lock table public.online_game_states,public.server_action_receipts,public.scouting_assignments_v1,public.expedition_runs,public.coop_run_private_state,public.coop_reward_entitlements,public.coop_node_results in share row exclusive mode;
 select coalesce(m.backfilled_at is not null and m.progress_seeded_at is not null
   and not exists(select 1 from private.remembrance_2026_extended_errors where failures>0),false)
 into extended_ready from private.remembrance_2026_extended_meta m where singleton for update;
 select coalesce(s.seeded_at is not null and not exists(select 1 from private.remembrance_2026_skill_errors),false)
 into skill_ready from private.remembrance_2026_skill_capture s where singleton for update;
 select coalesce(s.backfilled_at is not null and not exists(select 1 from private.remembrance_2026_scouting_errors),false)
 into scouting_ready from private.remembrance_2026_scouting_capture s where singleton for update;
 select coalesce(d.backfilled_at is not null and not exists(select 1 from private.remembrance_2026_dungeon_errors),false)
 into dungeon_ready from private.remembrance_2026_dungeon_capture d where singleton for update;
 captured:=clock_timestamp();
 with totals as (
  select account_id,sum(monsters)::bigint monsters,sum(ore)::bigint ore,sum(wood)::bigint wood,sum(fish)::bigint fish,sum(herbs)::bigint herbs
  from private.remembrance_2026_receipt_totals where settled_at<cutoff group by account_id
 ), food_totals as (
  select account_id,sum(portions)::bigint portions from private.remembrance_2026_food_receipts where settled_at<cutoff group by account_id
 ), extended_craft as (
  select account_id,sum(crafting_actions)::bigint n
  from private.remembrance_2026_extended_receipts where extended_ready and settled_at<cutoff group by account_id
 ), extended_duration as (
  select r.account_id,d.key,sum((d.value#>>'{}')::numeric) n
  from private.remembrance_2026_extended_receipts r cross join lateral jsonb_each(r.durations_ms) d
  where extended_ready and r.settled_at<cutoff group by r.account_id,d.key
 ), extended_metrics as (
  select account_id,'craftingActions' key,n::numeric value from extended_craft where n>0
  union all
  select account_id,'activitySeconds',floor(sum(n)/1000) from extended_duration group by account_id
  union all
  select account_id,key||'Seconds',floor(n/1000) from extended_duration where key in
   ('combat','mining','woodcutting','fishing','herbalism','smithing','cooking','tailoring','enchanting','alchemy','faith','training','exploration')
 ), scouting_totals as (
  select account_id,case kind when 'route' then 'explorationRoutesCompleted' when 'survey' then 'explorationSurveysCompleted' when 'camp' then 'companionMissionsCompleted' when 'practice' then 'companionTrainingCompleted' end key,count(*)::bigint n
  from private.remembrance_2026_scouting_claims where scouting_ready and settled_at<cutoff group by account_id,kind
 ), dungeon_totals as (
  select account_id,count(*)::bigint n from private.remembrance_2026_dungeon_runs
  where dungeon_ready and completed_at<cutoff group by account_id
 ), eligible as (
  select u.id,u.created_at,greatest(u.created_at,c.tracked_since,timestamptz '2026-01-01 00:00:00+00') tracked,
    t.monsters,t.ore,t.wood,t.fish,t.herbs,f.portions,greatest(u.created_at,fc.tracked_since,timestamptz '2026-01-01 00:00:00+00') food_tracked
  from auth.users u cross join private.remembrance_2026_capture c
  cross join private.remembrance_2026_food_capture fc
  left join totals t on t.account_id=u.id left join food_totals f on f.account_id=u.id where u.created_at<cutoff
   and private.remembrance_eligible_receipt_account_2026(u.id)
 )
 insert into private.remembrance_chronicle_snapshots(account_id,season_year,cutoff_at,account_created_at,captured_at,metrics)
 select e.id,2026,cutoff,e.created_at,captured,coalesce((
  select jsonb_agg(jsonb_build_object('key',m.key,'value',m.value,'coverage','partial','trackedSinceMs',floor(extract(epoch from m.tracked)*1000)::bigint) order by m.key)
  from (values('monstersDefeated',e.monsters,e.tracked),('foodEaten',e.portions,e.food_tracked),('oreMined',e.ore,e.tracked),('woodCollected',e.wood,e.tracked),('fishCaught',e.fish,e.tracked),('herbsGathered',e.herbs,e.tracked)) m(key,value,tracked)
  where m.value>0 and m.tracked<cutoff
 ),'[]'::jsonb) || coalesce((
  select jsonb_agg(jsonb_build_object('key',m.key,'value',m.value,'coverage','partial',
   'trackedSinceMs',floor(extract(epoch from m.tracked)*1000)::bigint) order by m.key)
  from (
   select x.key,x.value,greatest(e.created_at,case when x.key='craftingActions' then em.crafting_tracked_since else em.duration_tracked_since end,timestamptz '2026-01-01 00:00+00') tracked
   from extended_metrics x cross join private.remembrance_2026_extended_meta em
   where x.account_id=e.id and extended_ready
  ) m where m.value>0 and m.value<=9007199254740991 and m.tracked<cutoff
 ),'[]'::jsonb) || coalesce((
  select jsonb_agg(jsonb_build_object('key',m.key,'value',m.value,'coverage','partial',
   'trackedSinceMs',floor(extract(epoch from greatest(e.created_at,p.observed_at,timestamptz '2026-01-01 00:00+00'))*1000)::bigint) order by m.key)
  from private.remembrance_2026_extended_progress p cross join lateral jsonb_each(p.metrics) m
  where extended_ready and p.account_id=e.id and p.observed_at<cutoff
   and m.key in ('charactersOwned','highestCombatLevel','petsOwned','companionsOwned','uniqueBossesDefeated','uniqueMonstersUnlocked')
   and jsonb_typeof(m.value)='number' and m.value#>>'{}' ~ '^[0-9]{1,9}$'
 ),'[]'::jsonb) || coalesce((
  select jsonb_agg(jsonb_build_object('key',m.key,'value',m.value,'coverage','partial',
   'trackedSinceMs',floor(extract(epoch from greatest(e.created_at,p.observed_at,timestamptz '2026-01-01 00:00+00'))*1000)::bigint) order by m.key)
  from private.remembrance_2026_skill_observations p cross join lateral jsonb_each(p.metrics) m
  where skill_ready and p.account_id=e.id and p.observed_at<cutoff
   and m.key in ('highestSkillLevel','totalSkillLevels') and jsonb_typeof(m.value)='number' and m.value#>>'{}' ~ '^[0-9]{1,9}$'
 ),'[]'::jsonb) || coalesce((
  select jsonb_agg(jsonb_build_object('key',s.key,'value',s.n,'coverage','partial',
   'trackedSinceMs',floor(extract(epoch from greatest(e.created_at,m.tracked_since,timestamptz '2026-01-01 00:00+00'))*1000)::bigint) order by s.key)
  from scouting_totals s cross join private.remembrance_2026_scouting_capture m
  where scouting_ready and s.account_id=e.id and s.n>0 and m.tracked_since<cutoff
 ),'[]'::jsonb) || coalesce((
  select jsonb_agg(jsonb_build_object('key','dungeonRunsCompleted','value',d.n,'coverage','partial',
   'trackedSinceMs',floor(extract(epoch from greatest(e.created_at,m.tracked_since,timestamptz '2026-01-01 00:00+00'))*1000)::bigint))
  from dungeon_totals d cross join private.remembrance_2026_dungeon_capture m
  where dungeon_ready and d.account_id=e.id and d.n>0 and m.tracked_since<cutoff
 ),'[]'::jsonb)
 from eligible e
 on conflict(account_id,season_year) do nothing;
 get diagnostics inserted=row_count;return inserted;
end $$;

revoke all on function private.finalize_remembrance_chronicle_2026() from public,anon,authenticated,service_role;
commit;
