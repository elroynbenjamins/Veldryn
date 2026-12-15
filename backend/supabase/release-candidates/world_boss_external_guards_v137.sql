-- UNAPPLIED V137 reciprocal reservation guard candidate.
-- Requires world_boss_runtime_v110.sql and the existing reservation schema.
-- Do not copy into migrations or deploy until writer inventory, trigger order,
-- idempotent retry, rollback and concurrency checks have passed.
begin;
create function world_boss_v110.assert_external_start_v137(p_account uuid)
returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 if p_account is null or current_setting('transaction_isolation')<>'read committed' then
  raise exception 'world_boss_activity_authority_unverified';
 end if;
 -- Never wait while holding an external event/co-op row lock. On contention
 -- abort the new start; its caller may retry. The WB reader takes this SAME
 -- transaction lock before inspecting mode reservations.
 if not pg_try_advisory_xact_lock(hashtextextended('party-account:'||p_account::text,0)) then
  raise exception 'world_boss_activity_busy';
 end if;
 if exists(select 1 from world_boss_v110.accounts where account_id=p_account
   and doc->'reservation' is not null and doc->'reservation'<>'null'::jsonb)
  or exists(select 1 from world_boss_v110.gathering_activity_snapshots where account_id=p_account)
 then raise exception 'world_boss_activity_busy'; end if;
end $$;
revoke all on function world_boss_v110.assert_external_start_v137(uuid) from public,anon,authenticated;
grant execute on function world_boss_v110.assert_external_start_v137(uuid) to service_role;

-- AFTER INSERT/UPDATE avoids rejecting a no-op INSERT ... ON CONFLICT DO
-- NOTHING. Only new custody acquisition or a new identity is guarded.
-- Settlement/release, existing queue-to-ready transitions and deletion are
-- deliberately not guarded. All checks occur inside the writer transaction.
create function world_boss_v110.guard_external_reservation_v137()
returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare n jsonb:=to_jsonb(new); o jsonb; acquiring boolean:=false;
begin
 if tg_op='UPDATE' then o:=to_jsonb(old); end if;
 case tg_table_schema||'.'||tg_table_name
 when 'public.coop_account_reservations' then
  acquiring:=tg_op='INSERT' or n->>'account_id' is distinct from o->>'account_id';
 when 'public.live_dungeon_account_slots' then
  acquiring:=tg_op='INSERT' or n->>'account_id' is distinct from o->>'account_id'
    or n->>'character_id' is distinct from o->>'character_id';
 when 'public.guild_pve_attempts_v3' then
  acquiring:=(n->>'resolved_at') is null and
   (tg_op='INSERT' or (o->>'resolved_at') is not null
    or n->>'account_id' is distinct from o->>'account_id'
    or n->>'encounter_id' is distinct from o->>'encounter_id'
    or n->>'request_id' is distinct from o->>'request_id');
 when 'private.party_event_boss_loadouts_v2' then
  acquiring:=(n->>'frozen_at') is not null and
   (tg_op='INSERT' or (o->>'frozen_at') is null
    or n->>'account_id' is distinct from o->>'account_id'
    or n->>'character_id' is distinct from o->>'character_id'
    or n->>'event_id' is distinct from o->>'event_id');
 when 'public.shared_world_world_boss_attempts' then
  acquiring:=n->>'state'='reserved' and
   (tg_op='INSERT' or o->>'state' is distinct from 'reserved'
    or n->>'account_id' is distinct from o->>'account_id'
    or n->>'encounter_id' is distinct from o->>'encounter_id');
 else raise exception 'world_boss_activity_authority_unverified';
 end case;
 if acquiring then perform world_boss_v110.assert_external_start_v137((n->>'account_id')::uuid); end if;
 return new;
end $$;
revoke all on function world_boss_v110.guard_external_reservation_v137() from public,anon,authenticated;

create trigger wb_external_start_v137 after insert or update on public.coop_account_reservations
 for each row execute function world_boss_v110.guard_external_reservation_v137();
create trigger wb_external_start_v137 after insert or update on public.live_dungeon_account_slots
 for each row execute function world_boss_v110.guard_external_reservation_v137();
create trigger wb_external_start_v137 after insert or update on public.guild_pve_attempts_v3
 for each row execute function world_boss_v110.guard_external_reservation_v137();
create trigger wb_external_start_v137 after insert or update on private.party_event_boss_loadouts_v2
 for each row execute function world_boss_v110.guard_external_reservation_v137();
create trigger wb_external_start_v137 after insert or update on public.shared_world_world_boss_attempts
 for each row execute function world_boss_v110.guard_external_reservation_v137();

-- Presence of the exact five enabled triggers is a necessary, not sufficient,
-- release check. Host still certifies bypass paths and regional/normal gameplay.
create function world_boss_v110.external_guards_present_v137()
returns boolean language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select count(*)=5 from pg_trigger t join pg_class c on c.oid=t.tgrelid
 join pg_namespace n on n.oid=c.relnamespace
 where not t.tgisinternal and t.tgname='wb_external_start_v137'
 and t.tgenabled in ('O','A')
 and t.tgfoid='world_boss_v110.guard_external_reservation_v137()'::regprocedure
 and n.nspname||'.'||c.relname in ('public.coop_account_reservations','public.live_dungeon_account_slots',
 'public.guild_pve_attempts_v3','private.party_event_boss_loadouts_v2','public.shared_world_world_boss_attempts')
$$;
revoke all on function world_boss_v110.external_guards_present_v137() from public,anon,authenticated;
grant execute on function world_boss_v110.external_guards_present_v137() to service_role;
commit;
