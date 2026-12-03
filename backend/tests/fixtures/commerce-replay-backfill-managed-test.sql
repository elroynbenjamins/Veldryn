-- Outer rollback transaction required; seed before writer integration, assertions after.
-- SEED PHASE
-- Synthetic existing ledgers BEFORE writer guard installation.
insert into auth.users(id,is_anonymous) values('d38e0000-1212-4c33-9abc-000000000101',false),('d38e0000-1212-4c33-9abc-000000000102',false);
insert into private.account_erasure_write_fence_candidate(account_id) values('d38e0000-1212-4c33-9abc-000000000101'),('d38e0000-1212-4c33-9abc-000000000102');
insert into private.account_erasure_serial_gate_candidate(account_id) values('d38e0000-1212-4c33-9abc-000000000101'),('d38e0000-1212-4c33-9abc-000000000102');
select public.google_play_record_purchase_v1('d38e0000-1212-4c33-9abc-000000000101','synthetic-backfill-101','vip','in-app','PURCHASED',true);
select public.google_play_record_purchase_v1('d38e0000-1212-4c33-9abc-000000000101','synthetic-backfill-102','vip','in-app','PURCHASED',true,p_linked_purchase_token=>'synthetic-backfill-101');
select public.google_play_record_purchase_v1('d38e0000-1212-4c33-9abc-000000000102','synthetic-backfill-103','vip','in-app','PURCHASED',true);
insert into private.apple_account_bindings_candidate(account_id,app_account_token) values('d38e0000-1212-4c33-9abc-000000000101','d38e0000-1212-4c33-9abc-000000000111');
select private.apple_record_verified_fact_candidate('d38e0000-1212-4c33-9abc-000000000101','d38e0000-1212-4c33-9abc-000000000111','Sandbox','vip','9101','9101',1000,2000,null,null);

-- ASSERTION PHASE (install integration and backfill candidate before this phase)
-- Managed rollback-only assertions after the historical source seed.
do $test$
declare a uuid:='d38e0000-1212-4c33-9abc-000000000101'; b uuid:='d38e0000-1212-4c33-9abc-000000000102'; j jsonb; denied boolean:=false;
begin
 begin perform private.commerce_backfill_identities_candidate();exception when raise_exception then denied:=sqlerrm='COMMERCE_REPLAY_KEY_UNAVAILABLE';end;
 if not denied then raise exception 'MISSING_KEY_BYPASS';end if;
 insert into private.commerce_replay_key_candidate(key_material) values(decode(repeat('a1',32),'hex'));
 -- Negative probes temporarily bypass row trigger only as trusted test owner.
 -- Never do this in production; subtransactions revert the probe changes.
 alter table private.google_play_purchases_v1 disable trigger commerce_replay_google_guard_candidate;
 declare denied boolean:=false;
begin
 begin
 update private.google_play_purchases_v1 set linked_purchase_token='synthetic-backfill-103' where purchase_token='synthetic-backfill-102';
 perform private.commerce_backfill_identities_candidate();
 exception when raise_exception then denied:=sqlerrm='COMMERCE_BACKFILL_LINK_REVIEW';end;
 if not denied then raise exception 'CROSS_OWNER_ANCESTRY_BYPASS';end if;
 denied:=false;
 begin
 update private.google_play_purchases_v1 set linked_purchase_token='synthetic-backfill-absent' where purchase_token='synthetic-backfill-102';
 perform private.commerce_backfill_identities_candidate();
 exception when raise_exception then denied:=sqlerrm='COMMERCE_BACKFILL_LINK_REVIEW';end;
 if not denied then raise exception 'MISSING_ANCESTRY_BYPASS';end if;
 denied:=false;
 begin
 update private.google_play_purchases_v1 set linked_purchase_token='synthetic-backfill-102' where purchase_token='synthetic-backfill-101';
 perform private.commerce_backfill_identities_candidate();
 exception when raise_exception then denied:=sqlerrm='COMMERCE_BACKFILL_LINK_CYCLE';end;
 if not denied then raise exception 'CYCLE_BYPASS';end if;

 end;
 alter table private.google_play_purchases_v1 enable trigger commerce_replay_google_guard_candidate;
 denied:=false;
 begin update private.account_erasure_write_fence_candidate set fenced=true where account_id=b;perform private.commerce_backfill_identities_candidate();exception when raise_exception then denied:=sqlerrm='COMMERCE_BACKFILL_ACCOUNT_REVIEW';end;
 if not denied then raise exception 'FENCED_ACCOUNT_BYPASS';end if;
 -- Existing retired identity must not be reattached and partial work rolls back.
 denied:=false;
 begin insert into private.commerce_replay_registry_candidate(scope,identity_kind,identity_digest,retired_at) values('google_play','purchase_token',private.commerce_identity_digest_candidate('google_play','purchase_token','synthetic-backfill-103'),clock_timestamp());perform private.commerce_backfill_identities_candidate();exception when raise_exception then denied:=sqlerrm='COMMERCE_IDENTITY_UNAVAILABLE';end;
 if not denied or exists(select 1 from private.commerce_replay_registry_candidate) then raise exception 'BACKFILL_PARTIAL_OR_REATTACHED';end if;
 j:=private.commerce_backfill_identities_candidate();
 if j->>'sourceIdentities'<>'5' or j->>'newIdentities'<>'5' then raise exception 'BACKFILL_COUNT';end if;
 j:=private.commerce_backfill_identities_candidate();
 if j->>'sourceIdentities'<>'5' or j->>'newIdentities'<>'0' then raise exception 'BACKFILL_REPLAY';end if;
 perform public.google_play_record_purchase_v1(a,'synthetic-backfill-104','vip','in-app','PURCHASED',true,p_linked_purchase_token=>'synthetic-backfill-102');
 if (select count(*) from private.commerce_replay_registry_candidate)<>6 then raise exception 'POST_BACKFILL_WRITER';end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,'private.commerce_backfill_identities_candidate()','EXECUTE')) then raise exception 'BACKFILL_ACL';end if;
end $test$;
select true as assertions_passed,count(*) as registered_identities from private.commerce_replay_registry_candidate;
