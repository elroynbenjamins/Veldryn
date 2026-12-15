-- Minimal-schema disposable fixture only. Invoked by the loopback PG17 harness.
-- psql meta-commands intentionally execute the real release candidate files.
insert into auth.users values ('00000000-0000-4000-a000-000000000001');
insert into public.online_game_states(account_id,state) values
 ('00000000-0000-4000-a000-000000000001','{"inventory":{"capacity":100,"stacks":[]},"bank":{"capacity":0,"stacks":[]},"overflow":{"stacks":[]},"character":{"level":25},"account":{"gemPityBySource":{},"unlockedKnowledgeIds":[]}}');
create function public.qa_gem_total(p_pattern text) returns bigint language sql stable as $$
 select coalesce(sum((s->>'quantity')::bigint),0) from public.online_game_states g cross join lateral jsonb_array_elements(g.state#>'{inventory,stacks}') s where s->>'itemId' ~ p_pattern
$$;
create function public.qa_gem_set_pity(p_source text,p_pity integer) returns void language sql as $$
 update public.online_game_states set state=jsonb_set(state,array['account','gemPityBySource',p_source],to_jsonb(p_pity),true)
$$;
create function public.qa_regional(p_id uuid) returns jsonb language sql as $$
 select public.settle_regional_gem_source_server_v1('00000000-0000-4000-a000-000000000001','ZONE_010','regional:'||p_id)
$$;
insert into public.regional_combat_receipts_v1(receipt_id,account_id,zone_id,encounter_kind,completed_at,result)
 values ('00000000-0000-4000-a000-000000000011','00000000-0000-4000-a000-000000000001','ZONE_010','regional_boss',now(),'{"victory":true}');
insert into public.expedition_runs(id,expedition_id,coop_mode,phase,route_graph_json)
 values ('00000000-0000-4000-a000-000000000021','EXP_001','live','completed','{"nodes":[{"kind":"boss","contentId":"BOSS_EXP_ROOT"}]}');
\ir ../release-candidates/native-gem-reward-activate-v2.sql
insert into public.regional_combat_receipts_v1(receipt_id,account_id,zone_id,encounter_kind,completed_at,result) values
 ('00000000-0000-4000-a000-000000000012','00000000-0000-4000-a000-000000000001','ZONE_010','regional_boss',now(),'{"victory":true}'),
 ('00000000-0000-4000-a000-000000000013','00000000-0000-4000-a000-000000000001','ZONE_010','regional_boss',now(),'{"victory":false}'),
 ('00000000-0000-4000-a000-000000000014','00000000-0000-4000-a000-000000000001','ZONE_010','regional_boss',now(),'{"victory":true}');
insert into public.expedition_runs(id,expedition_id,coop_mode,phase,route_graph_json) values
 ('00000000-0000-4000-a000-000000000022','EXP_001','live','completed','{"nodes":[{"kind":"boss","contentId":"BOSS_EXP_ROOT"}]}'),
 ('00000000-0000-4000-a000-000000000023','EXP_001','live','completed','{"nodes":[{"kind":"boss","contentId":"BOSS_EXP_ROOT"}]}');
do $regional$
declare a jsonb;b jsonb; rev bigint;
begin
 perform public.qa_gem_set_pity('ZONE_010',99);
 a:=public.qa_regional('00000000-0000-4000-a000-000000000011');
 if coalesce(a->>'gemItemId','') !~ '^raw_gem:effect_' or a->>'pityTriggered' is distinct from 'true' or public.qa_gem_total('^raw_gem:effect_')<>1 then raise exception 'old_regional_entitlement_changed:%',a;end if;
 perform public.qa_gem_set_pity('ZONE_010',99);
 a:=public.qa_regional('00000000-0000-4000-a000-000000000012');
 if coalesce(a->>'gemItemId','') !~ '^raw_gem:effect2_' or a->>'pityTriggered' is distinct from 'true' or public.qa_gem_total('^raw_gem:effect2_')<>1 then raise exception 'native_regional_grant_failed:%',a;end if;
 select revision into rev from public.online_game_states;
 b:=public.qa_regional('00000000-0000-4000-a000-000000000012');
 if b is distinct from a||'{"duplicate":true}'::jsonb or (select revision from public.online_game_states)<>rev then raise exception 'regional_replay_mutated';end if;
 begin
  perform public.qa_regional('00000000-0000-4000-a000-000000000013');
  raise exception 'failed_receipt_accepted';
 exception when others then if sqlerrm<>'native_gem_receipt_not_verified' then raise;end if;end;
 begin
  perform public.qa_regional('00000000-0000-4000-a000-000000000099');
  raise exception 'unknown_receipt_accepted';
 exception when others then if sqlerrm<>'native_gem_receipt_not_verified' then raise;end if;end;
 if (select revision from public.online_game_states)<>rev then raise exception 'rejected_receipt_mutated';end if;
end $regional$;
-- Three live clears: old V1, V2, V2. Final cache generation follows its earning run.
insert into public.coop_reward_entitlements(id,run_id,recipient_account_id,entitlement_kind,reward_stage,period_week_key)
select ('00000000-0000-4000-a000-0000000000'||e)::uuid,('00000000-0000-4000-a000-0000000000'||r)::uuid,
 '00000000-0000-4000-a000-000000000001','participant',stage,date_trunc('week',now() at time zone 'UTC')::date
from (values('31','21','clear'),('32','22','clear'),('33','23','clear'),('34','23','final')) v(e,r,stage);
do $coop$
declare rev bigint; old_count bigint; native_count bigint; cache jsonb;
begin
 old_count:=public.qa_gem_total('^raw_gem:(stat|effect)_');
 native_count:=public.qa_gem_total('^raw_gem:(stat2|effect2)_');
 perform public.qa_gem_set_pity('EXP_001',31);
 update public.coop_reward_entitlements set claimed_at=now() where id='00000000-0000-4000-a000-000000000031';
 if public.qa_gem_total('^raw_gem:(stat|effect)_')<>old_count+1 then raise exception 'old_coop_entitlement_changed';end if;
 perform public.qa_gem_set_pity('EXP_001',31);
 update public.coop_reward_entitlements set claimed_at=now() where id='00000000-0000-4000-a000-000000000032';
 perform public.qa_gem_set_pity('EXP_001',31);
 update public.coop_reward_entitlements set claimed_at=now() where id='00000000-0000-4000-a000-000000000033';
 if public.qa_gem_total('^raw_gem:(stat2|effect2)_')<>native_count+2 or public.qa_gem_total('^raw_gem:(stat|effect)_')<>old_count+1 then raise exception 'native_coop_reward_generation_failed';end if;
 select state#>'{account,resonanceCache}',revision into cache,rev from public.online_game_states;
 if jsonb_array_length(cache->'effectChoices') is distinct from 3 or (select count(distinct value) from jsonb_array_elements_text(cache->'effectChoices'))<>3 or exists(select 1 from jsonb_array_elements_text(cache->'effectChoices') v where v !~ '^effect2_') then raise exception 'native_cache_choices_failed:%',cache;end if;
 update public.coop_reward_entitlements set claimed_at=now() where id in ('00000000-0000-4000-a000-000000000033','00000000-0000-4000-a000-000000000034');
 if (select revision from public.online_game_states)<>rev or (select count(*) from public.gem_coop_run_settlements_v1)<>3 or (select count(*) from public.gem_resonance_cache_live_clears_v1)<>3 then raise exception 'coop_replay_mutated';end if;
end $coop$;
\ir ../release-candidates/native-gem-reward-pause-new-reservations-v2.sql
insert into public.regional_combat_receipts_v1(receipt_id,account_id,zone_id,encounter_kind,completed_at,result)
 values ('00000000-0000-4000-a000-000000000015','00000000-0000-4000-a000-000000000001','ZONE_010','regional_boss',now(),'{"victory":true}');
do $pause$
declare a jsonb;
begin
 perform public.qa_gem_set_pity('ZONE_010',99);
 a:=public.qa_regional('00000000-0000-4000-a000-000000000014');
 if coalesce(a->>'gemItemId','') !~ '^raw_gem:effect2_' then raise exception 'paused_native_entitlement_downgraded';end if;
 if (select gem_reward_version from public.regional_combat_receipts_v1 where receipt_id='00000000-0000-4000-a000-000000000015')<>1 then raise exception 'pause_default_wrong';end if;
end $pause$;
\ir ../release-candidates/native-gem-reward-resume-v2.sql
insert into public.regional_combat_receipts_v1(receipt_id,account_id,zone_id,encounter_kind,completed_at,result)
 values ('00000000-0000-4000-a000-000000000016','00000000-0000-4000-a000-000000000001','ZONE_010','regional_boss',now(),'{"victory":true}');
do $resume$
begin
 if (select array_agg(gem_reward_version order by receipt_id) from public.regional_combat_receipts_v1) is distinct from array[1,2,2,2,1,2]::smallint[] then raise exception 'resume_changed_frozen_versions';end if;
 if (select array_agg(gem_reward_version order by id) from public.expedition_runs) is distinct from array[1,2,2]::smallint[] then raise exception 'resume_changed_coop_versions';end if;
end $resume$;
