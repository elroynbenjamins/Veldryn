-- UNAPPLIED V143 candidate. Apply only after V110 + V137 and the
-- existing account-erasure serialization/fence schema have been reviewed.
-- No data is removed here. FK validation intentionally fails on orphaned
-- rows; investigate them instead of silently deleting them.
begin;
set local lock_timeout='3s';
do $preflight$
begin
 if to_regclass('private.account_erasure_serial_gate_candidate') is null
 or to_regclass('private.account_erasure_write_fence_candidate') is null
 or to_regclass('private.online_account_deletion_requests_v1') is null
 or to_regprocedure('private.account_erasure_serial_gate_begin_candidate(uuid)') is null
 then raise exception 'WB143_ERASURE_AUTHORITY_MISSING'; end if;
end $preflight$;

-- Every account-owned row participates in the existing Auth hard-delete
-- cascade, including account-wide currencies and records without an event FK.
-- Existing parent/child FKs remain intact for exact receipt readback.
alter table world_boss_v110.accounts add constraint wb143_auth_account_fk
 foreign key(account_id) references auth.users(id) on delete cascade;
alter table world_boss_v110.point_contributors add constraint wb143_auth_account_fk
 foreign key(account_id) references auth.users(id) on delete cascade;
alter table world_boss_v110.point_donations add constraint wb143_auth_account_fk
 foreign key(account_id) references auth.users(id) on delete cascade;
alter table world_boss_v110.gathering_entitlements add constraint wb143_auth_account_fk
 foreign key(account_id) references auth.users(id) on delete cascade;
alter table world_boss_v110.gathering_loadouts add constraint wb143_auth_account_fk
 foreign key(account_id) references auth.users(id) on delete cascade;
alter table world_boss_v110.gathering_activity_snapshots add constraint wb143_auth_account_fk
 foreign key(account_id) references auth.users(id) on delete cascade;
alter table world_boss_v110.gathering_activity_receipts add constraint wb143_auth_account_fk
 foreign key(account_id) references auth.users(id) on delete cascade;
alter table world_boss_v110.gathering_moves add constraint wb143_auth_account_fk
 foreign key(account_id) references auth.users(id) on delete cascade;
alter table world_boss_v110.premium_cosmetic_purchases add constraint wb143_auth_account_fk
 foreign key(account_id) references auth.users(id) on delete cascade;
alter table world_boss_v110.wallets add constraint wb143_auth_account_fk
 foreign key(account_id) references auth.users(id) on delete cascade;
alter table world_boss_v110.rankings add constraint wb143_auth_account_fk
 foreign key(account_id) references auth.users(id) on delete cascade;
alter table world_boss_v110.replays add constraint wb143_auth_account_fk
 foreign key(account_id) references auth.users(id) on delete cascade;
alter table world_boss_v110.rosters add constraint wb143_auth_account_fk
 foreign key(account_id) references auth.users(id) on delete cascade;
alter table world_boss_v110.grants add constraint wb143_auth_account_fk
 foreign key(account_id) references auth.users(id) on delete cascade;
-- Character deletion returns the exact gear copies to the account collection;
-- only equipment placements and active activity evidence are removed.
alter table world_boss_v110.gathering_loadouts add constraint wb143_character_fk
 foreign key(character_id) references public.characters(id) on delete cascade;
alter table world_boss_v110.gathering_activity_snapshots add constraint wb143_character_fk
 foreign key(character_id) references public.characters(id) on delete cascade;

-- Preserve historical event/account documents used to verify gear origins.
-- The service must not delete an expired event or its history as maintenance.
-- Auth/character FK cascades are database-internal, not service DELETE grants.
revoke delete,truncate on world_boss_v110.events,world_boss_v110.accounts,
 world_boss_v110.point_contributors,
 world_boss_v110.point_donations,
 world_boss_v110.gathering_entitlements,
 world_boss_v110.gathering_activity_receipts,
 world_boss_v110.gathering_moves,
 world_boss_v110.premium_cosmetic_purchases,
 world_boss_v110.wallets,
 world_boss_v110.rankings,
 world_boss_v110.replays,
 world_boss_v110.rosters,
 world_boss_v110.grants from service_role;

create function world_boss_v110.prevent_point_event_delete_v143()
returns trigger language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
 if old.camp_recipe_version='wb_contribution_v121' then
  raise exception 'world_boss_event_history_retained';
 end if;
 return old;
end $$;
create trigger wb143_point_event_retention before delete on world_boss_v110.events
 for each row execute function world_boss_v110.prevent_point_event_delete_v143();
revoke all on function world_boss_v110.prevent_point_event_delete_v143() from public,anon,authenticated;

-- Use the SAME gate as the existing erasure coordinator, not a second
-- independent tombstone. The canonical coordinator locks it before fencing.
-- World Boss writers may already hold party-account or a row lock; NOWAIT
-- ensures reverse-order contention aborts instead of waiting indefinitely.
-- Missing gate/fence means no authority, never auto-provision from a request.
create function world_boss_v110.assert_account_writable_v143(p_account uuid)
returns void language plpgsql volatile security definer set search_path=pg_catalog,pg_temp as $$
declare v_slot smallint; v_fenced boolean;
begin
 if p_account is null or current_setting('transaction_isolation')<>'read committed' then
  raise exception 'world_boss_v110_erasure_authority_unverified';
 end if;
 begin
  select lock_slot into v_slot from private.account_erasure_serial_gate_candidate
   where account_id=p_account for update nowait;
 exception when lock_not_available then
  raise exception 'world_boss_v110_account_temporarily_unavailable';
 end;
 if not found or v_slot is distinct from 0 then raise exception 'world_boss_v110_erasure_authority_unverified'; end if;
 select fenced into v_fenced from private.account_erasure_write_fence_candidate where account_id=p_account;
 if not found or v_fenced is distinct from false
 or not exists(select 1 from auth.users where id=p_account)
 or exists(select 1 from private.online_account_deletion_requests_v1 where account_id=p_account and status in ('reviewing','erasure_blocked'))
 then raise exception 'world_boss_v110_account_erasure_blocked'; end if;
end $$;
revoke all on function world_boss_v110.assert_account_writable_v143(uuid) from public,anon,authenticated;
grant execute on function world_boss_v110.assert_account_writable_v143(uuid) to service_role;
create function world_boss_v110.guard_account_write_v143()
returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 if tg_op='UPDATE' and new.account_id is distinct from old.account_id then
  raise exception 'world_boss_v110_account_identity_changed';
 end if;
 perform world_boss_v110.assert_account_writable_v143(new.account_id);
 return new;
end $$;
revoke all on function world_boss_v110.guard_account_write_v143() from public,anon,authenticated;
-- No DELETE trigger: Auth erasure and character custody cleanup must be
-- able to cascade after the fence closes. The gameplay host still needs
-- the erasure guard before ordinary save-only writes.
create trigger wb143_account_write before insert or update on world_boss_v110.accounts
 for each row execute function world_boss_v110.guard_account_write_v143();
create trigger wb143_account_write before insert or update on world_boss_v110.point_contributors
 for each row execute function world_boss_v110.guard_account_write_v143();
create trigger wb143_account_write before insert or update on world_boss_v110.point_donations
 for each row execute function world_boss_v110.guard_account_write_v143();
create trigger wb143_account_write before insert or update on world_boss_v110.gathering_entitlements
 for each row execute function world_boss_v110.guard_account_write_v143();
create trigger wb143_account_write before insert or update on world_boss_v110.gathering_loadouts
 for each row execute function world_boss_v110.guard_account_write_v143();
create trigger wb143_account_write before insert or update on world_boss_v110.gathering_activity_snapshots
 for each row execute function world_boss_v110.guard_account_write_v143();
create trigger wb143_account_write before insert or update on world_boss_v110.gathering_activity_receipts
 for each row execute function world_boss_v110.guard_account_write_v143();
create trigger wb143_account_write before insert or update on world_boss_v110.gathering_moves
 for each row execute function world_boss_v110.guard_account_write_v143();
create trigger wb143_account_write before insert or update on world_boss_v110.premium_cosmetic_purchases
 for each row execute function world_boss_v110.guard_account_write_v143();
create trigger wb143_account_write before insert or update on world_boss_v110.wallets
 for each row execute function world_boss_v110.guard_account_write_v143();
create trigger wb143_account_write before insert or update on world_boss_v110.rankings
 for each row execute function world_boss_v110.guard_account_write_v143();
create trigger wb143_account_write before insert or update on world_boss_v110.replays
 for each row execute function world_boss_v110.guard_account_write_v143();
create trigger wb143_account_write before insert or update on world_boss_v110.rosters
 for each row execute function world_boss_v110.guard_account_write_v143();
create trigger wb143_account_write before insert or update on world_boss_v110.grants
 for each row execute function world_boss_v110.guard_account_write_v143();

-- Structural readiness only. Does not certify the actual erasure coordinator
-- or confirm provisioning of a particular player's gate.
create function world_boss_v110.erasure_guards_present_v143()
returns boolean language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select
 to_regclass('private.account_erasure_serial_gate_candidate') is not null
 and to_regclass('private.account_erasure_write_fence_candidate') is not null
 and to_regprocedure('private.account_erasure_serial_gate_begin_candidate(uuid)') is not null
 and (select count(*)=14 from pg_constraint k
  join pg_class c on c.oid=k.conrelid join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='world_boss_v110' and c.relname in ('accounts','point_contributors','point_donations','gathering_entitlements','gathering_loadouts','gathering_activity_snapshots','gathering_activity_receipts','gathering_moves','premium_cosmetic_purchases','wallets','rankings','replays','rosters','grants')
  and k.conname='wb143_auth_account_fk' and k.contype='f' and k.convalidated
  and k.confrelid='auth.users'::regclass and k.confdeltype='c'
  and k.conkey=array[(select attnum from pg_attribute where attrelid=c.oid and attname='account_id')]::smallint[]
  and k.confkey=array[(select attnum from pg_attribute where attrelid='auth.users'::regclass and attname='id')]::smallint[])
 and (select count(*)=14 from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='world_boss_v110' and c.relname in ('accounts','point_contributors','point_donations','gathering_entitlements','gathering_loadouts','gathering_activity_snapshots','gathering_activity_receipts','gathering_moves','premium_cosmetic_purchases','wallets','rankings','replays','rosters','grants')
  and t.tgname='wb143_account_write' and not t.tgisinternal and t.tgenabled in ('O','A')
  and t.tgfoid='world_boss_v110.guard_account_write_v143()'::regprocedure)
 and (select count(*)=2 from pg_constraint k
  where k.conrelid in ('world_boss_v110.gathering_loadouts'::regclass,'world_boss_v110.gathering_activity_snapshots'::regclass)
  and k.conname='wb143_character_fk' and k.contype='f' and k.convalidated
  and k.confrelid='public.characters'::regclass and k.confdeltype='c')
 and exists(select 1 from pg_trigger where tgrelid='world_boss_v110.events'::regclass
  and tgname='wb143_point_event_retention' and tgenabled in ('O','A')
  and tgfoid='world_boss_v110.prevent_point_event_delete_v143()'::regprocedure)
 and not exists(select 1 from unnest(array['events','accounts','point_contributors','point_donations','gathering_entitlements','gathering_activity_receipts','gathering_moves','premium_cosmetic_purchases','wallets','rankings','replays','rosters','grants']) as x(name)
  where has_table_privilege('service_role','world_boss_v110.'||x.name,'DELETE,TRUNCATE'))
$$;
revoke all on function world_boss_v110.erasure_guards_present_v143() from public,anon,authenticated;
grant execute on function world_boss_v110.erasure_guards_present_v143() to service_role;
-- Read-only worker selection hint. This is NOT a write authorization;
-- the delivery transaction must acquire the real serialization gate again.
create function world_boss_v110.reward_account_eligible_v144(p_account uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,pg_temp as $
 select exists(
  select 1 from auth.users u
  join private.account_erasure_serial_gate_candidate g on g.account_id=u.id and g.lock_slot=0
  join private.account_erasure_write_fence_candidate f on f.account_id=u.id and f.fenced=false
  where u.id=p_account
  and not exists(select 1 from private.online_account_deletion_requests_v1 d
   where d.account_id=u.id and d.status in ('reviewing','erasure_blocked'))
 )
$;
revoke all on function world_boss_v110.reward_account_eligible_v144(uuid) from public,anon,authenticated;
grant execute on function world_boss_v110.reward_account_eligible_v144(uuid) to service_role;
commit;
