-- Outer rollback transaction; dependencies:
-- docs/operations/account-erasure-gameplay-fence-candidate.sql
-- docs/operations/apple-erasure-serialization-gate-candidate.sql
-- docs/operations/account-erasure-begin-candidate.sql
-- docs/operations/account-erasure-worker-candidate.sql
-- docs/operations/account-erasure-squad-storage-candidate.sql
-- docs/operations/account-erasure-storage-manifest-candidate.sql
-- Managed rollback-only. Actual stage-four job and reservation table;
-- all Storage paths and metadata changes are isolated fixture copies.
create schema erasure_storage_remove_fixture;
create table erasure_storage_remove_fixture.objects(like storage.objects including defaults including constraints including indexes);
create table erasure_storage_remove_fixture.buckets(like storage.buckets including defaults including constraints including indexes);
create table erasure_storage_remove_fixture.s3_multipart_uploads(like storage.s3_multipart_uploads including defaults including constraints including indexes);
create table erasure_storage_remove_fixture.s3_multipart_uploads_parts(like storage.s3_multipart_uploads_parts including defaults including constraints including indexes);
do $fixture$
declare p regprocedure; def text; nm text;
begin
 foreach p in array array['private.erasure_storage_inventory_candidate(uuid)'::regprocedure,'private.erasure_storage_cleanup_manifest_candidate(uuid,uuid,bigint,uuid)'::regprocedure,'private.erasure_reserve_storage_removal_candidate(uuid,uuid,bigint,uuid)'::regprocedure,'private.erasure_storage_dispatch_open_candidate(uuid,uuid,bigint,uuid,uuid)'::regprocedure,'private.erasure_observe_storage_absence_candidate(uuid,uuid,bigint,uuid,uuid)'::regprocedure] loop
 def:=pg_get_functiondef(p);
 foreach nm in array array['erasure_storage_inventory_candidate','erasure_storage_cleanup_manifest_candidate','erasure_reserve_storage_removal_candidate','erasure_storage_dispatch_open_candidate','erasure_observe_storage_absence_candidate'] loop
 def:=replace(def,'private.'||nm,'erasure_storage_remove_fixture.'||nm);
 end loop;
 def:=replace(def,'storage.','erasure_storage_remove_fixture.');
 def:=replace(def,'n.nspname=''storage''','n.nspname=''erasure_storage_remove_fixture''');
 execute def;
 end loop;
end $fixture$;
insert into auth.users(id,is_anonymous) values('d38e0000-1212-4c33-9abc-000000000301',false),('d38e0000-1212-4c33-9abc-000000000302',false);
insert into private.account_erasure_serial_gate_candidate(account_id) values('d38e0000-1212-4c33-9abc-000000000301');
insert into private.account_erasure_write_fence_candidate(account_id,fenced) values('d38e0000-1212-4c33-9abc-000000000301',true);
do $test$
declare r uuid:=gen_random_uuid(); j jsonb; v bigint; t uuid; h uuid; i int; obj uuid:=gen_random_uuid(); denied boolean:=false; e jsonb;
begin
 insert into private.account_erasure_jobs_candidate(account_id,request_id,approval_id,step_index,state) values('d38e0000-1212-4c33-9abc-000000000301',r,gen_random_uuid(),4,'ready');
 j:=private.erasure_claim_candidate();v:=(j->>'revision')::bigint;t:=(j->>'token')::uuid;
 for i in 0..3 loop insert into private.account_erasure_evidence_candidate(account_id,request_id,revision,step_index,decision,evidence_id) values('d38e0000-1212-4c33-9abc-000000000301',r,100+i,i,'verified',gen_random_uuid());end loop;
 if private.erasure_reserve_storage_removal_candidate('d38e0000-1212-4c33-9abc-000000000301',r,v,t)->>'status'<>'empty' then raise exception 'MANAGED_EMPTY';end if;
 insert into erasure_storage_remove_fixture.buckets(id,name,type,versioning_status) values('fixture','fixture','STANDARD','DISABLED');
 insert into erasure_storage_remove_fixture.objects(id,bucket_id,name,owner,owner_id,version,is_versioned,is_delete_marker) values(obj,'fixture','owned/a.png','d38e0000-1212-4c33-9abc-000000000301','d38e0000-1212-4c33-9abc-000000000301','v1',false,false),(gen_random_uuid(),'fixture','other/b.png','d38e0000-1212-4c33-9abc-000000000302','d38e0000-1212-4c33-9abc-000000000302','v2',false,false);
 j:=erasure_storage_remove_fixture.erasure_reserve_storage_removal_candidate('d38e0000-1212-4c33-9abc-000000000301',r,v,t);h:=(j->>'reservationId')::uuid;
 if j->>'status'<>'reserved' or j->'object'->>'objectId'<>obj::text or not erasure_storage_remove_fixture.erasure_storage_dispatch_open_candidate('d38e0000-1212-4c33-9abc-000000000301',r,v,t,h) then raise exception 'RESERVATION';end if;
 if erasure_storage_remove_fixture.erasure_reserve_storage_removal_candidate('d38e0000-1212-4c33-9abc-000000000301',r,v,t)->>'status'<>'review' then raise exception 'DUPLICATE_DISPATCH';end if;
 update erasure_storage_remove_fixture.objects set version='v3' where id=obj;
 if erasure_storage_remove_fixture.erasure_storage_dispatch_open_candidate('d38e0000-1212-4c33-9abc-000000000301',r,v,t,h) then raise exception 'VERSION_REPLACEMENT';end if;
 delete from erasure_storage_remove_fixture.objects where id=obj;
 insert into erasure_storage_remove_fixture.objects(id,bucket_id,name,owner,owner_id,version,is_versioned,is_delete_marker) values(gen_random_uuid(),'fixture','owned/a.png','d38e0000-1212-4c33-9abc-000000000302','d38e0000-1212-4c33-9abc-000000000302','v4',false,false);
 if erasure_storage_remove_fixture.erasure_observe_storage_absence_candidate('d38e0000-1212-4c33-9abc-000000000301',r,v,t,h) then raise exception 'FOREIGN_REPLACEMENT';end if;
 delete from erasure_storage_remove_fixture.objects where name='owned/a.png';
 update private.account_erasure_jobs_candidate set lease_until=clock_timestamp()-interval '1 second' where account_id='d38e0000-1212-4c33-9abc-000000000301';
 perform private.erasure_expire_candidate();
 select revision into v from private.account_erasure_jobs_candidate where account_id='d38e0000-1212-4c33-9abc-000000000301';
 if not erasure_storage_remove_fixture.erasure_observe_storage_absence_candidate('d38e0000-1212-4c33-9abc-000000000301',r,v,null,h) or not erasure_storage_remove_fixture.erasure_observe_storage_absence_candidate('d38e0000-1212-4c33-9abc-000000000301',r,v,null,h) then raise exception 'RECONCILIATION';end if;
 e:=jsonb_build_object('serverVerified',true,'storageResolved',true,'retentionPolicyApplied',true,'ownershipResolved',true,'operationKey','d38e0000-1212-4c33-9abc-000000000301:'||r::text||':resolve_private_dependencies','revision',v);
 begin perform private.erasure_record_candidate('d38e0000-1212-4c33-9abc-000000000301',r,v,null,'verified_effect',gen_random_uuid(),e);exception when raise_exception then denied:=sqlerrm='ERASURE_STORAGE_RECONCILIATION_REQUIRED';end;
 if not denied or not exists(select 1 from private.erasure_storage_removals_candidate where reservation_id=h and metadata_absence_at is not null) or (select count(*) from erasure_storage_remove_fixture.objects where owner='d38e0000-1212-4c33-9abc-000000000302')<>1 then raise exception 'PREMATURE_ADVANCE';end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) x where has_table_privilege(x,'private.erasure_storage_removals_candidate','SELECT,INSERT,UPDATE,DELETE') or has_function_privilege(x,'private.erasure_reserve_storage_removal_candidate(uuid,uuid,bigint,uuid)','EXECUTE') or has_function_privilege(x,'private.erasure_observe_storage_absence_candidate(uuid,uuid,bigint,uuid,uuid)','EXECUTE')) then raise exception 'ACL';end if;
end $test$;
select true as assertions_passed,1 as reconciled_metadata_reservation,0 as actual_provider_calls;
