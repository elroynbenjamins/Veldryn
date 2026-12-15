-- Disposable empty candidate only. Do not remove reciprocal protections
-- with live records, even if the player route has been disabled.
begin;
set local lock_timeout='3s';
do $guard$
declare n text; occupied boolean;
begin
 -- Require a wholly empty schema; even a provisioned cycle or lock row
 -- prevents a destructive rollback. Missing/partial schema is an operator
 -- investigation, not permission to drop unknown data.
 foreach n in array array['events','accounts','point_contributors','point_donations','gathering_entitlements','gathering_loadouts','gathering_activity_snapshots','gathering_activity_receipts','gathering_moves','premium_cosmetic_purchases','wallets','rankings','replays','rosters','grants'] loop
  if to_regclass('world_boss_v110.'||n) is null then
   raise exception 'WORLD_BOSS_SCHEMA_INCOMPLETE_REVIEW_REQUIRED';
  end if;
  execute format('lock table world_boss_v110.%I in access exclusive mode',n);
  execute format('select exists(select 1 from world_boss_v110.%I)',n) into occupied;
  if occupied then raise exception 'WORLD_BOSS_HISTORY_PRESENT_DISABLE_INGRESS_INSTEAD'; end if;
 end loop;
end $guard$;

drop trigger if exists wb_external_start_v137 on public.coop_account_reservations;
drop trigger if exists wb_external_start_v137 on public.live_dungeon_account_slots;
drop trigger if exists wb_external_start_v137 on public.guild_pve_attempts_v3;
drop trigger if exists wb_external_start_v137 on private.party_event_boss_loadouts_v2;
drop trigger if exists wb_external_start_v137 on public.shared_world_world_boss_attempts;
drop function if exists world_boss_v110.external_guards_present_v137();
drop function if exists world_boss_v110.guard_external_reservation_v137();
drop function if exists world_boss_v110.assert_external_start_v137(uuid);
commit;
