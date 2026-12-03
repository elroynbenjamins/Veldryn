-- Outer rollback transaction; compose gameplay fence, Auth bridge, client policies, social actor, recipient/reminder candidate.
-- Managed rollback-only. Actual private recipient helper; no live guild
-- membership/party mutations or push dispatch. Verify placement in RPCs.
insert into auth.users(id,is_anonymous) values('d38e0000-1212-4c33-9abc-000000000221',false),('d38e0000-1212-4c33-9abc-000000000222',false),('d38e0000-1212-4c33-9abc-000000000223',false);
insert into auth.sessions(id,user_id,not_after) values('d38e0000-1212-4c33-9abc-000000000224','d38e0000-1212-4c33-9abc-000000000221',null),('d38e0000-1212-4c33-9abc-000000000225','d38e0000-1212-4c33-9abc-000000000222',null);
insert into private.account_erasure_write_fence_candidate(account_id,fenced) values('d38e0000-1212-4c33-9abc-000000000221',true),('d38e0000-1212-4c33-9abc-000000000222',false);
do $test$
declare target_id uuid; denied boolean;
begin
 perform private.erasure_require_social_recipient_open_candidate('d38e0000-1212-4c33-9abc-000000000222');
 foreach target_id in array array['d38e0000-1212-4c33-9abc-000000000221'::uuid,'d38e0000-1212-4c33-9abc-000000000223'::uuid,'d38e0000-1212-4c33-9abc-000000000226'::uuid] loop
 denied:=false;begin perform private.erasure_require_social_recipient_open_candidate(target_id);exception when raise_exception then denied:=sqlerrm='player_unavailable';end;
 if not denied then raise exception 'RECIPIENT_BYPASS';end if;
 end loop;
 if exists(select 1 from private.account_erasure_write_fence_candidate where account_id='d38e0000-1212-4c33-9abc-000000000223') then raise exception 'FOREIGN_GATE_PROVISIONED';end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) role_name where has_function_privilege(role_name,'private.erasure_require_social_recipient_open_candidate(uuid)','EXECUTE')) then raise exception 'RECIPIENT_ACL';end if;
 if position('private.erasure_require_social_recipient_open_candidate' in pg_get_functiondef('public.send_guild_invitation_v1(uuid)'::regprocedure))=0 then raise exception 'RECIPIENT_PATCH_MISSING';end if;
if position('private.erasure_require_social_recipient_open_candidate' in pg_get_functiondef('public.send_party_invitation_v1(uuid)'::regprocedure))=0 then raise exception 'RECIPIENT_PATCH_MISSING';end if;
if position('private.erasure_require_social_recipient_open_candidate' in pg_get_functiondef('public.transfer_guild_leadership_v1(uuid)'::regprocedure))=0 then raise exception 'RECIPIENT_PATCH_MISSING';end if;
if position('private.erasure_require_social_recipient_open_candidate' in pg_get_functiondef('public.transfer_party_leadership_v1(uuid,uuid)'::regprocedure))=0 then raise exception 'RECIPIENT_PATCH_MISSING';end if;
if position('private.erasure_require_social_recipient_open_candidate' in pg_get_functiondef('public.invite_to_guild(uuid,uuid)'::regprocedure))=0 then raise exception 'RECIPIENT_PATCH_MISSING';end if;
end $test$;
set local role authenticated;
do $test$
declare denied boolean;
begin
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000221',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000221','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000224')::text,true);
 denied:=false;begin perform public.afk_reminder_ack_v1(null::uuid,null::bigint);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REMINDER_BYPASS_afk_reminder_ack_v1';end if;
denied:=false;begin perform public.afk_reminder_register_cap_v1(null::uuid,null::smallint);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REMINDER_BYPASS_afk_reminder_register_cap_v1';end if;
denied:=false;begin perform public.dungeon_reminder_ack_v1(null::date);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REMINDER_BYPASS_dungeon_reminder_ack_v1';end if;
denied:=false;begin perform public.dungeon_reminder_register_v1(null::text);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REMINDER_BYPASS_dungeon_reminder_register_v1';end if;
denied:=false;begin perform public.dungeon_reminder_set_enabled_v1(null::boolean);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REMINDER_BYPASS_dungeon_reminder_set_enabled_v1';end if;
 denied:=false;begin perform public.invite_to_guild(null,null);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;
 if not denied then raise exception 'LEGACY_INVITE_BYPASS';end if;
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000222',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000222','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000224')::text,true);
 denied:=false;begin perform public.afk_reminder_ack_v1(null::uuid,null::bigint);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REMINDER_BYPASS_afk_reminder_ack_v1';end if;
denied:=false;begin perform public.afk_reminder_register_cap_v1(null::uuid,null::smallint);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REMINDER_BYPASS_afk_reminder_register_cap_v1';end if;
denied:=false;begin perform public.dungeon_reminder_ack_v1(null::date);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REMINDER_BYPASS_dungeon_reminder_ack_v1';end if;
denied:=false;begin perform public.dungeon_reminder_register_v1(null::text);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REMINDER_BYPASS_dungeon_reminder_register_v1';end if;
denied:=false;begin perform public.dungeon_reminder_set_enabled_v1(null::boolean);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REMINDER_BYPASS_dungeon_reminder_set_enabled_v1';end if;
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000222',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000222','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000225')::text,true);
 perform public.dungeon_reminder_register_v1('UTC');
 perform public.dungeon_reminder_set_enabled_v1(true);
end $test$;
reset role;
delete from auth.sessions where id='d38e0000-1212-4c33-9abc-000000000225' and user_id='d38e0000-1212-4c33-9abc-000000000222';
set local role authenticated;
do $test$
declare denied boolean;
begin
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000222',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000222','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000225')::text,true);
 denied:=false;begin perform public.afk_reminder_ack_v1(null::uuid,null::bigint);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REMINDER_BYPASS_afk_reminder_ack_v1';end if;
denied:=false;begin perform public.afk_reminder_register_cap_v1(null::uuid,null::smallint);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REMINDER_BYPASS_afk_reminder_register_cap_v1';end if;
denied:=false;begin perform public.dungeon_reminder_ack_v1(null::date);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REMINDER_BYPASS_dungeon_reminder_ack_v1';end if;
denied:=false;begin perform public.dungeon_reminder_register_v1(null::text);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REMINDER_BYPASS_dungeon_reminder_register_v1';end if;
denied:=false;begin perform public.dungeon_reminder_set_enabled_v1(null::boolean);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REMINDER_BYPASS_dungeon_reminder_set_enabled_v1';end if;
end $test$;
reset role;
do $test$ begin
 if exists(select 1 from public.dungeon_reminder_preferences_v1 where account_id='d38e0000-1212-4c33-9abc-000000000221') or not exists(select 1 from public.dungeon_reminder_preferences_v1 where account_id='d38e0000-1212-4c33-9abc-000000000222' and enabled and time_zone='UTC') then raise exception 'REMINDER_STATE';end if;
end $test$;
select true as assertions_passed,5 as recipient_rpc_definitions,15 as reminder_denials;
