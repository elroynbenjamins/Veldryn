-- UNAPPLIED V161. Requires world_boss_external_guards_v137.sql.
-- Staging only; review legacy receipts and all regional writer paths before use.
begin;
create function world_boss_v110.guard_regional_receipt_v161()
returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 if tg_op='INSERT' then
  perform world_boss_v110.assert_external_start_v137(new.account_id);
 elsif new.account_id is distinct from old.account_id
    or new.character_id is distinct from old.character_id
    or new.receipt_id is distinct from old.receipt_id
    or new.request_id is distinct from old.request_id
    or new.request_hash is distinct from old.request_hash
    or new.encounter_id is distinct from old.encounter_id
    or new.encounter_kind is distinct from old.encounter_kind
    or new.zone_id is distinct from old.zone_id
    or new.content_id is distinct from old.content_id
    or (old.result is not null and new.result is null) then
  raise exception 'world_boss_regional_receipt_identity_changed';
 end if;
 return new;
end $$;
create function world_boss_v110.guard_regional_reward_v161()
returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 -- A normal replay reads the existing reward and does not insert. The
 -- canonical reward writer may already have updated the save; on conflict
 -- this trigger rolls back the ENTIRE transaction, including that change.
 if new.receipt_key like 'regional:%' then
  perform world_boss_v110.assert_external_start_v137(new.account_id);
 end if;
 return new;
end $$;
revoke all on function world_boss_v110.guard_regional_receipt_v161(),world_boss_v110.guard_regional_reward_v161() from public,anon,authenticated;
create trigger wb_regional_receipt_v161 after insert or update on public.regional_combat_receipts_v1
 for each row execute function world_boss_v110.guard_regional_receipt_v161();
create trigger wb_regional_reward_v161 after insert on public.gem_regional_settlements_v1
 for each row execute function world_boss_v110.guard_regional_reward_v161();
create function world_boss_v110.regional_receipt_guards_present_v161()
returns boolean language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select current_setting('transaction_isolation')='read committed'
  and world_boss_v110.external_guards_present_v137()
  and count(*)=2 from pg_trigger t
 where not t.tgisinternal and t.tgenabled in ('O','A')
  and ((t.tgrelid='public.regional_combat_receipts_v1'::regclass
    and t.tgname='wb_regional_receipt_v161'
    and t.tgfoid='world_boss_v110.guard_regional_receipt_v161()'::regprocedure)
   or (t.tgrelid='public.gem_regional_settlements_v1'::regclass
    and t.tgname='wb_regional_reward_v161'
    and t.tgfoid='world_boss_v110.guard_regional_reward_v161()'::regprocedure))
$$;
revoke all on function world_boss_v110.regional_receipt_guards_present_v161() from public,anon,authenticated;
grant execute on function world_boss_v110.regional_receipt_guards_present_v161() to service_role;
commit;
