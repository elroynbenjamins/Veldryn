-- One-shot activation for account-wide Enchanting.
-- Run only after enchanting-account-wide-preview.sql reports
-- blocked_by_unsettled_work = 0, the 2.0.6 migration is applied, and the
-- gameplay/coop Edge bundles carrying the shared projection are deployed.
--
-- Each account migrates in its own locked statement inside one transaction:
-- an account that cannot migrate aborts the whole run, so the roster is never
-- left half-shared. Re-running is safe: already-migrated accounts are skipped
-- and brought back in step with the XP they have earned since.
--
-- The explicit transaction is required: SET LOCAL outside one is ignored with
-- only a warning, which would silently drop both timeouts.
begin;
set local lock_timeout='5s';
set local statement_timeout='300s';
do $activate$
declare
  v_account uuid;
  v_now timestamptz:=clock_timestamp();
  v_done integer:=0;
  v_skipped integer:=0;
  v_result jsonb;
begin
  for v_account in
    select s.account_id
    from public.online_game_states s
    left join public.account_enchanting_v1 a on a.account_id=s.account_id
    where s.state->'character'->>'id' is not null and a.account_id is null
    order by s.account_id
  loop
    v_result:=public.enchanting_migrate_account_server_v1(v_account,v_now);
    if (v_result->>'alreadyMigrated')::boolean then v_skipped:=v_skipped+1;
    else v_done:=v_done+1;end if;
  end loop;
  raise notice 'account-wide Enchanting activation: % migrated, % already shared',v_done,v_skipped;

  -- Gameplay credits XP to the state mirror, so an account migrated by an
  -- earlier run is normally ahead of its ledger row. Fold that in first, or the
  -- check below would reject every re-run made after anyone played.
  for v_account in
    select a.account_id
    from public.account_enchanting_v1 a
    join public.online_game_states s on s.account_id=a.account_id
    where a.migrated_at<>v_now
      and s.state#>>'{account,enchantingProgress,accountId}'=a.account_id::text
    order by a.account_id
  loop
    perform public.enchanting_sync_from_state_server_v1(v_account,v_now);
  end loop;

  -- Every playable account must now carry a row and a matching client mirror.
  if exists(
    select 1 from public.online_game_states s
    left join public.account_enchanting_v1 a on a.account_id=s.account_id
    where s.state->'character'->>'id' is not null and (
      a.account_id is null
      or s.state#>>'{account,longTermAccountScopeId}' is distinct from s.account_id::text
      or s.state#>>'{account,enchantingProgress,accountId}' is distinct from s.account_id::text
      or s.state#>>'{account,enchantingProgress,xp}' is distinct from a.xp::text))
  then raise exception 'ENCHANTING_ACTIVATION_PROJECTION_DRIFT';end if;

  -- No ledger may be left locked by the activation pass itself.
  if exists(select 1 from public.account_enchanting_v1 where owner_character_id is not null)
  then raise exception 'ENCHANTING_ACTIVATION_LEFT_LEDGER_LOCKED';end if;
end $activate$;
commit;
