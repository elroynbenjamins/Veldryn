-- REVIEW ONLY. Compose after the exact social actor-fence patch.
-- Recipient rows MUST be provisioned during an approved cutover, before
-- enabling these routines; no opportunistic provisioning of foreign accounts.
-- Missing row, absent account, fenced row or lock contention all deny.
-- NOWAIT avoids waiting on reciprocal account locks; wider lock graph required.
create function private.erasure_require_social_recipient_open_candidate(a uuid)
returns void language plpgsql volatile security invoker set search_path='' as $$
declare closed boolean;
begin
 if a is null then raise exception 'player_unavailable';end if;
 begin
  select f.fenced into closed from private.account_erasure_write_fence_candidate f where f.account_id=a for update nowait;
  if not found or closed is distinct from false or not exists(select 1 from auth.users where id=a)
  then raise exception 'player_unavailable';end if;
 exception when lock_not_available then raise exception 'player_unavailable';end;
end $$;
revoke all on function private.erasure_require_social_recipient_open_candidate(uuid) from public,anon,authenticated,service_role;

do $patch$
declare r record; p regprocedure; def text; anchor text;
begin
 -- Exact prerequisite patch pins original definitions. Check actor guard and recipient anchor.
 for r in select * from (values
 ('public.send_guild_invitation_v1(uuid)','if v_role not in(''leader'',''officer'') then raise exception ''guild_officer_required'';end if;','p_target_account_id'),
 ('public.send_party_invitation_v1(uuid)','if v_leader<>v_uid then raise exception ''party_leader_required'';end if;','p_target_account_id'),
 ('public.transfer_guild_leadership_v1(uuid)','if v_target_role=''leader'' then raise exception ''target_already_leader'';end if;','p_target_account_id'),
 ('public.transfer_party_leadership_v1(uuid,uuid)','if v_character is null then raise exception ''target_not_party_member'';end if;','p_target_account_id')
 ) q(signature,anchor,recipient)
 loop
 p:=to_regprocedure(r.signature);
 def:=pg_get_functiondef(p);
 if def is null or position('private.erasure_client_write_allowed_candidate(v_uid)' in def)=0
 or (length(def)-length(replace(def,r.anchor,'')))/length(r.anchor)<>1 then raise exception 'ERASURE_RECIPIENT_RPC_DRIFT %',r.signature;end if;
 execute replace(def,r.anchor,r.anchor||chr(10)||' perform private.erasure_require_social_recipient_open_candidate('||r.recipient||');');
 end loop;
 p:=to_regprocedure('public.invite_to_guild(uuid,uuid)');
 def:=pg_get_functiondef(p);
 if md5(def) is distinct from '26a6d400e0e9453264ef044ad65fc45c' or has_function_privilege('anon',p,'execute') or not has_function_privilege('authenticated',p,'execute') or not has_function_privilege('service_role',p,'execute') then raise exception 'ERASURE_LEGACY_INVITE_DRIFT';end if;
 anchor:='if not exists(select 1 from public.guild_members where guild_id=p_guild_id and account_id=v_uid and role in (''leader'',''officer'')) then raise exception ''recruitment_permission_required''; end if;';
 if (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_LEGACY_INVITE_ANCHOR';end if;
 execute replace(def,anchor,'if not private.erasure_client_write_allowed_candidate(v_uid) then raise exception ''ERASURE_ACTOR_SESSION_DENIED'';end if;'||chr(10)||anchor||chr(10)||' perform private.erasure_require_social_recipient_open_candidate(p_account_id);');
 for r in select * from (values
 ('public.afk_reminder_ack_v1(uuid,bigint)','283a55291f519a9f91169a7a91121075',true),
 ('public.afk_reminder_register_cap_v1(uuid,smallint)','db651b6df9651ec538d4e963651765e6',true),
 ('public.dungeon_reminder_ack_v1(date)','7ac4e13d58950576503db3b2430904b2',true),
 ('public.dungeon_reminder_register_v1(text)','c3cf6d0982068469838378702883df5d',false),
 ('public.dungeon_reminder_set_enabled_v1(boolean)','d997462479a5374aec0f9a7e52f3d358',true)
 ) q(signature,hash,service_allowed)
 loop
 p:=to_regprocedure(r.signature);
 def:=pg_get_functiondef(p);
 if md5(def) is distinct from r.hash or not exists(select 1 from pg_proc x where x.oid=p and x.prosecdef and x.proowner='postgres'::regrole)
 or has_function_privilege('anon',p,'execute') or not has_function_privilege('authenticated',p,'execute') or has_function_privilege('service_role',p,'execute') is distinct from r.service_allowed then raise exception 'ERASURE_REMINDER_RPC_DRIFT %',r.signature;end if;
 anchor:=(regexp_match(def,'(?i)(if v_account is null then raise exception ''authentication_required'';[ ]*end if;)'))[1];
 if anchor is null or (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_REMINDER_RPC_ANCHOR %',r.signature;end if;
 execute replace(def,anchor,anchor||chr(10)||' if not private.erasure_client_write_allowed_candidate(v_account) then raise exception ''ERASURE_ACTOR_SESSION_DENIED'';end if;');
 end loop;
end $patch$;
