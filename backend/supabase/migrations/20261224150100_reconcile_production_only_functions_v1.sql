-- Bring three functions in line with production, where they were changed by hand after the
-- repository body was written. Production already has exactly these bodies, so this migration
-- changes nothing there. It exists so that the repository no longer carries older versions
-- that a later rewrite would silently bring back.
--
-- Every block looks at the current body first: production body -> skip, known older repository
-- body -> replace, anything else -> stop. create or replace keeps owner and grants.

-- claim_guild_pve_v1 reads this column. Production added it with 20261204083000
-- (docs/operations/recovered-migrations), which is not part of this folder.
do $column$
begin
 if not exists(select 1 from pg_attribute where attrelid='public.guild_pve_encounters_v1'::regclass and attname='rebalance_earned_milestone' and not attisdropped) then
  alter table public.guild_pve_encounters_v1 add column rebalance_earned_milestone integer not null default 0 check (rebalance_earned_milestone in (0,25,50,100));
 end if;
end $column$;

-- rebased-on: 20261204083000
-- A milestone earned before an event boss was rebalanced stays claimable; numeric comparison cannot overflow.
do $reconcile$
declare v_body text;
begin
 select md5(prosrc) into strict v_body from pg_proc where oid='public.claim_guild_pve_v1(uuid,integer)'::regprocedure;
 if v_body='0298f437bdca1773271797c99d8996f1' then return; end if;
 if v_body<>'977313ccd46ab8fe89d23da1810af347' then raise exception 'RECONCILE_DRIFT: public.claim_guild_pve_v1 is neither the production nor the known repository body'; end if;
 execute $definition$
CREATE OR REPLACE FUNCTION public.claim_guild_pve_v1(p_encounter uuid, p_milestone integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid uuid:=auth.uid();gid uuid;e record;g record;v_gold integer;v_count integer;v_currency integer:=0;v_candy integer:=0;v_account jsonb;v_kind text;v_bank_gold integer;v_bank_xp integer;v_materials jsonb;v_award_count integer;v_bank_materials jsonb;v_resource record;
begin
 if uid is null then raise exception 'AUTH_REQUIRED';end if;
 if p_milestone not in(25,50,100) or p_milestone is null then raise exception 'INVALID_MILESTONE';end if;
 -- Lock the same account state used by gameplay so wallet updates cannot be overwritten.
 select * into g from public.online_game_states where account_id=uid for update;
 if g.character_id is null or g.state->'character' is null or g.state->'character'='null'::jsonb then raise exception 'CHARACTER_REQUIRED';end if;
 select guild_id into gid from public.guild_members where account_id=uid limit 1 for share;
 select * into e from public.guild_pve_encounters_v1 where id=p_encounter and guild_id=gid;
 if e.id is null then raise exception 'GUILD_MEMBERSHIP_REQUIRED';end if;
 if exists(select 1 from public.guild_pve_claims_v1 where account_id=uid and scope_key=e.scope_key and milestone=p_milestone) then return jsonb_build_object('alreadyClaimed',true);end if;
 if e.kind='event' and not exists(select 1 from public.visible_live_events() v where v.event_id=e.event_id and v.starts_at=e.starts_at) then raise exception 'EVENT_UNAVAILABLE';end if;
 if now()>=e.claim_ends_at then raise exception 'CLAIM_WINDOW_ENDED';end if;
 if e.damage::numeric*100<e.max_hp::numeric*p_milestone and e.rebalance_earned_milestone<p_milestone then raise exception 'MILESTONE_NOT_REACHED';end if;
 if coalesce((select damage from public.guild_pve_members_v1 where encounter_id=e.id and account_id=uid),0)<1000 then raise exception 'CONTRIBUTE_1000_DAMAGE';end if;
 v_gold:=case when e.kind='event' then case p_milestone when 25 then 250 when 50 then 500 else 1000 end else 0 end;
 insert into public.guild_pve_claims_v1(account_id,scope_key,milestone,encounter_id,gold) values(uid,e.scope_key,p_milestone,e.id,v_gold) on conflict do nothing;
 get diagnostics v_count=row_count;
 if v_count=0 then return jsonb_build_object('alreadyClaimed',true);end if;
 if v_gold>0 then
  insert into public.character_wallets(character_id,gold) values(g.character_id,v_gold) on conflict(character_id) do update set gold=public.character_wallets.gold+excluded.gold;
  update public.online_game_states set revision=revision+1,updated_at=now(),state=jsonb_set(state,'{character,gold}',to_jsonb((select gold from public.character_wallets where character_id=g.character_id))) where account_id=uid;
 end if;
 -- A guild receives each milestone once, even when several members claim it.
 v_bank_gold:=case when e.kind='event' then case p_milestone when 25 then 5000 when 50 then 10000 else 20000 end else case p_milestone when 25 then 2500 when 50 then 5000 else 10000 end end;
 v_bank_xp:=case when e.kind='event' then case p_milestone when 25 then 150 when 50 then 300 else 600 end else case p_milestone when 25 then 100 when 50 then 200 else 400 end end;
 v_materials:=case
  when e.kind='weekly' and p_milestone=25 then '{"MOSS_FIBER":50,"GREENWOOD_LOG":25}'::jsonb
  when e.kind='weekly' and p_milestone=50 then '{"IRONWOOD_LOG":40,"ASTER_IRON_INGOT":10}'::jsonb
  when e.kind='weekly' then '{"IRONWOOD_LOG":100,"ASTER_IRON_INGOT":25,"OATHGLASS_SHARD":5}'::jsonb
  when p_milestone=25 then '{"MOSS_FIBER":75,"GREENWOOD_LOG":40}'::jsonb
  when p_milestone=50 then '{"IRONWOOD_LOG":75,"ASTER_IRON_INGOT":20}'::jsonb
  else '{"IRONWOOD_LOG":150,"ASTER_IRON_INGOT":40,"OATHGLASS_SHARD":10}'::jsonb end;
 insert into public.guild_pve_treasury_awards_v1(encounter_id,guild_id,milestone,gold,guild_xp,materials)
 values(e.id,gid,p_milestone,v_bank_gold,v_bank_xp,v_materials) on conflict do nothing;
 get diagnostics v_award_count=row_count;
 if v_award_count=1 then
  insert into public.guild_pve_treasury_v1(guild_id) values(gid) on conflict do nothing;
  select materials into v_bank_materials from public.guild_pve_treasury_v1 where guild_id=gid for update;
  for v_resource in select key,value from jsonb_each_text(v_materials) loop
   v_bank_materials:=jsonb_set(v_bank_materials,array[v_resource.key],to_jsonb(coalesce((v_bank_materials->>v_resource.key)::bigint,0)+v_resource.value::bigint));
  end loop;
  update public.guild_pve_treasury_v1 set gold=gold+v_bank_gold,materials=v_bank_materials,updated_at=now() where guild_id=gid;
  update public.guilds guild set xp=guild.xp+v_bank_xp,
   level=greatest(guild.level,1+(select count(*) from unnest(array[1200,3200,6500,11000,17000,24500,33500,44000,56000]) as thresholds(required_xp) where guild.xp+v_bank_xp>=thresholds.required_xp))
   where id=gid;
 end if;
 if e.kind='event' then
 v_currency:=case p_milestone when 25 then 100 when 50 then 200 else 400 end;
 v_candy:=case when p_milestone=100 then 2 else 1 end;
 v_kind:=case when p_milestone=25 then 'skill' when p_milestone=50 then 'combat' else 'companion' end;
 v_account:=coalesce(g.state->'account','{}'::jsonb);
 v_account:=jsonb_set(v_account,'{eventCurrencyBalanceById}',coalesce(v_account->'eventCurrencyBalanceById','{}'::jsonb)||jsonb_build_object(e.event_id,coalesce((v_account#>>array['eventCurrencyBalanceById',e.event_id])::bigint,0)+v_currency));
 v_account:=jsonb_set(v_account,'{eventProgressById}',coalesce(v_account->'eventProgressById','{}'::jsonb)||jsonb_build_object(e.event_id,coalesce((v_account#>>array['eventProgressById',e.event_id])::bigint,0)+v_currency));
 v_kind:=e.event_id||':candy:'||v_kind;
 v_account:=jsonb_set(v_account,'{eventCandyChargesById}',coalesce(v_account->'eventCandyChargesById','{}'::jsonb)||jsonb_build_object(v_kind,coalesce((v_account#>>array['eventCandyChargesById',v_kind])::bigint,0)+v_candy));
 if e.event_id='EVT_ANNUAL_010_2026' then
   if p_milestone>=25 then insert into public.guild_cosmetic_unlocks(guild_id,unlock_id,source_kind,source_ref) values(gid,'name_halloween_orange','event',e.event_id) on conflict do nothing; end if;
   if p_milestone>=50 then insert into public.guild_cosmetic_unlocks(guild_id,unlock_id,source_kind,source_ref) values(gid,'border_halloween_veil','event',e.event_id) on conflict do nothing; end if;
   if p_milestone>=100 then
     insert into public.guild_cosmetic_unlocks(guild_id,unlock_id,source_kind,source_ref) values(gid,'halloween_pumpkin_lantern','event',e.event_id) on conflict do nothing;
     insert into public.guild_cosmetic_unlocks(guild_id,unlock_id,source_kind,source_ref) values(gid,'halloween_bat_moon','event',e.event_id) on conflict do nothing;
   end if;
 end if;
 update online_game_states set state=jsonb_set(state,'{account}',v_account) where account_id=uid;
 end if;
 return jsonb_build_object('alreadyClaimed',false,'gold',v_gold,'eventCurrency',v_currency,'candy',v_candy,'guildBankGold',case when v_award_count=1 then v_bank_gold else 0 end,'guildXp',case when v_award_count=1 then v_bank_xp else 0 end);
end $function$
$definition$;
end $reconcile$;

-- rebased-on: production body of 2026-12-24
-- Receipt lookup before the calculation, with trimmed keys, and half weight per contribution unit.
do $reconcile$
declare v_body text;
begin
 select md5(prosrc) into strict v_body from pg_proc where oid='public.guild_activity_award_v1(uuid,text,text,integer,timestamptz)'::regprocedure;
 if v_body='e3850e2fdcf8cbd930e13bbcfdaf068c' then return; end if;
 if v_body<>'3fa68b0f3bca1ec34e20155af9192e24' then raise exception 'RECONCILE_DRIFT: public.guild_activity_award_v1 is neither the production nor the known repository body'; end if;
 execute $definition$
CREATE OR REPLACE FUNCTION public.guild_activity_award_v1(p_guild_id uuid, p_source_kind text, p_source_id text, p_contribution_units integer, p_occurred_at timestamp with time zone DEFAULT clock_timestamp())
 RETURNS TABLE(meter_bps integer, awarded_bps integer, target_units integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
declare v_target integer;v_award integer;v_existing integer;v_today date:=(p_occurred_at at time zone 'UTC')::date;
 v_effective_units integer;
begin
 if p_contribution_units<=0 then raise exception 'GUILD_ACTIVITY_INVALID_UNITS'; end if;
 if nullif(trim(p_source_kind),'') is null or nullif(trim(p_source_id),'') is null then raise exception 'GUILD_ACTIVITY_SOURCE_REQUIRED'; end if;
 -- Idempotency must precede any new calculation: retries keep the original award.
 select r.awarded_bps into v_existing from private.guild_activity_receipts r
 where r.guild_id=p_guild_id and r.source_kind=trim(p_source_kind) and r.source_id=trim(p_source_id);
 if v_existing is not null then
  return query select s.meter_bps,v_existing,public.guild_activity_target_units_v1(p_guild_id)
   from public.guild_activity_state s where s.guild_id=p_guild_id;
  return;
 end if;
 perform public.guild_activity_apply_decay_v1(p_guild_id,v_today);
 v_target:=public.guild_activity_target_units_v1(p_guild_id);
 v_effective_units:=least(2147483647,(ceil(p_contribution_units::numeric / 10)*5))::integer;
 v_award:=least(11000,greatest(1,ceil(v_effective_units::numeric/v_target*10000)::integer));
 insert into private.guild_activity_receipts(guild_id,source_kind,source_id,contribution_units,awarded_bps)
 values(p_guild_id,trim(p_source_kind),trim(p_source_id),p_contribution_units,v_award);
 update public.guild_activity_state as target
 set meter_bps=least(11000,target.meter_bps+v_award),updated_at=p_occurred_at
 where target.guild_id=p_guild_id;
 return query select s.meter_bps,v_award,v_target from public.guild_activity_state s where s.guild_id=p_guild_id;
end $function$
$definition$;
end $reconcile$;

-- rebased-on: production body of 2026-12-24
-- Integer thresholds of the account-wide Exploration curve (release-candidates/account-exploration-xp-curve-v2.sql).
do $reconcile$
declare v_body text;
begin
 select md5(prosrc) into strict v_body from pg_proc where oid='public.scouting_skill_level_from_xp_v1(bigint)'::regprocedure;
 if v_body='590430be67b7db8f8babf41419b652bc' then return; end if;
 if v_body<>'8c5e72cd798a77447e5f47acaec2418e' then raise exception 'RECONCILE_DRIFT: public.scouting_skill_level_from_xp_v1 is neither the production nor the known repository body'; end if;
 execute $definition$
CREATE OR REPLACE FUNCTION public.scouting_skill_level_from_xp_v1(p_xp bigint)
 RETURNS integer
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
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
end $function$
$definition$;
end $reconcile$;
