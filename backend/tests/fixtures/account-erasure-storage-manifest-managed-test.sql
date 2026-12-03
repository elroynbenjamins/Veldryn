-- Outer rollback transaction; dependencies:
-- docs/operations/account-erasure-gameplay-fence-candidate.sql
-- docs/operations/apple-erasure-serialization-gate-candidate.sql
-- docs/operations/account-erasure-begin-candidate.sql
-- docs/operations/account-erasure-worker-candidate.sql
-- docs/operations/account-erasure-squad-storage-candidate.sql
-- Managed rollback-only. No Storage metadata writes. Isolated fixture
-- remaps the manifest and inventory to actual managed table-shaped copies.
create schema erasure_storage_plan_fixture;
create table erasure_storage_plan_fixture.objects(like storage.objects including defaults including constraints including indexes);
create table erasure_storage_plan_fixture.buckets(like storage.buckets including defaults including constraints including indexes);
create table erasure_storage_plan_fixture.s3_multipart_uploads(like storage.s3_multipart_uploads including defaults including constraints including indexes);
create table erasure_storage_plan_fixture.s3_multipart_uploads_parts(like storage.s3_multipart_uploads_parts including defaults including constraints including indexes);
do $fixture$
declare def text;
begin
 def:=pg_get_functiondef('private.erasure_storage_inventory_candidate(uuid)'::regprocedure);
 def:=replace(def,'FUNCTION private.erasure_storage_inventory_candidate','FUNCTION erasure_storage_plan_fixture.inventory');
 def:=replace(def,'storage.','erasure_storage_plan_fixture.');
 def:=replace(def,'n.nspname=''storage''','n.nspname=''erasure_storage_plan_fixture''');
 execute def;
 def:=pg_get_functiondef('private.erasure_storage_cleanup_manifest_candidate(uuid,uuid,bigint,uuid)'::regprocedure);
 def:=replace(def,'FUNCTION private.erasure_storage_cleanup_manifest_candidate','FUNCTION erasure_storage_plan_fixture.manifest');
 def:=replace(def,'private.erasure_storage_inventory_candidate','erasure_storage_plan_fixture.inventory');
 def:=replace(def,'storage.','erasure_storage_plan_fixture.');
 execute def;
end $fixture$;
insert into auth.users(id,is_anonymous) values('d38e0000-1212-4c33-9abc-000000000291',false),('d38e0000-1212-4c33-9abc-000000000292',false);
insert into private.account_erasure_serial_gate_candidate(account_id) values('d38e0000-1212-4c33-9abc-000000000291');
insert into private.account_erasure_write_fence_candidate(account_id,fenced) values('d38e0000-1212-4c33-9abc-000000000291',true);
do $test$
declare r uuid:=gen_random_uuid();j jsonb;v bigint;t uuid;i int;obj uuid:=gen_random_uuid();denied boolean:=false;
begin
 insert into private.account_erasure_jobs_candidate(account_id,request_id,approval_id,step_index,state) values('d38e0000-1212-4c33-9abc-000000000291',r,gen_random_uuid(),4,'ready');
 j:=private.erasure_claim_candidate();v:=(j->>'revision')::bigint;t:=(j->>'token')::uuid;
 begin perform private.erasure_storage_cleanup_manifest_candidate('d38e0000-1212-4c33-9abc-000000000291',r,v,t);exception when raise_exception then denied:=sqlerrm='ERASURE_PRIOR_PROOF_REQUIRED';end;
 if not denied then raise exception 'PRIOR_PROOF_BYPASS';end if;
 for i in 0..3 loop insert into private.account_erasure_evidence_candidate(account_id,request_id,revision,step_index,decision,evidence_id) values('d38e0000-1212-4c33-9abc-000000000291',r,100+i,i,'verified',gen_random_uuid());end loop;
 if jsonb_array_length(private.erasure_storage_cleanup_manifest_candidate('d38e0000-1212-4c33-9abc-000000000291',r,v,t)->'objects')<>0 then raise exception 'MANAGED_STORAGE_NOT_EMPTY';end if;
 insert into erasure_storage_plan_fixture.buckets(id,name,type,versioning_status) values('fixture','fixture','STANDARD','DISABLED');
 insert into erasure_storage_plan_fixture.objects(id,bucket_id,name,owner,owner_id,version,is_versioned,is_delete_marker) values(obj,'fixture','owned/a.png','d38e0000-1212-4c33-9abc-000000000291','d38e0000-1212-4c33-9abc-000000000291','v1',false,false),(gen_random_uuid(),'fixture','other/b.png','d38e0000-1212-4c33-9abc-000000000292','d38e0000-1212-4c33-9abc-000000000292','v2',false,false);
 j:=erasure_storage_plan_fixture.manifest('d38e0000-1212-4c33-9abc-000000000291',r,v,t);
 if jsonb_array_length(j->'objects')<>1 or j->'objects'->0->>'objectId'<>obj::text or j->'objects'->0->>'path'<>'owned/a.png' then raise exception 'MANIFEST_SCOPE';end if;
 denied:=false;begin update erasure_storage_plan_fixture.buckets set versioning_status='ENABLED';perform erasure_storage_plan_fixture.manifest('d38e0000-1212-4c33-9abc-000000000291',r,v,t);exception when raise_exception then denied:=sqlerrm='ERASURE_STORAGE_PATH_REVIEW_REQUIRED';end;
 if not denied then raise exception 'VERSION_BYPASS';end if;
 denied:=false;begin update erasure_storage_plan_fixture.objects set owner_id='d38e0000-1212-4c33-9abc-000000000292' where id=obj;perform erasure_storage_plan_fixture.manifest('d38e0000-1212-4c33-9abc-000000000291',r,v,t);exception when raise_exception then denied:=sqlerrm='ERASURE_STORAGE_REVIEW_REQUIRED';end;
 if not denied then raise exception 'OWNER_BYPASS';end if;
 denied:=false;begin perform erasure_storage_plan_fixture.manifest('d38e0000-1212-4c33-9abc-000000000291',r,v-1,t);exception when raise_exception then denied:=sqlerrm='STALE_ERASURE_LEASE';end;
 if not denied then raise exception 'LEASE_BYPASS';end if;
 if (select count(*) from erasure_storage_plan_fixture.objects)<>2 or not exists(select 1 from private.account_erasure_jobs_candidate where account_id='d38e0000-1212-4c33-9abc-000000000291' and step_index=4 and state='leased') then raise exception 'MANIFEST_SIDE_EFFECT';end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,'private.erasure_storage_cleanup_manifest_candidate(uuid,uuid,bigint,uuid)','EXECUTE')) then raise exception 'ACL';end if;
end $test$;
select true as assertions_passed,1 as isolated_owned_path;
