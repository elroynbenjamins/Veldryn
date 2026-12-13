-- Bonding currency faucet 2.0: widen the Bondstone roll in regional (dungeon) chests.
--
-- Only the reward allowlist moves here. The weights that decide how often each
-- row is drawn live in backend/src/server/coop/regional-reward-chests-v1.mjs and
-- are raised in the same change (Asterfall 3 -> 6, Sunscar 5 -> 9,
-- Frostmarch 7 -> 11 out of 100). This function is the server-side allowlist the
-- opening RPC validates every roll against, so Asterfall's Bondstone quantity
-- has to widen from 1-1 to 1-2 here or a legitimate two-stone roll is rejected
-- as invalid_chest_rolls. Every other row is unchanged and restated verbatim
-- because the function must be replaced whole.
--
-- Earned-chest Bondstone yield goes from ~1.26 to ~2.34 per account per UTC
-- week. The weekly earned limit (3 per region) and the shop limit are untouched,
-- so the faucet stays bounded.
begin;

do $guard$
begin
 if to_regprocedure('public.regional_chest_reward_table_v2()') is null
 then raise exception 'REGIONAL_CHESTS_V2_REQUIRED';end if;
end $guard$;

create or replace function public.regional_chest_reward_table_v2()
returns table(region text,kind text,reward_id text,min_qty integer,max_qty integer)
language sql immutable set search_path='' as $$
 values
 ('Asterfall','bank','MOSS_FIBER',50,100),('Asterfall','bank','GREENWOOD_LOG',50,100),
 ('Asterfall','bank','WOLF_PELT',30,60),('Asterfall','bank','IRONWOOD_LOG',30,60),
 ('Asterfall','account_resource','companionEssence',25,50),('Asterfall','bound_material','TEMPERING_DUST',5,10),
 ('Asterfall','bound_material','GEM_DUST',3,6),('Asterfall','account_resource','bondstones',1,2),
 ('Asterfall','bound_material','TEMPERING_CORE',1,1),
 ('Sunscar','bank','DUNEWOOD',50,100),('Sunscar','bank','SUNSCALE',50,100),
 ('Sunscar','bank','SUNSTONE_INGOT',20,40),
 ('Sunscar','account_resource','companionEssence',40,80),('Sunscar','bound_material','TEMPERING_DUST',8,15),
 ('Sunscar','bound_material','GEM_DUST',5,10),('Sunscar','account_resource','bondstones',1,2),
 ('Sunscar','bound_material','TEMPERING_CORE',1,2),
 ('Frostmarch','bank','WHITEPINE_LOG',40,80),('Frostmarch','bank','FROSTIRON',30,60),
 ('Frostmarch','bank','RIME_RESIN',30,60),
 ('Frostmarch','account_resource','companionEssence',60,100),('Frostmarch','bound_material','TEMPERING_DUST',10,20),
 ('Frostmarch','bound_material','GEM_DUST',8,12),('Frostmarch','account_resource','bondstones',1,2),
 ('Frostmarch','bound_material','TEMPERING_CORE',1,2)
$$;

revoke all on function public.regional_chest_reward_table_v2() from public,anon,authenticated;
grant execute on function public.regional_chest_reward_table_v2() to service_role;

commit;
