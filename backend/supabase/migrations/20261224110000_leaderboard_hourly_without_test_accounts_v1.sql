-- Leaderboards: refresh hourly, and never score staff or test accounts.

-- QA profiles are granted level 100 and 50 million gold, so one of them led
-- most boards. app_metadata is written only by the server; the user_metadata a
-- player can edit is deliberately not read here.
create or replace function private.ranking_excluded_accounts_v1()
returns setof uuid language sql stable security definer set search_path='' as $excluded$
  select u.id from auth.users u
  where coalesce(u.raw_app_meta_data->'roles','[]'::jsonb) ? 'admin_qa'
    or exists(
      select 1 from jsonb_each(case when jsonb_typeof(u.raw_app_meta_data)='object'
        then u.raw_app_meta_data else '{}'::jsonb end) flag
      where flag.key ~ '_qa$' and flag.value='true'::jsonb)
    or private.is_staff_account_v1(u.id)
$excluded$;
revoke all on function private.ranking_excluded_accounts_v1() from public,anon,authenticated;

-- An excluded account is never scored, so it is absent from player boards,
-- ranks, counts and guild totals alike.
--
-- Bring the scores up to date. The normal run rescores only accounts whose save
-- changed; p_full rescores everyone, which also repairs drift from anything
-- that is not a save write, such as a deleted character.
create or replace function private.ranking_refresh_v1(p_full boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $refresh$
declare
  v_started timestamptz := clock_timestamp();
  v_accounts uuid[];
  v_excluded uuid[];
  v_ms integer;
begin
  -- One refresh at a time. A run that finds another in progress has nothing to
  -- add, so it leaves instead of queueing behind it.
  if not pg_try_advisory_xact_lock(hashtextextended('veldryn-ranking-refresh',0)) then
    return jsonb_build_object('skipped',true);
  end if;

  select coalesce(array_agg(x),'{}') into v_excluded
  from private.ranking_excluded_accounts_v1() x;

  -- Removing the account removes its scores with it.
  delete from private.ranking_accounts a
  where a.account_id=any(v_excluded)
    or not exists(select 1 from public.online_game_states s where s.account_id=a.account_id);

  -- The revision is recorded before the save is scored. If the save changes in
  -- between, the recorded revision is the older one and the next run rescores
  -- it, so a score can be early but never stuck behind.
  with changed as (
    insert into private.ranking_accounts as a(account_id,save_revision,save_updated_at)
    select s.account_id,s.revision,s.updated_at
    from public.online_game_states s
    left join private.ranking_accounts k on k.account_id=s.account_id
    where s.account_id<>all(v_excluded) and (p_full or k.account_id is null
      or (k.save_revision,k.save_updated_at) is distinct from (s.revision,s.updated_at))
    on conflict(account_id) do update
      set save_revision=excluded.save_revision,save_updated_at=excluded.save_updated_at
    returning a.account_id
  ) select coalesce(array_agg(c.account_id),'{}') into v_accounts from changed c;

  if cardinality(v_accounts)>0 then
    with fresh as materialized (
      select f.* from private.ranking_save_scores_v1(v_accounts) f
    ), gone as (
      delete from private.ranking_scores t
      where t.account_id=any(v_accounts)
        and t.board not in ('dungeon_tier','dungeon_clears','dungeon_speed','combat_power')
        and not exists(select 1 from fresh f where f.board=t.board and f.account_id=t.account_id)
    )
    insert into private.ranking_scores as t(board,scope,account_id,value,secondary_value,tiebreak)
    select f.board,'',f.account_id,f.value,f.secondary_value,f.tiebreak from fresh f
    on conflict(board,scope,account_id) do update
      set value=excluded.value,secondary_value=excluded.secondary_value,tiebreak=excluded.tiebreak
      where (t.value,t.secondary_value,t.tiebreak)
        is distinct from (excluded.value,excluded.secondary_value,excluded.tiebreak);
  end if;

  with fresh as materialized (
    select f.* from private.ranking_activity_scores_v1() f
    join private.ranking_accounts a on a.account_id=f.account_id
  ), gone as (
    delete from private.ranking_scores t
    where t.board in ('dungeon_tier','dungeon_clears','dungeon_speed','combat_power')
      and not exists(select 1 from fresh f
        where f.board=t.board and f.scope=t.scope and f.account_id=t.account_id)
  )
  insert into private.ranking_scores as t(board,scope,account_id,value,secondary_value)
  select f.board,f.scope,f.account_id,f.value,f.secondary_value from fresh f
  on conflict(board,scope,account_id) do update
    set value=excluded.value,secondary_value=excluded.secondary_value
    where (t.value,t.secondary_value) is distinct from (excluded.value,excluded.secondary_value);

  v_ms := (extract(epoch from clock_timestamp()-v_started)*1000)::integer;
  insert into private.ranking_refresh_state as r
    (refreshed_at,full_refreshed_at,accounts_rescored,duration_ms)
  values(v_started,case when p_full then v_started end,cardinality(v_accounts),v_ms)
  on conflict(singleton) do update set refreshed_at=excluded.refreshed_at,
    full_refreshed_at=coalesce(excluded.full_refreshed_at,r.full_refreshed_at),
    accounts_rescored=excluded.accounts_rescored,duration_ms=excluded.duration_ms;
  return jsonb_build_object('rescored',cardinality(v_accounts),'full',p_full,'ms',v_ms);
end $refresh$;

-- Scheduling an existing job name replaces its schedule.
select cron.schedule('veldryn-ranking-refresh','7 * * * *','select private.ranking_refresh_v1();');
