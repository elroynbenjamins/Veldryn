-- REVIEW ONLY. Read-only manifest of ordinary, exclusively owned objects.
-- A trusted executor must independently prove all path writers are drained
-- (including service credentials, signed uploads and multipart writers).
-- Never treat this snapshot as a lease over Storage or delete metadata in SQL.
create function private.erasure_storage_cleanup_manifest_candidate(a uuid,r uuid,v bigint,t uuid)
returns jsonb language plpgsql volatile security invoker set search_path='' set row_security=off as $$
declare j private.account_erasure_jobs_candidate%rowtype; i jsonb; result jsonb;
begin
 if a is null or r is null or v is null or t is null then raise exception 'INVALID_ERASURE_LEASE';end if;
 perform 1 from private.account_erasure_serial_gate_candidate where account_id=a and lock_slot=0 for update;
 if not found then raise exception 'ERASURE_GATE_MISSING';end if;
 perform 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced for share;
 if not found then raise exception 'ERASURE_FENCE_REQUIRED';end if;
 select * into j from private.account_erasure_jobs_candidate where account_id=a and request_id=r for update;
 if not found or j.state<>'leased' or j.step_index<>4 or j.revision is distinct from v or j.lease_token is distinct from t or j.lease_until<=clock_timestamp()
 then raise exception 'STALE_ERASURE_LEASE';end if;
 if not exists(select 1 from auth.users where id=a) then raise exception 'AUTH_ACCOUNT_REQUIRED';end if;
 if exists(select 1 from auth.sessions where user_id=a) then raise exception 'SESSIONS_STILL_PRESENT';end if;
 if (select count(distinct step_index) from private.account_erasure_evidence_candidate where account_id=a and request_id=r and step_index between 0 and 3 and decision in ('verified','verified_effect'))<>4 then raise exception 'ERASURE_PRIOR_PROOF_REQUIRED';end if;
 i:=private.erasure_storage_inventory_candidate(a);
 if exists(select 1 from jsonb_each_text(i) x where x.key<>'objects' and x.value::bigint<>0) then raise exception 'ERASURE_STORAGE_REVIEW_REQUIRED';end if;
 -- Refuse unknown bucket modes and every versioned, archived, ambiguous,
 -- duplicate, or upload-contested path, regardless of the other owner.
 if exists(select 1 from storage.objects o left join storage.buckets b on b.id=o.bucket_id
 where (o.owner=a or o.owner_id=a::text) and (
 b.id is null or b.versioning_status is distinct from 'DISABLED' or b.type::text is distinct from 'STANDARD'
 or o.is_versioned is distinct from false or o.is_delete_marker is distinct from false or o.archived_at is not null
 or o.name is null or o.name='' or o.bucket_id is null or o.version is null
 or exists(select 1 from storage.objects x where x.bucket_id=o.bucket_id and x.name=o.name and x.id<>o.id)
 or exists(select 1 from storage.s3_multipart_uploads u where u.bucket_id=o.bucket_id and u.key=o.name)
 or exists(select 1 from storage.s3_multipart_uploads_parts p where p.bucket_id=o.bucket_id and p.key=o.name)
 )) then raise exception 'ERASURE_STORAGE_PATH_REVIEW_REQUIRED';end if;
 if (i->>'objects')::bigint>1000 then raise exception 'ERASURE_STORAGE_BATCH_REVIEW_REQUIRED';end if;
 select coalesce(jsonb_agg(jsonb_build_object('objectId',o.id,'bucket',o.bucket_id,'path',o.name,'version',o.version) order by o.bucket_id,o.name),'[]'::jsonb) into result
 from storage.objects o where o.owner=a or o.owner_id=a::text;
 if jsonb_array_length(result)<>(i->>'objects')::int then raise exception 'ERASURE_STORAGE_SNAPSHOT_CHANGED';end if;
 -- Never log or expose paths to clients. No deletion, reservation, proof
 -- or worker advancement is performed by this manifest function.
 return jsonb_build_object('accountId',a,'requestId',r,'revision',v,'objects',result);
end $$;
revoke all on function private.erasure_storage_cleanup_manifest_candidate(uuid,uuid,bigint,uuid) from public,anon,authenticated,service_role;
