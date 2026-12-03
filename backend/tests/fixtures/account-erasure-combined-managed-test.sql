-- Review-only rollback composition; synthetic prior-stage and provider proofs.
-- Ordered SQL dependencies:
-- docs/operations/apple-erasure-serialization-gate-candidate.sql
-- docs/operations/apple-managed-auth-bridge-candidate.sql
-- docs/operations/account-erasure-begin-candidate.sql
-- docs/operations/apple-commerce-reader-candidate.sql
-- docs/operations/apple-permanent-settlement-candidate.sql
-- docs/operations/apple-subscription-settlement-candidate.sql
-- docs/operations/apple-supporter-badge-candidate.sql
-- docs/operations/apple-notification-inbox-candidate.sql
-- docs/operations/apple-notification-worker-candidate.sql
-- docs/operations/apple-notification-supporter-atomic-candidate.sql
-- docs/operations/apple-notification-permanent-atomic-candidate.sql
-- docs/operations/apple-notification-permanent-writer-grants-candidate.sql
-- docs/operations/apple-notification-supporter-writer-grants-candidate.sql
-- docs/operations/apple-notification-queue-grants-candidate.sql
-- docs/operations/apple-notification-receipt-recovery-candidate.sql
-- docs/operations/apple-notification-recovery-grants-candidate.sql
-- docs/operations/apple-notification-ingress-reader-grants-candidate.sql
-- docs/operations/apple-notification-executor-preflight-candidate.sql
-- docs/operations/apple-interactive-writer-grants-candidate.sql
-- docs/operations/apple-server-context-candidate.sql
-- docs/operations/apple-server-context-grants-candidate.sql
-- docs/operations/apple-notification-observer-role-candidate.sql
-- docs/operations/commerce-replay-retention-candidate.sql
-- docs/operations/commerce-replay-writer-integration-candidate.sql
-- docs/operations/commerce-replay-backfill-candidate.sql
-- docs/operations/account-erasure-worker-candidate.sql
-- docs/operations/account-erasure-apple-grant-vault-candidate.sql
-- docs/operations/account-erasure-apple-proof-candidate.sql
-- docs/operations/account-erasure-settings-settlement-candidate.sql
-- docs/operations/account-erasure-guild-departure-candidate.sql
-- docs/operations/account-erasure-residual-verification-candidate.sql
-- docs/operations/account-erasure-market-settlement-candidate.sql
-- docs/operations/account-erasure-market-worker-gate-candidate.sql
-- docs/operations/account-erasure-squad-storage-candidate.sql
-- docs/operations/account-erasure-squad-storage-worker-gate-candidate.sql
-- docs/operations/account-erasure-receipt-minimization-candidate.sql
-- Managed rollback-only. Actual begin/worker/grant proof and settings adapter;
-- provider response, writer coverage and shared settlement proof simulated.
do $test$
declare a uuid:='d38e0000-1212-4c33-9abc-000000000171'; b uuid:='d38e0000-1212-4c33-9abc-000000000172'; s uuid:='d38e0000-1212-4c33-9abc-000000000173'; r uuid:=gen_random_uuid(); rb uuid:=gen_random_uuid(); approval uuid:=gen_random_uuid(); j jsonb; e jsonb; v bigint; t uuid; receipt uuid:=gen_random_uuid(); denied boolean:=false; i integer;
begin
 if exists(select 1 from auth.users where id in(a,b)) then raise exception 'TEST_COLLISION';end if;
 insert into auth.users(id,is_anonymous) values(a,false),(b,false);
 insert into auth.sessions(id,user_id,not_after) values(s,a,null);
 insert into private.online_account_deletion_requests_v1(account_id,request_id) values(a,r);
 insert into private.account_erasure_approval_candidate(approval_id,account_id,request_id,session_id,verified_at,expires_at) values(approval,a,r,s,clock_timestamp()-interval '1 second',clock_timestamp()+interval '2 minutes');
 j:=private.begin_account_erasure_candidate(a,r,approval);
 if j->>'state'<>'blocked' then raise exception 'BEGIN';end if;
 perform private.apple_erasure_capture_grant_candidate(a,r,'synthetic-subject',jsonb_build_object('version',1,'keyId','synthetic-only','nonce',repeat('A',16),'ciphertext',repeat('B',32)));
 insert into public.account_settings(account_id,settings) values(a,'{}'),(b,'{}');
 insert into public.device_settings(account_id,device_install_id) values(a,'synthetic-171'),(b,'synthetic-172');
 perform private.erasure_resume_candidate(a,r,0,gen_random_uuid(),'{"serverVerified":true,"trustedApproval":true,"reviewResolved":true,"allWriterPathsFenced":true}'::jsonb);
 for i in 0..2 loop
  j:=private.erasure_claim_candidate();v:=(j->>'revision')::bigint;t:=(j->>'token')::uuid;
  e:=jsonb_build_object('serverVerified',true,'operationKey',j->>'operationKey','revision',v);
  if i=0 then e:=e||'{"allWriterPathsFenced":true}'::jsonb;
  elsif i=1 then
   delete from auth.sessions where id=s and user_id=a;
   e:=e||'{"sessionsRevoked":true,"staleJwtWritesDenied":true}'::jsonb;
  else
   j:=private.erasure_depart_guild_candidate(a,r,v,t);
   if j->>'action'<>'no_membership' then raise exception 'GUILD_NOT_EMPTY';end if;
   e:=e||'{"sharedRecordsPreserved":true,"otherPlayerRewardsPreserved":true,"noActiveSharedDependencies":true}'::jsonb;
  end if;
  perform private.erasure_record_candidate(a,r,v,t,'verified',gen_random_uuid(),e);
 end loop;
 j:=private.erasure_claim_candidate();v:=(j->>'revision')::bigint;t:=(j->>'token')::uuid;
 if private.apple_erasure_reserve_candidate(a,r,v,t,'synthetic-subject')->>'reserved'<>'true' then raise exception 'RESERVE';end if;
 perform private.apple_erasure_record_ack_candidate(a,r,v,t,receipt);
 perform private.apple_erasure_purge_candidate(a,r,v,t,receipt);
 perform private.apple_erasure_commit_proof_candidate(a,r,v,t,receipt);
 j:=private.erasure_claim_candidate();v:=(j->>'revision')::bigint;t:=(j->>'token')::uuid;
 if j->>'step'<>'resolve_private_dependencies' then raise exception 'STEP_FOUR';end if;
 -- A second job's receipt must not be removed just because a is its successor.
 insert into private.account_erasure_jobs_candidate(account_id,request_id,approval_id,state,step_index) values(b,rb,gen_random_uuid(),'blocked',2);
 insert into private.erasure_guild_departure_receipts_candidate(account_id,request_id,guild_id,successor_account_id,action) values(b,rb,gen_random_uuid(),a,'transfer_then_leave');
 denied:=false;
 begin update private.account_erasure_apple_grants_candidate set envelope='{}'::jsonb where account_id=a;perform private.erasure_minimize_stage_receipts_candidate(a,r,v,t);exception when raise_exception then denied:=sqlerrm='ERASURE_GRANT_REVIEW_REQUIRED';end;
 if not denied then raise exception 'GRANT_PURGE_BYPASS';end if;
 denied:=false;
 begin perform private.erasure_minimize_stage_receipts_candidate(a,r,v-1,t);exception when raise_exception then denied:=sqlerrm='STALE_ERASURE_LEASE';end;
 if not denied then raise exception 'STALE_LEASE_BYPASS';end if;
 e:=private.erasure_minimize_stage_receipts_candidate(a,r,v,t);
 if e->>'grantReceiptsRemoved'<>'1' or e->>'guildReceiptsRemoved'<>'1' then raise exception 'MINIMIZE_COUNT';end if;
 e:=private.erasure_minimize_stage_receipts_candidate(a,r,v,t);
 if e->>'grantReceiptsRemoved'<>'0' or e->>'guildReceiptsRemoved'<>'0' then raise exception 'MINIMIZE_REPLAY';end if;
 if not exists(select 1 from private.erasure_guild_departure_receipts_candidate where account_id=b and successor_account_id=a) then raise exception 'FOREIGN_RECEIPT_CHANGED';end if;
 if not exists(select 1 from jsonb_array_elements(private.erasure_residual_inventory_candidate(a)->'matches') x where x->>'table'='erasure_guild_departure_receipts_candidate' and x->>'column'='successor_account_id') then raise exception 'FOREIGN_RESIDUAL_NOT_DETECTED';end if;
 e:=private.erasure_remove_settings_candidate(a,r,v,t);
 if e->>'accountSettingsRemoved'<>'1' or e->>'deviceSettingsRemoved'<>'1' or not exists(select 1 from public.account_settings where account_id=b) then raise exception 'SETTINGS';end if;
 if exists(select 1 from private.account_erasure_apple_grants_candidate where account_id=a) or exists(select 1 from private.erasure_guild_departure_receipts_candidate where account_id=a) then raise exception 'RECEIPTS_REMAIN';end if;
 if (select count(distinct step_index) from private.account_erasure_evidence_candidate where account_id=a and decision='verified')<>4 then raise exception 'JOURNAL_CHANGED';end if;
 if not exists(select 1 from private.account_erasure_jobs_candidate where account_id=a and step_index=4 and state='leased') then raise exception 'PREMATURE_ADVANCE';end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,'private.erasure_minimize_stage_receipts_candidate(uuid,uuid,bigint,uuid)','EXECUTE')) then raise exception 'ACL';end if;
end $test$;
select true as assertions_passed,(select count(*) from private.account_erasure_evidence_candidate) as journal_entries,(select count(*) from private.account_erasure_apple_grants_candidate) as grant_rows,(select count(*) from private.erasure_guild_departure_receipts_candidate) as other_job_receipts;
