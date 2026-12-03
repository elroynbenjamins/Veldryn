-- REVIEW ONLY. Guard player claims, materializing inbox reads and two
-- explicitly scoped service reward writers. No automatic reward forfeiture.
-- Party completion fans out to multiple players: intentionally NOT patched
-- until a durable deferred allocation/reconciliation contract exists.
do $patch$
declare r record; p regprocedure; def text; anchor text;
begin
 for r in select * from (values
 ('public.claim_coop_reward(uuid,text)','e48c5046d9d4010f67f01786204e9d1d','v_uid'),
 ('public.claim_event_community_reward(text,integer)','30e28235419168f687b5981f6c08608c','v_uid'),
 ('public.claim_event_daily_gift(text)','1f4170c8ca792f60490128bd9983d18e','v_uid'),
 ('public.reward_inbox_state_v1(boolean,integer)','33c7ec0a97779b09ea402d458e70ae65','uid')
 ) q(signature,hash,actor)
 loop
 p:=to_regprocedure(r.signature);
 def:=pg_get_functiondef(p);
 if md5(def) is distinct from r.hash or not exists(select 1 from pg_proc x where x.oid=p and x.prosecdef and x.proowner='postgres'::regrole)
 or has_function_privilege('anon',p,'execute') or not has_function_privilege('authenticated',p,'execute') or not has_function_privilege('service_role',p,'execute') then raise exception 'ERASURE_REWARD_RPC_DRIFT %',r.signature;end if;
 anchor:=(regexp_match(def,'(?i)(if '||r.actor||' is null then raise exception ''AUTH_REQUIRED'';[ ]*end if;)'))[1];
 if anchor is null or (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_REWARD_ANCHOR %',r.signature;end if;
 execute replace(def,anchor,anchor||chr(10)||' if not private.erasure_client_write_allowed_candidate('||r.actor||') then raise exception ''ERASURE_ACTOR_SESSION_DENIED'';end if;');
 end loop;
 for r in select * from (values
 ('private.reward_inbox_sync_v1(uuid)','4d04f77bce4f62091a4706b1c1f63ed1','uid'),
 ('public.upsert_live_dungeon_reward_eligibility_v20_server(uuid,uuid,uuid,boolean,numeric,text,jsonb)','faff477844ec581eb6776b5fa6caa4e2','p_account_id')
 ) q(signature,hash,actor)
 loop
 p:=to_regprocedure(r.signature);
 def:=pg_get_functiondef(p);
 if md5(def) is distinct from r.hash or not exists(select 1 from pg_proc x where x.oid=p and x.prosecdef and x.proowner='postgres'::regrole)
 or has_function_privilege('anon',p,'execute') or has_function_privilege('authenticated',p,'execute') or not has_function_privilege('service_role',p,'execute') then raise exception 'ERASURE_REWARD_WRITER_DRIFT %',r.signature;end if;
 anchor:=chr(10)||'begin'||chr(10);
 if (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_REWARD_WRITER_ANCHOR';end if;
 -- Fail rather than report success for a dropped reward or eligibility write.
 execute replace(def,anchor,anchor||' if not private.erasure_background_account_open_candidate('||r.actor||') then raise exception ''ERASURE_REWARD_ACCOUNT_UNAVAILABLE'';end if;'||chr(10));
 end loop;
end $patch$;
