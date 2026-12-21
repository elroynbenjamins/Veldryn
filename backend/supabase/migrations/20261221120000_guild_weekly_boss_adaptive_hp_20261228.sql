-- Weekly Guild Boss: guilds that clear the weekly boss without needing their
-- attempts get a tougher boss. Nothing else changes.
--
-- Pressure = resolved attempts spent to land the killing blow, over the attempts
-- the accounts that actually raided had available that week. A guild that kills
-- with half its raid attempts unspent has pressure .5; one that needs every
-- attempt has pressure 1 and keeps the standard HP.
--
-- Evidence rules, so HP never moves on noise:
--  * only the last 3 finished weekly encounters inside 35 days count;
--  * at least 2 of them must exist and every one of them must have been defeated;
--  * the denominator counts only accounts that attempted before the kill, so
--    inactive members never inflate the multiplier;
--  * the multiplier is bounded to 1.00x-1.75x in .05 steps and keeps 15% slack
--    against the attempts those same raiders demonstrably had.
--
-- The multiplier is recomputed from history at each weekly creation, so a guild
-- whose raid gets harder (or whose roster thins out) falls back on its own.
-- Seasonal/event HP, caps, attempts, rewards and existing encounters are untouched.
-- First affected reset: 2026-12-28 00:00 UTC. HP stays frozen at creation.
begin;

create or replace function public.guild_pve_weekly_clear_pressure_v1(p_guild uuid,p_asof timestamptz)
returns numeric language sql stable security invoker set search_path='' as $pressure$
  with weeks as (
    select e.id,e.max_hp,e.starts_at,e.ends_at,(e.damage>=e.max_hp) as defeated
    from public.guild_pve_encounters_v1 e
    where e.guild_id=p_guild and e.kind='weekly'
      and e.ends_at<=p_asof and e.starts_at>=p_asof-interval '35 days'
    order by e.starts_at desc
    limit 3
  ),
  settled as (
    select w.id,a.account_id,a.resolved_at,
      sum(a.damage) over (
        partition by w.id order by a.resolved_at,a.account_id,a.request_id
        rows between unbounded preceding and current row) as cumulative
    from weeks w
    join public.guild_pve_attempts_v3 a on a.encounter_id=w.id
    where a.resolved_at is not null and w.defeated
  ),
  kills as (
    select s.id,min(s.resolved_at) as killed_at
    from settled s join weeks w on w.id=s.id
    where s.cumulative>=w.max_hp
    group by s.id
  ),
  pressure as (
    select w.id,
      count(*) filter (where s.resolved_at<=k.killed_at)::numeric as spent,
      (count(distinct s.account_id) filter (where s.resolved_at<=k.killed_at)
        *public.guild_pve_attempt_cap_v3(w.starts_at,w.ends_at))::numeric as available
    from weeks w
    join kills k on k.id=w.id
    join settled s on s.id=w.id
    group by w.id,k.killed_at,w.starts_at,w.ends_at
  )
  -- Thin or incomplete evidence returns null: the caller keeps standard HP.
  select case
    when (select count(*) from weeks)<2 then null
    when (select count(*) from weeks where not defeated)>0 then null
    when (select count(*) from pressure where available>0)<(select count(*) from weeks) then null
    else (select avg(least(1,spent/available)) from pressure where available>0)
  end;
$pressure$;
revoke all on function public.guild_pve_weekly_clear_pressure_v1(uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.guild_pve_weekly_clear_pressure_v1(uuid,timestamptz) to service_role;

create or replace function public.guild_pve_weekly_difficulty_v1(p_guild uuid,p_asof timestamptz)
returns numeric language sql stable security invoker set search_path='' as $difficulty$
  select case
    when p is null or p<=0 then 1::numeric
    else least(1.75,greatest(1,floor(.85/p*20)/20))
  end
  from (select public.guild_pve_weekly_clear_pressure_v1(p_guild,p_asof) as p) evidence;
$difficulty$;
revoke all on function public.guild_pve_weekly_difficulty_v1(uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.guild_pve_weekly_difficulty_v1(uuid,timestamptz) to service_role;

-- Patch only the weekly HP expression of the deployed creation function.
-- Roster capture, uniqueness, caps and entitlement behavior stay as deployed.
do $patch$
declare
  src text;
  marker constant text := 'public.guild_pve_weekly_difficulty_v1(p_guild,p_start)';
  base_hp constant text := 'greatest(75000::bigint,40000::bigint*least(20,public.guild_pve_event_active_count_v1(p_guild,p_start))-100000)';
  scaled_hp constant text := 'ceil('||base_hp||'*(case when p_start>=timestamptz ''2026-12-28 00:00:00+00'' then public.guild_pve_weekly_difficulty_v1(p_guild,p_start) else 1 end))::bigint';
begin
  src:=pg_get_functiondef('public.create_guild_pve_encounter_v2(uuid,text,text,text,timestamptz,timestamptz,timestamptz,text)'::regprocedure);
  if position(marker in src)>0 then return; end if;
  if (length(src)-length(replace(src,base_hp,'')))/length(base_hp)<>1 then
    raise exception 'Expected exactly one weekly Guild Boss HP expression; review required';
  end if;
  execute replace(src,base_hp,scaled_hp);
end
$patch$;

commit;
