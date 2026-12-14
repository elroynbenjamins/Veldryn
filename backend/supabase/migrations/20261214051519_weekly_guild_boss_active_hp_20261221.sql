-- Weekly guild boss HP only. The first new UTC reset is 2026-12-21.
-- Existing encounters, seasonal/event HP, caps, attempts and rewards stay intact.
do $patch$
declare
 src text;
 old_hp text;
 new_hp text;
 marker constant text := 'p_start>=timestamptz ''2026-12-21 00:00:00+00''';
 live_hp constant text := 'ceil(ceil(v_bracket*15000*v_weeks)*(case when p_kind=''event'' and p_event=''EVT_ANNUAL_012_2026'' and p_start=timestamptz ''2026-12-03 00:00:00+00'' then 3 else 1 end))';
 staging_hp constant text := 'ceil(ceil(v_bracket*15000*v_weeks)*(case when p_kind=''event'' and p_event=''EVT_ANNUAL_012_2026'' and p_start=timestamptz ''2026-12-03 00:00:00+00'' then 3 when p_kind=''event'' and p_scope like ''event-weekly:%'' then 3 else v_hp_multiplier end))';
begin
 src:=pg_get_functiondef('public.create_guild_pve_encounter_v2(uuid,text,text,text,timestamptz,timestamptz,timestamptz,text)'::regprocedure);
 if position(marker in src)>0 then return; end if;
 if position(live_hp in src)>0 then old_hp:=live_hp;
 elsif position(staging_hp in src)>0 then old_hp:=staging_hp;
 else raise exception 'Unexpected guild encounter HP definition; review required'; end if;
 if (length(src)-length(replace(src,old_hp,'')))/length(old_hp)<>1 then
  raise exception 'Expected exactly one HP expression';
 end if;
 new_hp:='case when p_kind=''weekly'' and '||marker||
  ' then greatest(75000::bigint,40000::bigint*least(20,public.guild_pve_event_active_count_v1(p_guild,p_start))-100000) else '||old_hp||' end';
 execute replace(src,old_hp,new_hp);
end
$patch$;

