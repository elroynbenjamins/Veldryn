-- REVIEW ONLY. Install atomically before first Dec 7 UTC board read.
-- Depends on frostfall-2026-immediate-hp.applied.sql. Replaces old combined cutover plan.
begin;
set local lock_timeout='5s';
do $guard$
begin
 if exists(select 1 from public.guild_pve_encounters_v1 where kind='weekly' and starts_at>=timestamptz '2026-12-07 00:00+00') then
  raise exception 'Weekly rotation already created; reconcile before applying';
 end if;
 if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='guild_pve_encounters_v1' and column_name='frostfall_hp_tripled') then
  raise exception 'Immediate Frostfall HP migration required';
 end if;
end $guard$;
alter table public.guild_pve_encounters_v1
 add column if not exists event_cycle_weekly boolean not null default false,
 add column if not exists event_original_start timestamptz;
-- Grandfather the initial full-event attempt allowance and rewards, while ending
-- combat at Monday. Keep original event visibility and the existing claim deadline.
update public.guild_pve_encounters_v1
 set event_original_start=starts_at,ends_at=least(ends_at,timestamptz '2026-12-07 00:00+00')
 where kind='event' and event_id='EVT_ANNUAL_012_2026'
 and starts_at=timestamptz '2026-12-03 00:00+00' and not event_cycle_weekly;

do $patch$
declare src text; old text; new text;
begin
 -- Reuse existing activity definition and HP brackets for weekly normal raids.
 src:=pg_get_functiondef('public.create_guild_pve_encounter_v2(uuid,text,text,text,timestamptz,timestamptz,timestamptz,text)'::regprocedure);
 if position('v_weekly_active' in src)=0 then
  old:='v_weeks numeric;';
  if position(old in src)=0 then raise exception 'Unexpected create declarations';end if;
  src:=replace(src,old,'v_weeks numeric;v_weekly_active integer;v_hp_multiplier numeric:=1;');
  old:='v_weeks:=greatest(1,least(4,extract(epoch from p_end-p_start)/604800));';
  new:=old||' if p_kind=''weekly'' and p_start>=timestamptz ''2026-12-07 00:00:00+00'' then v_weekly_active:=public.guild_pve_event_active_count_v1(p_guild,p_start);v_bracket:=case when v_weekly_active<=5 then 5 when v_weekly_active<=8 then 8 when v_weekly_active<=12 then 12 when v_weekly_active<=16 then 16 else 20 end;v_hp_multiplier:=case when v_weekly_active<=3 then 1.5 when v_weekly_active<=6 then 2 when v_weekly_active<=10 then 2.5 else 3 end;end if;';
  if position(old in src)=0 then raise exception 'Unexpected duration calculation';end if;
  src:=replace(src,old,new);
  old:='then 3 else 1 end))';
  if position(old in src)=0 then raise exception 'Unexpected immediate HP multiplier';end if;
  src:=replace(src,old,'then 3 when p_kind=''event'' and p_scope like ''event-weekly:%'' then 3 else v_hp_multiplier end))');
  -- Legacy Frostfall creation must retain the original balance duration before shortening.
  execute src;
 end if;

 -- One weekly cycle per event, shared scope across guilds. The original event
 -- timestamp remains the authorization anchor. Partial final weeks still get 3 attempts.
 src:=pg_get_functiondef('public.ensure_guild_pve_v1(uuid,timestamptz)'::regprocedure);
 if position('event-weekly:' in src)=0 then
  old:='e record;';
  if position(old in src)=0 then raise exception 'Unexpected ensure declarations';end if;
  src:=replace(src,old,'e record;v_cycle_start timestamptz;v_cycle_end timestamptz;v_scope text;');
  old:='perform public.create_guild_pve_encounter_v2(p_guild,''event:''||e.event_id||'':''||extract(epoch from e.starts_at)::text,''event'',e.name,e.starts_at,e.ends_at,greatest(e.ends_at,coalesce(e.claim_ends_at,e.ends_at+interval ''3 days'')),e.event_id);';
  new:=$replacement$
  if p_now>=timestamptz '2026-12-07 00:00+00' then
   v_cycle_start:=greatest(v_start,e.starts_at);
   v_cycle_end:=least(v_start+interval '7 days',e.ends_at);
   v_scope:='event-weekly:'||e.event_id||':'||extract(epoch from e.starts_at)::text||':'||to_char(v_start at time zone 'UTC','YYYY-MM-DD');
   perform public.create_guild_pve_encounter_v2(p_guild,v_scope,'event',e.name,v_cycle_start,v_cycle_end,
    least(greatest(e.ends_at,coalesce(e.claim_ends_at,e.ends_at+interval '3 days')),v_cycle_end+interval '7 days'),e.event_id);
   update public.guild_pve_encounters_v1 set event_cycle_weekly=true,event_original_start=e.starts_at
   where guild_id=p_guild and scope_key=v_scope and not event_cycle_weekly;
  else
   v_scope:='event:'||e.event_id||':'||extract(epoch from e.starts_at)::text;
   perform public.create_guild_pve_encounter_v2(p_guild,v_scope,'event',e.name,e.starts_at,e.ends_at,greatest(e.ends_at,coalesce(e.claim_ends_at,e.ends_at+interval '3 days')),e.event_id);
   update public.guild_pve_encounters_v1 set event_original_start=e.starts_at,ends_at=least(ends_at,timestamptz '2026-12-07 00:00+00')
   where guild_id=p_guild and scope_key=v_scope and e.event_id='EVT_ANNUAL_012_2026';
  end if;
$replacement$;
  if position(old in src)=0 then raise exception 'Unexpected event creation';end if;
  src:=replace(src,old,new);
  old:='raid.event_id=e.event_id and raid.starts_at=e.starts_at';
  if position(old in src)=0 then raise exception 'Unexpected roster scope';end if;
  src:=replace(src,old,'raid.event_id=e.event_id and raid.scope_key=v_scope');
  execute src;
 end if;

 -- Start authorization: scope-level lock and count for new event weeks, even
 -- after switching guilds. Preserve old event allowance (9) through Sunday.
 src:=pg_get_functiondef('public.attempt_guild_pve_v3(uuid,text)'::regprocedure);
 if position('event_cycle_weekly' in src)=0 then
  old:='v.starts_at=e.starts_at';
  if position(old in src)=0 then raise exception 'Unexpected attempt event authorization';end if;
  src:=replace(src,old,'v.starts_at=coalesce(e.event_original_start,e.starts_at)');
  old:='select count(*) into v_used from public.guild_pve_attempts_v3 where encounter_id=e.id and account_id=uid;';
  new:=$replacement$
  if e.event_cycle_weekly then
   perform pg_advisory_xact_lock(hashtextextended('event-week-attempt:'||uid::text||':'||e.scope_key,0));
   select count(*) into v_used from public.guild_pve_attempts_v3 a join public.guild_pve_encounters_v1 x on x.id=a.encounter_id where x.scope_key=e.scope_key and a.account_id=uid;
  else
   select count(*) into v_used from public.guild_pve_attempts_v3 where encounter_id=e.id and account_id=uid;
  end if;
$replacement$;
  if position(old in src)=0 then raise exception 'Unexpected attempt count';end if;
  src:=replace(src,old,new);
  old:='v_cap:=public.guild_pve_attempt_cap_v3(e.starts_at,e.ends_at);';
  if position(old in src)=0 then raise exception 'Unexpected attempt cap';end if;
  src:=replace(src,old,'v_cap:=case when e.event_cycle_weekly then 3 when e.frostfall_hp_tripled and e.starts_at=timestamptz ''2026-12-03 00:00+00'' then 9 else public.guild_pve_attempt_cap_v3(e.starts_at,e.ends_at) end;');
  old:='if not v_eligible then';
  if position(old in src)=0 then raise exception 'Unexpected roster guard';end if;
  src:=replace(src,old,'if not exists(select 1 from public.guild_members where guild_id=e.guild_id and account_id=uid) then raise exception ''GUILD_MEMBERSHIP_REQUIRED'';end if;if not v_eligible then');
  -- Cross-guild pending requests count toward the same weekly allowance.
  old:='if exists(select 1 from public.guild_pve_attempts_v3 where encounter_id=e.id and account_id=uid and resolved_at is null) then';
  if position(old in src)=0 then raise exception 'Unexpected pending guard';end if;
  src:=replace(src,old,'if exists(select 1 from public.guild_pve_attempts_v3 a join public.guild_pve_encounters_v1 x on x.id=a.encounter_id where a.account_id=uid and a.resolved_at is null and (a.encounter_id=e.id or (e.event_cycle_weekly and x.scope_key=e.scope_key)) and a.resolves_at>now()) then');
  -- Preserve original pending guard for same encounter, even when overdue.
  src:=replace(src,'and (a.encounter_id=e.id or (e.event_cycle_weekly and x.scope_key=e.scope_key)) and a.resolves_at>now()','and (a.encounter_id=e.id or (e.event_cycle_weekly and x.scope_key=e.scope_key and a.resolves_at>now()))');
  execute src;
 end if;

 -- Reward reductions apply only to new weekly event rows. Integer materials
 -- and candies round down, and claims retain existing deduplication.
 src:=pg_get_functiondef('public.claim_guild_pve_v1(uuid,integer)'::regprocedure);
 if position('event_cycle_weekly' in src)=0 then
  old:='v.starts_at=e.starts_at';
  if position(old in src)=0 then raise exception 'Unexpected claim event authorization';end if;
  src:=replace(src,old,'v.starts_at=coalesce(e.event_original_start,e.starts_at)');
  old:='insert into public.guild_pve_claims_v1(account_id,scope_key,milestone,encounter_id,gold)';
  if position(old in src)=0 then raise exception 'Unexpected claim insertion';end if;
  src:=replace(src,old,'if e.event_cycle_weekly then v_gold:=v_gold/2;end if; '||old);
  old:='insert into public.guild_pve_treasury_awards_v1(encounter_id,guild_id,milestone,gold,guild_xp,materials)';
  if position(old in src)=0 then raise exception 'Unexpected treasury insertion';end if;
  src:=replace(src,old,'if e.event_cycle_weekly then v_bank_gold:=v_bank_gold/2;v_bank_xp:=v_bank_xp/2;select coalesce(jsonb_object_agg(key,(value::integer/2)),''{}''::jsonb) into v_materials from jsonb_each_text(v_materials) where value::integer/2>0;end if; '||old);
  old:='v_kind:=case when p_milestone=25 then ''skill'' when p_milestone=50 then ''combat'' else ''companion'' end;';
  if position(old in src)=0 then raise exception 'Unexpected event reward calculation';end if;
  src:=replace(src,old,'if e.event_cycle_weekly then v_currency:=v_currency/2;v_candy:=v_candy/2;end if; '||old);
  execute src;
 end if;

 src:=pg_get_functiondef('public.guild_pve_board_v1()'::regprocedure);
 if position('event_cycle_weekly' in src)=0 then
  old:='v.starts_at=e.starts_at';
  if position(old in src)=0 then raise exception 'Unexpected board event authorization';end if;
  src:=replace(src,old,'v.starts_at=coalesce(e.event_original_start,e.starts_at)');
  old:='''attemptCap'',public.guild_pve_attempt_cap_v3(e.starts_at,e.ends_at)';
  if position(old in src)=0 then raise exception 'Unexpected board cap';end if;
  src:=replace(src,old,'''eventCycleWeekly'',e.event_cycle_weekly,''attemptCap'',case when e.event_cycle_weekly then 3 when e.frostfall_hp_tripled and e.starts_at=timestamptz ''2026-12-03 00:00+00'' then 9 else public.guild_pve_attempt_cap_v3(e.starts_at,e.ends_at) end');
  old:='''attemptsUsed'',coalesce((select count(*) from public.guild_pve_attempts_v3 a where a.encounter_id=e.id and a.account_id=uid),0)';
  if position(old in src)=0 then raise exception 'Unexpected board count';end if;
  src:=replace(src,old,'''attemptsUsed'',coalesce((select count(*) from public.guild_pve_attempts_v3 a join public.guild_pve_encounters_v1 x on x.id=a.encounter_id where a.account_id=uid and (a.encounter_id=e.id or (e.event_cycle_weekly and x.scope_key=e.scope_key))),0)');
  execute src;
 end if;
end $patch$;
commit;
