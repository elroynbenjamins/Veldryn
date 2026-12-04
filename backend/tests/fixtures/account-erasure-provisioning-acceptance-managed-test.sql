-- Outer rollback transaction; dependencies in order:
-- docs/operations/account-erasure-gameplay-fence-candidate.sql
-- docs/operations/apple-erasure-serialization-gate-candidate.sql
-- docs/operations/account-erasure-begin-candidate.sql
-- docs/operations/account-erasure-worker-candidate.sql
-- docs/operations/account-erasure-residual-verification-candidate.sql
-- docs/operations/account-erasure-market-settlement-candidate.sql
-- docs/operations/account-erasure-market-worker-gate-candidate.sql
-- docs/operations/account-erasure-squad-storage-candidate.sql
-- docs/operations/account-erasure-squad-storage-worker-gate-candidate.sql
-- docs/operations/account-erasure-auth-handoff-candidate.sql
-- docs/operations/apple-managed-auth-bridge-candidate.sql
-- docs/operations/account-erasure-client-write-policies-candidate.sql
-- docs/operations/account-erasure-social-actor-fence-candidate.sql
-- docs/operations/account-erasure-recipient-reminder-fence-candidate.sql
-- docs/operations/account-erasure-provisioning-acceptance-candidate.sql
-- Managed rollback-only. No real account provisioning or membership mutation.
insert into auth.users(id,is_anonymous) values('d38e0000-1212-4c33-9abc-000000000241',false),('d38e0000-1212-4c33-9abc-000000000242',true),('d38e0000-1212-4c33-9abc-000000000243',false),('d38e0000-1212-4c33-9abc-000000000244',false);
insert into auth.sessions(id,user_id,not_after) values('d38e0000-1212-4c33-9abc-000000000245','d38e0000-1212-4c33-9abc-000000000241',null),('d38e0000-1212-4c33-9abc-000000000246','d38e0000-1212-4c33-9abc-000000000243',null);
insert into private.account_erasure_write_fence_candidate(account_id,fenced) values('d38e0000-1212-4c33-9abc-000000000243',true);
insert into private.online_account_deletion_requests_v1(account_id,request_id,status) values('d38e0000-1212-4c33-9abc-000000000244',gen_random_uuid(),'reviewing');
do $test$
declare baseline jsonb; after_state jsonb; denied boolean:=false; x uuid;
begin
 baseline:=private.erasure_provisioning_coverage_candidate();
 perform private.erasure_provision_account_candidate('d38e0000-1212-4c33-9abc-000000000241');
 perform private.erasure_provision_account_candidate('d38e0000-1212-4c33-9abc-000000000242');
 perform private.erasure_provision_account_candidate('d38e0000-1212-4c33-9abc-000000000241');
 after_state:=private.erasure_provisioning_coverage_candidate();
 if (baseline->>'eligibleMissingGate')::int-(after_state->>'eligibleMissingGate')::int<>2 or (baseline->>'eligibleMissingFence')::int-(after_state->>'eligibleMissingFence')::int<>2 then raise exception 'COVERAGE_COUNT';end if;
 if (select count(*) from private.account_erasure_serial_gate_candidate where account_id in ('d38e0000-1212-4c33-9abc-000000000241','d38e0000-1212-4c33-9abc-000000000242'))<>2 or (select count(*) from private.account_erasure_write_fence_candidate where account_id in ('d38e0000-1212-4c33-9abc-000000000241','d38e0000-1212-4c33-9abc-000000000242') and not fenced)<>2 then raise exception 'PROVISIONING';end if;
 foreach x in array array['d38e0000-1212-4c33-9abc-000000000243'::uuid,'d38e0000-1212-4c33-9abc-000000000244'::uuid] loop
 denied:=false;begin perform private.erasure_provision_account_candidate(x);exception when raise_exception then denied:=sqlerrm='ACCOUNT_WRITE_FENCED';end;
 if not denied or exists(select 1 from private.account_erasure_serial_gate_candidate where account_id=x) then raise exception 'PROVISION_FENCED_BYPASS';end if;
 end loop;
 if not exists(select 1 from private.account_erasure_write_fence_candidate where account_id='d38e0000-1212-4c33-9abc-000000000243' and fenced) or exists(select 1 from private.account_erasure_write_fence_candidate where account_id='d38e0000-1212-4c33-9abc-000000000244') then raise exception 'FENCE_CHANGED';end if;
 perform private.erasure_require_social_recipient_open_candidate('d38e0000-1212-4c33-9abc-000000000242');
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) role_name where has_function_privilege(role_name,'private.erasure_provision_account_candidate(uuid)','EXECUTE') or has_function_privilege(role_name,'private.erasure_provisioning_coverage_candidate()','EXECUTE')) then raise exception 'PROVISION_ACL';end if;
end $test$;
set local role authenticated;
do $test$
declare denied boolean;
begin
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000243',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000243','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000246')::text,true);
 denied:=false;begin perform public.respond_guild_invitation_v1(null::uuid,null::boolean);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'ACCEPT_BYPASS_respond_guild_invitation_v1';end if;
denied:=false;begin perform public.respond_party_invitation_v1(null::uuid,null::boolean,null::uuid);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'ACCEPT_BYPASS_respond_party_invitation_v1';end if;
denied:=false;begin perform public.respond_guild_invite(null::uuid,null::uuid,null::boolean);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'ACCEPT_BYPASS_respond_guild_invite';end if;
denied:=false;begin perform public.respond_guild_application(null::uuid,null::boolean);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'ACCEPT_BYPASS_respond_guild_application';end if;
denied:=false;begin perform public.review_guild_application(null::uuid,null::boolean);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'ACCEPT_BYPASS_review_guild_application';end if;
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000241',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000241','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000246')::text,true);
 denied:=false;begin perform public.respond_guild_invitation_v1(null::uuid,null::boolean);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'ACCEPT_BYPASS_respond_guild_invitation_v1';end if;
denied:=false;begin perform public.respond_party_invitation_v1(null::uuid,null::boolean,null::uuid);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'ACCEPT_BYPASS_respond_party_invitation_v1';end if;
denied:=false;begin perform public.respond_guild_invite(null::uuid,null::uuid,null::boolean);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'ACCEPT_BYPASS_respond_guild_invite';end if;
denied:=false;begin perform public.respond_guild_application(null::uuid,null::boolean);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'ACCEPT_BYPASS_respond_guild_application';end if;
denied:=false;begin perform public.review_guild_application(null::uuid,null::boolean);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'ACCEPT_BYPASS_review_guild_application';end if;
end $test$;
reset role;
delete from auth.sessions where id='d38e0000-1212-4c33-9abc-000000000245';
set local role authenticated;
do $test$
declare denied boolean;
begin
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000241',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000241','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000245')::text,true);
 denied:=false;begin perform public.respond_guild_invitation_v1(null::uuid,null::boolean);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'ACCEPT_BYPASS_respond_guild_invitation_v1';end if;
denied:=false;begin perform public.respond_party_invitation_v1(null::uuid,null::boolean,null::uuid);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'ACCEPT_BYPASS_respond_party_invitation_v1';end if;
denied:=false;begin perform public.respond_guild_invite(null::uuid,null::uuid,null::boolean);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'ACCEPT_BYPASS_respond_guild_invite';end if;
denied:=false;begin perform public.respond_guild_application(null::uuid,null::boolean);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'ACCEPT_BYPASS_respond_guild_application';end if;
denied:=false;begin perform public.review_guild_application(null::uuid,null::boolean);exception when raise_exception then denied:=sqlerrm='ERASURE_ACTOR_SESSION_DENIED';end;if not denied then raise exception 'ACCEPT_BYPASS_review_guild_application';end if;
end $test$;
reset role;
select true as assertions_passed,2 as provisioned_accounts,15 as rejected_calls;
