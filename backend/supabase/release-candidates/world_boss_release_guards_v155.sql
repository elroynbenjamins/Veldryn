-- UNAPPLIED V155. Requires V110 -> V137 -> V143 (including V144 eligibility).
-- Source-reviewed only; no staging/production migration has been executed.
begin;
set local lock_timeout='3s';
do $preflight$
begin
 if not world_boss_v110.external_guards_present_v137()
 or not world_boss_v110.erasure_guards_present_v143()
 or to_regprocedure('world_boss_v110.reward_account_eligible_v144(uuid)') is null
 then raise exception 'WB155_REQUIRED_GUARDS_MISSING'; end if;
end $preflight$;

-- Recovery expects one unfinished raid per account across all cycles.
-- A duplicate is a data integrity fault, not a reason to discard a fight.
create unique index wb155_single_pending_raid_idx
 on world_boss_v110.accounts(account_id)
 where doc->'reservation' is not null and doc->'reservation'<>'null'::jsonb;

-- Prevent edits to the immutable point-mode event identity and advertised
-- policy, including conversion to another mode. Late legitimate settlement
-- may still lower HP and advance revision after closing. Donation counters
-- are capped and cannot move backwards. Do not freeze them by operator time:
-- donation authorization uses a DB clock sampled under the same row lock.
create function world_boss_v110.guard_event_policy_v155()
returns trigger language plpgsql set search_path=pg_catalog,pg_temp as $$
declare track text; prior numeric; next numeric; cap numeric;
begin
 if old.camp_recipe_version='wb_contribution_v121' then
  if row(new.event_id,new.boss_id,new.starts_at_ms,new.battle_starts_at_ms,new.ends_at_ms,
         new.shop_closes_at_ms,new.world_max_hp,new.camp_recipe_version,new.point_goals,new.created_at)
     is distinct from
     row(old.event_id,old.boss_id,old.starts_at_ms,old.battle_starts_at_ms,old.ends_at_ms,
         old.shop_closes_at_ms,old.world_max_hp,old.camp_recipe_version,old.point_goals,old.created_at)
     or new.remaining_hp>old.remaining_hp or new.revision<old.revision
  then raise exception 'world_boss_v110_event_policy_immutable'; end if;
  if new.point_counts is distinct from old.point_counts then
   if jsonb_typeof(new.point_counts) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(new.point_counts))<>3
    or new.revision<=old.revision
   then raise exception 'world_boss_v110_invalid_point_counts'; end if;
   foreach track in array array['fortifications','fieldProvisions','siegecraft'] loop
    if jsonb_typeof(new.point_counts->track) is distinct from 'number'
     or jsonb_typeof(old.point_counts->track) is distinct from 'number'
     or jsonb_typeof(old.point_goals->4) is distinct from 'number'
    then raise exception 'world_boss_v110_invalid_point_counts'; end if;
    prior:=(old.point_counts->>track)::numeric;
    next:=(new.point_counts->>track)::numeric;
    cap:=(old.point_goals->>4)::numeric;
    if next<>trunc(next) or next<prior or next>cap then
     raise exception 'world_boss_v110_invalid_point_counts';
    end if;
   end loop;
  end if;
  if new.remaining_hp<>old.remaining_hp and new.revision<=old.revision then
   raise exception 'world_boss_v110_invalid_world_revision';
  end if;
 elsif new.camp_recipe_version='wb_contribution_v121' then
  raise exception 'world_boss_v110_event_policy_immutable';
 end if;
 return new;
end $$;
create trigger wb155_event_policy before update on world_boss_v110.events
 for each row execute function world_boss_v110.guard_event_policy_v155();
revoke all on function world_boss_v110.guard_event_policy_v155() from public,anon,authenticated;

-- The two mutable gathering custody tables still require DELETE for normal
-- moves/settlement. TRUNCATE is never a gameplay operation.
revoke truncate on world_boss_v110.gathering_loadouts,world_boss_v110.gathering_activity_snapshots from service_role;
-- Extra account-first indexes support Auth cascades and old reward lookup.
create index wb155_contributor_account_idx on world_boss_v110.point_contributors(account_id,event_id);
create index wb155_donation_account_idx on world_boss_v110.point_donations(account_id,event_id);
create index wb155_rankings_account_idx on world_boss_v110.rankings(account_id,event_id);
create index wb155_replays_account_idx on world_boss_v110.replays(account_id,event_id);
create index wb155_loadout_character_idx on world_boss_v110.gathering_loadouts(character_id);
create index wb155_snapshot_character_idx on world_boss_v110.gathering_activity_snapshots(character_id);

create function world_boss_v110.release_guards_present_v155()
returns boolean language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select exists(select 1 from pg_index i join pg_class c on c.oid=i.indexrelid
  where c.oid=to_regclass('world_boss_v110.wb155_single_pending_raid_idx')
   and i.indrelid='world_boss_v110.accounts'::regclass
   and i.indisunique and i.indisvalid and i.indisready and i.indpred is not null
   and i.indnkeyatts=1 and i.indkey[0]=(select attnum from pg_attribute where attrelid=i.indrelid and attname='account_id'))
 and exists(select 1 from pg_trigger
  where tgrelid='world_boss_v110.events'::regclass
   and tgname='wb155_event_policy' and tgenabled in ('O','A') and not tgisinternal
   and tgfoid='world_boss_v110.guard_event_policy_v155()'::regprocedure)
 and not exists(select 1 from unnest(array['events','accounts','point_contributors','point_donations','gathering_entitlements','gathering_loadouts','gathering_activity_snapshots','gathering_activity_receipts','gathering_moves','premium_cosmetic_purchases','wallets','rankings','replays','rosters','grants']) x(name)
  where has_table_privilege('service_role','world_boss_v110.'||x.name,'TRUNCATE'))
$$;
revoke all on function world_boss_v110.release_guards_present_v155() from public,anon,authenticated;
grant execute on function world_boss_v110.release_guards_present_v155() to service_role;
commit;
