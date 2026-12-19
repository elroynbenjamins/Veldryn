-- Release candidate only. Do not install before matching mobile/Edge readers,
-- source reconciliation and hosted rollback/concurrency tests. No activation.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
do $install$ begin
 if clock_timestamp()>=timestamptz '2026-12-31 00:00+00' then raise exception 'chronicle_install_after_cutoff';end if;
 if exists(select 1 from private.remembrance_chronicle_snapshots where season_year=2026) then raise exception 'chronicle_already_frozen';end if;
end $install$;

-- Owner approved reporting all recorded dungeon completions (Dec 17).
-- Retain the existing authoritative capture's completed-run/participant checks;
-- no extra cutoff, reward grant, or claim of exploit-free historical results.

create or replace function private.finalize_remembrance_chronicle_2026()
returns bigint language plpgsql security definer set search_path='' as $$
declare cutoff constant timestamptz:=timestamptz '2026-12-31 00:00+00'; captured timestamptz; inserted bigint;
begin
 if clock_timestamp()<cutoff then raise exception 'chronicle_before_cutoff';end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'chronicle_requires_read_committed';end if;
 -- All trigger source relations, not just receipt rows. NOWAIT makes the
 -- existing retry scheduler retry rather than queue behind active gameplay.
 lock table public.online_game_states,public.server_action_receipts,public.scouting_assignments_v1,
  public.expedition_runs,public.coop_run_private_state,public.coop_reward_entitlements,public.coop_node_results in share row exclusive mode nowait;
 -- Daily presence is recorded by the existing authenticated analytics writer.
 lock table public.player_activity_daily in share mode nowait;
 -- Serializes backfills, finalizers and ledger mutation. No source writes.
 lock table private.remembrance_2026_capture,private.remembrance_2026_food_capture,
  private.remembrance_2026_extended_meta,private.remembrance_2026_dungeon_capture,
  private.remembrance_2026_scouting_capture,private.remembrance_2026_skill_capture in share mode nowait;
 lock table private.remembrance_2026_receipt_totals,private.remembrance_2026_food_receipts,
  private.remembrance_2026_extended_receipts,private.remembrance_2026_extended_progress,
  private.remembrance_2026_dungeon_runs,private.remembrance_2026_scouting_claims,
  private.remembrance_2026_skill_observations in share mode nowait;
 if not exists(select 1 from private.remembrance_2026_capture where singleton and backfilled_at is not null)
 or not exists(select 1 from private.remembrance_2026_food_capture where singleton and backfilled_at is not null)
 or not exists(select 1 from private.remembrance_2026_extended_meta where singleton and backfilled_at is not null and progress_seeded_at is not null)
 or not exists(select 1 from private.remembrance_2026_dungeon_capture where singleton and backfilled_at is not null)
 or not exists(select 1 from private.remembrance_2026_scouting_capture where singleton and backfilled_at is not null)
 or not exists(select 1 from private.remembrance_2026_skill_capture where singleton and seeded_at is not null)
 then raise exception 'chronicle_capture_incomplete';end if;
 captured:=clock_timestamp();
 with eligible as (
  select u.id,u.created_at from auth.users u where u.created_at<cutoff and private.remembrance_eligible_receipt_account_2026(u.id)
 ), totals as (
  select account_id,sum(monsters)::bigint monsters,sum(ore)::bigint ore,sum(wood)::bigint wood,sum(fish)::bigint fish,sum(herbs)::bigint herbs
  from private.remembrance_2026_receipt_totals where settled_at<cutoff group by account_id
 ), food as (
  select account_id,sum(portions)::bigint portions from private.remembrance_2026_food_receipts where settled_at<cutoff group by account_id
 ), duration as (
  select account_id,k, sum(v::numeric) milliseconds
  from private.remembrance_2026_extended_receipts cross join lateral jsonb_each_text(durations_ms) j(k,v)
  where settled_at<cutoff and k in ('combat','mining','woodcutting','fishing','herbalism','smithing','cooking','tailoring','enchanting','alchemy','faith','training','exploration')
  and v ~ '^[0-9]{1,16}$' group by account_id,k
 ), craft as (
  select account_id,sum(crafting_actions)::bigint n from private.remembrance_2026_extended_receipts where settled_at<cutoff group by account_id
 ), scouting as (
  select account_id,kind,count(*)::bigint n from private.remembrance_2026_scouting_claims where settled_at<cutoff group by account_id,kind
 ), dungeon as (
  select d.account_id,count(distinct d.run_id)::bigint n,min(d.completed_at) first_recorded from private.remembrance_2026_dungeon_runs d
  join eligible e on e.id=d.account_id
  where d.completed_at>=greatest(e.created_at,timestamptz '2026-01-01 00:00+00') and d.completed_at<cutoff group by d.account_id
 ), active_dates as (
  -- One UTC calendar date per eligible account. Presence is not an auth
  -- login event and does not imply continuous play or a full-year history.
  select distinct d.account_id,d.activity_date
  from public.player_activity_daily d join eligible e on e.id=d.account_id
  where d.first_seen_at>=greatest(e.created_at,timestamptz '2026-10-23 15:03:45.750331+00')
    and d.first_seen_at<cutoff and d.activity_date=(d.first_seen_at at time zone 'UTC')::date
 ), active_islands as (
  select account_id,activity_date-(row_number() over(partition by account_id order by activity_date))::integer as island
  from active_dates
 ), active_runs as (
  select account_id,count(*)::bigint n from active_islands group by account_id,island
 ), active_totals as (
  select account_id,sum(n)::bigint days,max(n)::bigint longest from active_runs group by account_id
 ), additive as (
  select t.account_id,m.key,m.value,c.tracked_since as tracked from totals t cross join private.remembrance_2026_capture c
   cross join lateral (values('monstersDefeated',t.monsters),('oreMined',t.ore),('woodCollected',t.wood),('fishCaught',t.fish),('herbsGathered',t.herbs)) m(key,value)
  union all select f.account_id,'foodEaten',f.portions,c.tracked_since from food f cross join private.remembrance_2026_food_capture c
  union all select d.account_id,'duration_'||d.k,floor(d.milliseconds/1000)::bigint,c.duration_tracked_since from duration d cross join private.remembrance_2026_extended_meta c
  union all select d.account_id,'activitySeconds',floor(sum(d.milliseconds)/1000)::bigint,c.duration_tracked_since from duration d cross join private.remembrance_2026_extended_meta c group by d.account_id,c.duration_tracked_since
  union all select a.account_id,'craftingActions',a.n,c.crafting_tracked_since from craft a cross join private.remembrance_2026_extended_meta c
  union all select s.account_id,'scoutingClaims',sum(s.n)::bigint,c.tracked_since from scouting s cross join private.remembrance_2026_scouting_capture c group by s.account_id,c.tracked_since
  union all select s.account_id,case s.kind when 'route' then 'explorationRoutesCompleted' when 'survey' then 'explorationSurveysCompleted' when 'camp' then 'companionMissionsCompleted' when 'practice' then 'companionTrainingCompleted' end,s.n,c.tracked_since from scouting s cross join private.remembrance_2026_scouting_capture c where s.kind in ('route','survey','camp','practice')
  union all select d.account_id,'dungeonCompletions',d.n,least(c.tracked_since,d.first_recorded) from dungeon d cross join private.remembrance_2026_dungeon_capture c
  union all select account_id,'recordedActiveDays',days,timestamptz '2026-10-23 15:03:45.750331+00' from active_totals
  union all select account_id,'longestActiveStreak',longest,timestamptz '2026-10-23 15:03:45.750331+00' from active_totals
 ), observed as (
  select p.account_id,j.key,(j.value#>>'{}')::bigint value,p.observed_at tracked from private.remembrance_2026_extended_progress p cross join lateral jsonb_each(p.metrics) j
  where p.observed_at<cutoff and j.key in ('charactersOwned','highestCombatLevel','petsOwned','companionsOwned','uniqueBossesDefeated','uniqueMonstersUnlocked')
  and jsonb_typeof(j.value)='number' and j.value#>>'{}' ~ '^[0-9]{1,9}$'
  union all
  select p.account_id,j.key,(j.value#>>'{}')::bigint,p.observed_at from private.remembrance_2026_skill_observations p cross join lateral jsonb_each(p.metrics) j
  where p.observed_at<cutoff and j.key in ('highestSkillLevel','totalSkillLevels')
  and jsonb_typeof(j.value)='number' and j.value#>>'{}' ~ '^[0-9]{1,9}$'
 ), metric_rows as (
  select account_id,key,value,tracked,'partial'::text coverage from additive where value>0
  union all select account_id,key,value,tracked,'snapshot' from observed where value>=0
 ), grouped as (
  select e.id,jsonb_agg(jsonb_build_object('key',m.key,'value',m.value,'coverage',m.coverage,
   'trackedSinceMs',floor(extract(epoch from greatest(e.created_at,m.tracked,timestamptz '2026-01-01 00:00+00'))*1000)::bigint) order by m.key) metrics
  from eligible e join metric_rows m on m.account_id=e.id
  where m.tracked is not null and m.tracked<cutoff and m.value<=9007199254740991
    and (m.coverage<>'snapshot' or m.tracked>=e.created_at)
  group by e.id
 )
 insert into private.remembrance_chronicle_snapshots(account_id,season_year,cutoff_at,account_created_at,captured_at,metrics)
 select e.id,2026,cutoff,e.created_at,captured,coalesce(g.metrics,'[]'::jsonb)
 from eligible e left join grouped g on g.id=e.id on conflict(account_id,season_year) do nothing;
 get diagnostics inserted=row_count;return inserted;
end $$;
comment on function private.finalize_remembrance_chronicle_2026() is 'remembrance-2026-extended-v3-recorded-days';
revoke all on function private.finalize_remembrance_chronicle_2026() from public,anon,authenticated,service_role;
commit;
