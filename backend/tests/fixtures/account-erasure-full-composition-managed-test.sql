-- Review-only outer rollback transaction; fixture intake, ordered candidate dependencies:
-- docs/operations/account-erasure-gameplay-fence-candidate.sql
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
-- docs/operations/account-erasure-auth-handoff-candidate.sql
-- docs/operations/account-erasure-client-write-policies-candidate.sql
-- docs/operations/account-erasure-social-actor-fence-candidate.sql
-- docs/operations/account-erasure-recipient-reminder-fence-candidate.sql
-- docs/operations/account-erasure-background-notification-fence-candidate.sql
-- docs/operations/account-erasure-provisioning-acceptance-candidate.sql
-- docs/operations/account-erasure-push-fairness-candidate.sql
-- docs/operations/account-erasure-reward-write-fence-candidate.sql
-- docs/operations/account-erasure-deferred-party-rewards-candidate.sql
-- docs/operations/account-erasure-session-bootstrap-candidate.sql
-- Rollback-only: actual managed Auth rows and exact full SQL composition.
insert into auth.users(id,is_anonymous) values('d38e0000-1212-4c33-9abc-000000000271',false),('d38e0000-1212-4c33-9abc-000000000272',true),('d38e0000-1212-4c33-9abc-000000000273',false),('d38e0000-1212-4c33-9abc-000000000274',false);
insert into auth.sessions(id,user_id,not_after) values('d38e0000-1212-4c33-9abc-000000000275','d38e0000-1212-4c33-9abc-000000000271',null),('d38e0000-1212-4c33-9abc-000000000276','d38e0000-1212-4c33-9abc-000000000272',null),('d38e0000-1212-4c33-9abc-000000000277','d38e0000-1212-4c33-9abc-000000000273',now()-interval '1 minute'),('d38e0000-1212-4c33-9abc-000000000278','d38e0000-1212-4c33-9abc-000000000274',null);
insert into private.account_erasure_write_fence_candidate(account_id,fenced) values('d38e0000-1212-4c33-9abc-000000000274',true);
do $test$
begin
 if private.erasure_bootstrap_session_candidate('d38e0000-1212-4c33-9abc-000000000273','d38e0000-1212-4c33-9abc-000000000275') or private.erasure_bootstrap_session_candidate('d38e0000-1212-4c33-9abc-000000000273','d38e0000-1212-4c33-9abc-000000000277') or private.erasure_bootstrap_session_candidate('d38e0000-1212-4c33-9abc-000000000273',null) then raise exception 'INVALID_BOOTSTRAP';end if;
 if exists(select 1 from private.account_erasure_serial_gate_candidate where account_id='d38e0000-1212-4c33-9abc-000000000273') or exists(select 1 from private.account_erasure_write_fence_candidate where account_id='d38e0000-1212-4c33-9abc-000000000273') then raise exception 'INVALID_SESSION_PROVISIONED';end if;
 if private.erasure_bootstrap_session_candidate('d38e0000-1212-4c33-9abc-000000000274','d38e0000-1212-4c33-9abc-000000000278') or exists(select 1 from private.account_erasure_serial_gate_candidate where account_id='d38e0000-1212-4c33-9abc-000000000274') then raise exception 'FENCED_BOOTSTRAP';end if;
 if not private.erasure_bootstrap_session_candidate('d38e0000-1212-4c33-9abc-000000000271','d38e0000-1212-4c33-9abc-000000000275') or not private.erasure_bootstrap_session_candidate('d38e0000-1212-4c33-9abc-000000000272','d38e0000-1212-4c33-9abc-000000000276') or not private.erasure_bootstrap_session_candidate('d38e0000-1212-4c33-9abc-000000000271','d38e0000-1212-4c33-9abc-000000000275') then raise exception 'VALID_BOOTSTRAP_DENIED';end if;
 if (select count(*) from private.account_erasure_serial_gate_candidate where account_id in ('d38e0000-1212-4c33-9abc-000000000271','d38e0000-1212-4c33-9abc-000000000272'))<>2 or (select count(*) from private.account_erasure_write_fence_candidate where account_id in ('d38e0000-1212-4c33-9abc-000000000271','d38e0000-1212-4c33-9abc-000000000272') and not fenced)<>2 then raise exception 'BOOTSTRAP_COUNT';end if;
 perform private.erasure_require_social_recipient_open_candidate('d38e0000-1212-4c33-9abc-000000000272');
 if not private.erasure_background_account_open_candidate('d38e0000-1212-4c33-9abc-000000000271') then raise exception 'BACKGROUND_BOOTSTRAP';end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,'private.erasure_bootstrap_session_candidate(uuid,uuid)','EXECUTE')) then raise exception 'BOOTSTRAP_ACL';end if;
end $test$;
delete from auth.sessions where id='d38e0000-1212-4c33-9abc-000000000275';
do $test$ begin
 if private.erasure_bootstrap_session_candidate('d38e0000-1212-4c33-9abc-000000000271','d38e0000-1212-4c33-9abc-000000000275') then raise exception 'REVOKED_BOOTSTRAP';end if;
end $test$;
select true as assertions_passed,47 as composed_candidates,2 as provisioned_synthetic_accounts;
