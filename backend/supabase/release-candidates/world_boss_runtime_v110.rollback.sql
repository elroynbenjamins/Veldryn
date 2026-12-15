-- Disposable, entirely empty candidate schema only. Disable all ingress,
-- jobs and writers first. No destructive rollback after provisioning.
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
drop schema world_boss_v110 cascade;
commit;
