-- Destructive rollback ONLY for disposable empty/unlaunched candidate schemas.
-- For an actual event, disable ingress and jobs; preserve earned ownership,
-- outstanding grants, account wallets, receipts and the schema.
begin;
do $guard$
begin
 if to_regclass('world_boss_v110.events') is not null then
  if exists(select 1 from world_boss_v110.events where camp_recipe_version='wb_contribution_v121')
   or exists(select 1 from world_boss_v110.accounts where doc is not null)
   or exists(select 1 from world_boss_v110.grants)
   or exists(select 1 from world_boss_v110.wallets)
   or exists(select 1 from world_boss_v110.gathering_entitlements)
   or exists(select 1 from world_boss_v110.premium_cosmetic_purchases)
  then raise exception 'WORLD_BOSS_HISTORY_PRESENT_DISABLE_INGRESS_INSTEAD'; end if;
 end if;
end $guard$;
drop schema if exists world_boss_v110 cascade;
commit;
