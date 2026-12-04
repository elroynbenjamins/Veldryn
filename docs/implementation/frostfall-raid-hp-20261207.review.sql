-- REVIEW / staging rehearsal first. Production apply no earlier than 2026-12-07 00:00 UTC.
-- Execute as migration owner. Preserve existing receipts, damage, claims and treasury awards.
-- Install before the first new weekly encounter is created, or reconcile it separately.
-- Existing weekly encounters, including claim-only rows, must not be rebalanced.
begin;
set local lock_timeout = '5s';
do $guard$
begin
 if now() < timestamptz '2026-12-07 00:00:00+00' then
  raise exception 'Frostfall HP cutover is not due';
 end if;
end $guard$;
alter table public.guild_pve_encounters_v1
 add column if not exists frostfall_hp_tripled boolean not null default false,
 add column if not exists rebalance_earned_milestone integer not null default 0
 check (rebalance_earned_milestone in (0,25,50,100));

-- Take the snapshot and scale once. Pending attempts retain their reserved damage.
update public.guild_pve_encounters_v1
set rebalance_earned_milestone=greatest(rebalance_earned_milestone,
 case when damage>=max_hp then 100 when damage::numeric*2>=max_hp then 50
 when damage::numeric*4>=max_hp then 25 else 0 end),
 max_hp=max_hp*3,personal_cap=personal_cap*3,frostfall_hp_tripled=true
where kind='event' and event_id='EVT_ANNUAL_012_2026'
 and starts_at=timestamptz '2026-12-03 00:00:00+00'
 and ends_at>now() and not frostfall_hp_tripled;

-- Narrow, guarded edits to deployed functions. Fail closed if a newer
-- implementation changed the expected source; do not overwrite unrelated changes.
do $patch$
declare src text; old text; new text;
begin
 src:=pg_get_functiondef('public.create_guild_pve_encounter_v2(uuid,text,text,text,timestamptz,timestamptz,timestamptz,text)'::regprocedure);
 if position('v_weekly_active' in src)=0 and exists(
  select 1 from public.guild_pve_encounters_v1
  where kind='weekly' and starts_at>=timestamptz '2026-12-07 00:00:00+00'
 ) then
  raise exception 'New weekly encounter already created; reconcile explicitly before cutover';
 end if;
 if position('frostfall_hp_tripled' in src)>0 and position('v_weekly_active' in src)=0 then
  raise exception 'Earlier Frostfall-only patch detected; reconcile create function';
 end if;
 if position('frostfall_hp_tripled' in src)=0 then
  -- Weekly scaling uses the same server-owned activity definition as seasonal raids:
  -- level >=10 and at least three distinct presence buckets in the previous 7 days.
  -- Keep the fixed roster eligibility and do not touch earlier weekly encounters.
  old:='v_weeks numeric;';
  new:='v_weeks numeric;v_weekly_active integer;v_hp_multiplier numeric:=1;';
  if position(old in src)=0 then raise exception 'Unexpected create declarations';end if;
  src:=replace(src,old,new);
  old:='v_weeks:=greatest(1,least(4,extract(epoch from p_end-p_start)/604800));';
  new:=old||' if p_kind=''weekly'' and p_start>=timestamptz ''2026-12-07 00:00:00+00'' then v_weekly_active:=public.guild_pve_event_active_count_v1(p_guild,p_start);v_bracket:=case when v_weekly_active<=5 then 5 when v_weekly_active<=8 then 8 when v_weekly_active<=12 then 12 when v_weekly_active<=16 then 16 else 20 end;v_hp_multiplier:=case when v_weekly_active<=3 then 1.5 when v_weekly_active<=6 then 2 when v_weekly_active<=10 then 2.5 else 3 end;end if;';
  if position(old in src)=0 then raise exception 'Unexpected weekly duration calculation';end if;
  src:=replace(src,old,new);
  old:='max_hp,roster_size,personal_cap,daily_cap)';
  new:='max_hp,roster_size,personal_cap,daily_cap,frostfall_hp_tripled)';
  if position(old in src)=0 then raise exception 'Unexpected create column signature';end if;
  src:=replace(src,old,new);
  old:='ceil(v_bracket*15000*v_weeks),v_bracket,ceil(30000*v_weeks),6000)';
  new:='ceil(ceil(v_bracket*15000*v_weeks)*(case when p_kind=''event'' and p_event=''EVT_ANNUAL_012_2026'' and p_start=timestamptz ''2026-12-03 00:00:00+00'' then 3 else v_hp_multiplier end)),v_bracket,ceil(ceil(30000*v_weeks)*(case when p_kind=''event'' and p_event=''EVT_ANNUAL_012_2026'' and p_start=timestamptz ''2026-12-03 00:00:00+00'' then 3 else v_hp_multiplier end)),6000,(p_kind=''event'' and coalesce(p_event,'''')=''EVT_ANNUAL_012_2026'' and p_start=timestamptz ''2026-12-03 00:00:00+00''))';
  if position(old in src)=0 then raise exception 'Unexpected create balance expression';end if;
  execute replace(src,old,new);
 end if;
 src:=pg_get_functiondef('public.claim_guild_pve_v1(uuid,integer)'::regprocedure);
 if position('rebalance_earned_milestone' in src)=0 then
  old:='if e.damage*100<e.max_hp*p_milestone then';
  new:='if e.damage::numeric*100<e.max_hp::numeric*p_milestone and e.rebalance_earned_milestone<p_milestone then';
  if position(old in src)=0 then raise exception 'Unexpected claim milestone guard';end if;
  execute replace(src,old,new);
 end if;
 src:=pg_get_functiondef('public.guild_pve_board_v1()'::regprocedure);
 if position('rebalance_earned_milestone' in src)=0 then
  old:='''maxHp'',e.max_hp,''damage'',e.damage';
  new:='''maxHp'',e.max_hp,''earnedMilestone'',e.rebalance_earned_milestone,''damage'',e.damage';
  if position(old in src)=0 then raise exception 'Unexpected board projection';end if;
  execute replace(src,old,new);
 end if;
end $patch$;
-- Verify scoped encounters after applying, before committing.
do $verify$
begin
 if exists(select 1 from public.guild_pve_encounters_v1
 where kind='event' and event_id='EVT_ANNUAL_012_2026'
 and starts_at=timestamptz '2026-12-03 00:00:00+00'
 and ends_at>now() and not frostfall_hp_tripled) then
 raise exception 'Frostfall scaling incomplete';end if;
end $verify$;
commit;
