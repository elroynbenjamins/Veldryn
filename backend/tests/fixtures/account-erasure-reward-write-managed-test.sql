-- Outer rollback transaction; dependencies:
-- docs/operations/account-erasure-gameplay-fence-candidate.sql
-- docs/operations/apple-managed-auth-bridge-candidate.sql
-- docs/operations/account-erasure-client-write-policies-candidate.sql
-- docs/operations/account-erasure-social-actor-fence-candidate.sql
-- docs/operations/account-erasure-recipient-reminder-fence-candidate.sql
-- docs/operations/account-erasure-background-notification-fence-candidate.sql
-- Managed rollback-only. No event claim or live shared reward settlement.
insert into auth.users(id,is_anonymous) values('d38e0000-1212-4c33-9abc-000000000251',false),('d38e0000-1212-4c33-9abc-000000000252',false);
insert into auth.sessions(id,user_id,not_after) values('d38e0000-1212-4c33-9abc-000000000253','d38e0000-1212-4c33-9abc-000000000251',null),('d38e0000-1212-4c33-9abc-000000000254','d38e0000-1212-4c33-9abc-000000000252',null);
insert into private.account_erasure_write_fence_candidate(account_id,fenced) values('d38e0000-1212-4c33-9abc-000000000251',true),('d38e0000-1212-4c33-9abc-000000000252',false);
set local role authenticated;
do $test$
declare denied boolean; j jsonb;
begin
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000251',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000251','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000253')::text,true);
 denied:=false;begin perform public.claim_coop_reward(null::uuid,null::text);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REWARD_BYPASS_claim_coop_reward';end if;
denied:=false;begin perform public.claim_event_community_reward(null::text,null::integer);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REWARD_BYPASS_claim_event_community_reward';end if;
denied:=false;begin perform public.claim_event_daily_gift(null::text);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REWARD_BYPASS_claim_event_daily_gift';end if;
denied:=false;begin perform public.reward_inbox_state_v1(null::boolean,null::integer);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REWARD_BYPASS_reward_inbox_state_v1';end if;
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000252',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000252','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000253')::text,true);
 denied:=false;begin perform public.claim_coop_reward(null::uuid,null::text);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REWARD_BYPASS_claim_coop_reward';end if;
denied:=false;begin perform public.claim_event_community_reward(null::text,null::integer);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REWARD_BYPASS_claim_event_community_reward';end if;
denied:=false;begin perform public.claim_event_daily_gift(null::text);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REWARD_BYPASS_claim_event_daily_gift';end if;
denied:=false;begin perform public.reward_inbox_state_v1(null::boolean,null::integer);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REWARD_BYPASS_reward_inbox_state_v1';end if;
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000252',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000252','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000254')::text,true);
 j:=public.reward_inbox_state_v1(false,0);
 if j->>'pendingCount'<>'0' or j->>'total'<>'0' then raise exception 'VALID_INBOX_CONTRACT';end if;
end $test$;
reset role;
delete from auth.sessions where id='d38e0000-1212-4c33-9abc-000000000254';
set local role authenticated;
do $test$
declare denied boolean;
begin
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000252',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000252','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000254')::text,true);
 denied:=false;begin perform public.claim_coop_reward(null::uuid,null::text);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REWARD_BYPASS_claim_coop_reward';end if;
denied:=false;begin perform public.claim_event_community_reward(null::text,null::integer);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REWARD_BYPASS_claim_event_community_reward';end if;
denied:=false;begin perform public.claim_event_daily_gift(null::text);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REWARD_BYPASS_claim_event_daily_gift';end if;
denied:=false;begin perform public.reward_inbox_state_v1(null::boolean,null::integer);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'REWARD_BYPASS_reward_inbox_state_v1';end if;
end $test$;
reset role;
set local role service_role;
do $test$
declare denied boolean:=false;
begin
 begin perform private.reward_inbox_sync_v1('d38e0000-1212-4c33-9abc-000000000251');exception when raise_exception then denied:=sqlerrm='ERASURE_REWARD_ACCOUNT_UNAVAILABLE';end;
 if not denied then raise exception 'SYNC_BYPASS';end if;
 denied:=false;
 begin perform public.upsert_live_dungeon_reward_eligibility_v20_server(null,'d38e0000-1212-4c33-9abc-000000000251',null,true,1,'synthetic','{}');exception when raise_exception then denied:=sqlerrm='ERASURE_REWARD_ACCOUNT_UNAVAILABLE';end;
 if not denied then raise exception 'ELIGIBILITY_BYPASS';end if;
end $test$;
reset role;
do $test$ begin
 if exists(select 1 from private.reward_inbox_v1 where account_id in ('d38e0000-1212-4c33-9abc-000000000251','d38e0000-1212-4c33-9abc-000000000252')) or exists(select 1 from public.live_dungeon_reward_eligibility_v20 where account_id in ('d38e0000-1212-4c33-9abc-000000000251','d38e0000-1212-4c33-9abc-000000000252')) then raise exception 'REWARD_SIDE_EFFECT';end if;
end $test$;
select true as assertions_passed,4 as actor_routines,2 as service_routines,14 as rejected_calls;
