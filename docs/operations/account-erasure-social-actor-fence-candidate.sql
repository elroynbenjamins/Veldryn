-- REVIEW ONLY. Actor-session guard for explicitly reviewed player actions.
-- Requires gameplay fence, managed Auth bridge and direct client write helper.
-- Does not protect all counterparties or background writers; no activation.
-- Preserve original anonymous errors, owner checks, signatures and ACLs.
do $patch$
declare r record; p regprocedure; def text; anchor text; revised text;
begin
 for r in select * from (values
 ('public.apply_to_guild(uuid,uuid,text)','55dbf8b20d75a097400099071ff3647f','v_uid'),
 ('public.claim_guild_project_reward_v2(uuid)','f9f90146e00e1fdd7695d3d126d65247','v_uid'),
 ('public.claim_party_contract_reward_v16(uuid,uuid)','d2f264f8eea35ee057a3f2ee36dab95e','v_uid'),
 ('public.reward_inbox_claim_v1(uuid)','907346bbe89a90ac3e82fd85b231e75b','uid'),
 ('public.reward_inbox_claim_all_v1()','c3bec66f329319df0a83067398dfbf60','uid'),
 ('public.notification_preferences_set_v1(boolean,smallint,smallint,smallint,boolean,smallint,boolean,boolean)','33eeeacda106419252d6352bcec15192','v_account'),
 ('public.send_guild_chat_v1(text,text)','333a7b78fd537dc8a7a285803ce08666','v_uid'),
 ('public.send_persistent_party_chat_v16(uuid,text,text)','75788bd89d397b6f8d5ff551638b2fdf','v_uid'),
 ('public.send_guild_invitation_v1(uuid)','25577a9b0feddbbb11acf62fa11e0fca','v_uid'),
 ('public.send_party_invitation_v1(uuid)','09f7ad8e5f0c71718d32e2732cf58348','v_uid'),
 ('public.transfer_guild_leadership_v1(uuid)','7a5454f90d98ea91408bf5bba044f034','v_uid'),
 ('public.transfer_party_leadership_v1(uuid,uuid)','e2dc02129d0e0fce85ae681aeb58cc91','v_uid'),
 ('public.leave_guild_v1()','7af8ba1bc5fd789527f63e0fb6f6b18e','v_uid'),
 ('public.leave_persistent_party_v16(uuid,text)','238a86a05c661bb5933473d7cc24e468','v_account_id')
 ) q(signature,hash,actor)
 loop
 p:=to_regprocedure(r.signature);
 if p is null then raise exception 'ERASURE_SOCIAL_RPC_MISSING %',r.signature;end if;
 def:=pg_get_functiondef(p);
 if md5(def)<>r.hash then raise exception 'ERASURE_SOCIAL_RPC_DRIFT %',r.signature;end if;
 if not exists(select 1 from pg_proc x where x.oid=p and x.prosecdef and x.provolatile='v' and x.proowner='postgres'::regrole)
 or has_function_privilege('anon',p,'execute') or not has_function_privilege('authenticated',p,'execute')
 or not has_function_privilege('service_role',p,'execute')
 then raise exception 'ERASURE_SOCIAL_RPC_ACL_DRIFT %',r.signature;end if;
 def:=replace(def,chr(13)||chr(10),chr(10));
 -- Exact hash pins the reviewed first statement: null actor rejection.
 anchor:=(regexp_match(def,'(?i)(if '||r.actor||' is null then raise exception ''(?:AUTH_REQUIRED|authentication_required)'';[ ]*end if;)'))[1];
 if anchor is null or (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_SOCIAL_RPC_ANCHOR %',r.signature;end if;
 revised:=replace(def,anchor,anchor||chr(10)||' if not private.erasure_client_write_allowed_candidate('||r.actor||') then raise exception ''ERASURE_ACTOR_SESSION_DENIED'';end if;');
 execute revised;
 end loop;
end $patch$;
