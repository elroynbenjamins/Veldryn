-- Coordinated 2.0.2 cutover only: stop old Scouting/gameplay writers before
-- applying, deploy matching backend and minimum mobile build before reopening.
-- Do not apply as a standalone online migration against old Edge bundles.
begin;
select pg_advisory_xact_lock(hashtextextended('scouting-hosted-cutover-v1',0));
lock table public.account_exploration_v1 in access exclusive mode;
create or replace function public.scouting_skill_level_from_xp_v1(p_xp bigint)
returns integer language plpgsql immutable security invoker set search_path=pg_catalog as $$
declare
  -- Canonical integer cumulative thresholds, indexed by level 1–100.
  thresholds constant bigint[]:=array[0,300,1044,2322,4203,6744,10648,16261,23955,34117,47158,62509,80355,100894,124323,150839,180639,213924,250913,291808,336824,386171,440078,498755,562436,631340,705703,785753,871721,963845,1062365,1166490,1276369,1392161,1514012,1642085,1776524,1917485,2065131,2219611,2381080,2549700,2725629,2909028,3100052,3298864,3505622,3720486,3943624,4175203,4415383,4662265,4915903,5176357,5443675,5717905,5999095,6287305,6582577,6884965,7194517,7511275,7835281,8166595,8505259,8851315,9204811,9565795,9934315,10310413,10694131,11085523,11484619,11891467,12306109,12728581,13158937,13597213,14043445,14497687,14959975,15430345,15908845,16395505,16890373,17393485,17904877,18424591,18952663,19489135,20034049,20587441,21149347,21719797,22298839,22886503,23482831,24087859,24701611,25324141];
  l integer;
begin
  if p_xp is null or p_xp<0 then raise exception 'INVALID_EXPLORATION_XP';end if;
  for l in reverse 100..1 loop
    if p_xp>=thresholds[l] then return l;end if;
  end loop;
  return 1;
end $$;
-- XP and ownership evidence remain untouched. Existing frozen quotes,
-- claims, discovered routes and elite evidence are not rewritten.
update public.account_exploration_v1
set level=public.scouting_skill_level_from_xp_v1(xp),updated_at=now()
where level<>public.scouting_skill_level_from_xp_v1(xp);
commit;
