-- REVIEW CANDIDATE ONLY. No activation API. Do not deploy.
-- Complete caller/lock graph and trusted session propagation are required.
-- Loader re-reviewed: scoped read-only Frostfall redemption window is returned;
-- existing state initialization remains a write. Guard precedes all body work.
create table private.account_erasure_write_fence_candidate(
 account_id uuid primary key references auth.users(id) on delete cascade,
 fenced boolean not null default false
);
alter table private.account_erasure_write_fence_candidate enable row level security;
revoke all on table private.account_erasure_write_fence_candidate from public,anon,authenticated,service_role;
create function private.assert_account_write_open_candidate(p_account_id uuid)
returns void language plpgsql volatile security definer set search_path='' as $$
declare v_fenced boolean;
begin
 if p_account_id is null or not exists(select 1 from auth.users where id=p_account_id) then raise exception 'ACCOUNT_REQUIRED';end if;
 insert into private.account_erasure_write_fence_candidate(account_id) values(p_account_id) on conflict(account_id) do nothing;
 select fenced into v_fenced from private.account_erasure_write_fence_candidate where account_id=p_account_id for update;
 if not found then raise exception 'ACCOUNT_REQUIRED';end if;
 if v_fenced then raise exception 'ACCOUNT_WRITE_FENCED';end if;
end $$;
revoke all on function private.assert_account_write_open_candidate(uuid) from public,anon,authenticated,service_role;
grant execute on function private.assert_account_write_open_candidate(uuid) to service_role;
do $patch$
declare r record; target regprocedure; original text; revised text; pos integer;
begin
 for r in select * from (values ('public.load_online_game_server_v1(uuid)','ca96df689ea3841a832ad79b7e0f9abb'),
('public.commit_online_game_server_v1(uuid,bigint,bigint,text,text,jsonb,jsonb)','4929398c1139e391d0b0005fb7208e74'),
('public.commit_online_game_server_v2(uuid,bigint,bigint,text,text,jsonb,jsonb,uuid)','bfb68e243e6bee231f9e56e5b1878c7f'),
('public.commit_online_game_guild_pve_v1(uuid,bigint,bigint,text,text,jsonb,jsonb,uuid)','d477b90e0d033079e126a16e651ef8a6'),
('public.commit_online_game_ultra_luxe_v1(uuid,bigint,bigint,text,text,jsonb,jsonb,jsonb,uuid)','adfedc4fcb5b2595720f559d23c24783'),
('public.commit_ultra_luxe_full_set_base_v1(uuid,uuid,text,bigint,bigint,jsonb,text,text,text,jsonb)','879c30050f367deec17955fdfdbc93bf'),
('public.commit_ultra_luxe_full_set_server_v1(uuid,uuid,text,bigint,bigint,jsonb,text,text,text,jsonb)','02e822ce53a27feb31ecbcfb92798df9'),
('public.reserve_regional_combat_server_v1(uuid,uuid,text,text,uuid,text,text,text,text,text,jsonb)','b564d8bcd1c0f8f320069a2c6aee1ab8'),
('public.commit_regional_combat_result_server_v1(uuid,uuid,jsonb)','63b9dca961653207f6d27b8c568428f6'),
('public.record_player_activity_server_v1(uuid,text)','2633e73affbf97d0186be10d01bef1da')) as reviewed(signature,definition_md5) loop
  target:=to_regprocedure(r.signature);
  if target is null then raise exception 'MISSING_ROUTINE %',r.signature;end if;
  original:=pg_get_functiondef(target);
  if md5(original)<>r.definition_md5 then raise exception 'DEFINITION_DRIFT %',r.signature;end if;
  if has_function_privilege('authenticated',target,'execute') or has_function_privilege('anon',target,'execute') or not has_function_privilege('service_role',target,'execute') then raise exception 'GRANT_DRIFT %',r.signature;end if;
  revised:=replace(original,chr(13)||chr(10),chr(10));
  pos:=strpos(revised,chr(10)||'begin'||chr(10));
  if pos=0 then raise exception 'BODY_ANCHOR_MISSING %',r.signature;end if;
  revised:=substr(revised,1,pos+6)||' perform private.assert_account_write_open_candidate(p_account_id);'||chr(10)||substr(revised,pos+7);
  execute revised;
 end loop;
end $patch$;
