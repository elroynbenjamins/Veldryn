-- REVIEW ONLY. No Storage metadata mutation, network call or scheduler.
-- A trusted external drain MUST prevent all writers and bucket configuration
-- changes, including outstanding signed URLs and privileged credentials,
-- throughout dispatch and reconciliation. SQL is not a Storage path lock.
create table private.erasure_storage_removals_candidate(
 account_id uuid not null references auth.users(id) on delete restrict,
 request_id uuid not null,
 object_id uuid not null,
 bucket text not null,
 path text not null,
 object_version text not null,
 reservation_id uuid not null unique default gen_random_uuid(),
 reservation_revision bigint not null,
 reservation_token uuid not null,
 reserved_at timestamptz not null default clock_timestamp(),
 metadata_absence_at timestamptz,
 primary key(account_id,object_id),
 unique(account_id,bucket,path),
 foreign key(account_id,reservation_revision) references private.account_erasure_attempts_candidate(account_id,revision) on delete restrict
);
alter table private.erasure_storage_removals_candidate enable row level security;
revoke all on private.erasure_storage_removals_candidate from public,anon,authenticated,service_role;

-- Reserve one path. Existing reservation is never another dispatch grant.
-- Must commit before an external call. No automatic retry after ambiguity.
create function private.erasure_reserve_storage_removal_candidate(a uuid,r uuid,v bigint,t uuid)
returns jsonb language plpgsql volatile security invoker set search_path='' set row_security=off as $$
declare m jsonb; x jsonb; q private.erasure_storage_removals_candidate%rowtype;
begin
 m:=private.erasure_storage_cleanup_manifest_candidate(a,r,v,t);
 if not exists(select 1 from private.account_erasure_attempts_candidate z where z.account_id=a and z.request_id=r and z.revision=v and z.token=t and z.step_index=4 and z.outcome='leased') then raise exception 'ERASURE_STORAGE_ATTEMPT_REQUIRED';end if;
 select * into q from private.erasure_storage_removals_candidate where account_id=a and metadata_absence_at is null order by reserved_at,object_id limit 1 for update;
 if found then
  if q.request_id is distinct from r then raise exception 'ERASURE_STORAGE_REQUEST_CONFLICT';end if;
  return jsonb_build_object('status','review','reservationId',q.reservation_id);
 end if;
 if exists(select 1 from private.erasure_storage_removals_candidate z where z.account_id=a and (z.request_id<>r or exists(select 1 from jsonb_array_elements(m->'objects') o where (o->>'objectId')::uuid=z.object_id or (o->>'bucket'=z.bucket and o->>'path'=z.path)))) then raise exception 'ERASURE_STORAGE_PATH_REAPPEARED';end if;
 x:=m->'objects'->0;
 if x is null then return jsonb_build_object('status','empty');end if;
 insert into private.erasure_storage_removals_candidate(account_id,request_id,object_id,bucket,path,object_version,reservation_revision,reservation_token)
 values(a,r,(x->>'objectId')::uuid,x->>'bucket',x->>'path',x->>'version',v,t) returning * into q;
 return jsonb_build_object('status','reserved','reservationId',q.reservation_id,'object',x);
end $$;
revoke all on function private.erasure_reserve_storage_removal_candidate(uuid,uuid,bigint,uuid) from public,anon,authenticated,service_role;

-- Independent pre-dispatch validation. Does not confer a new dispatch grant.
-- Compare the exact object id/version/path against a fresh safe manifest.
create function private.erasure_storage_dispatch_open_candidate(a uuid,r uuid,v bigint,t uuid,h uuid)
returns boolean language plpgsql volatile security invoker set search_path='' set row_security=off as $$
declare m jsonb; q private.erasure_storage_removals_candidate%rowtype;
begin
 m:=private.erasure_storage_cleanup_manifest_candidate(a,r,v,t);
 select * into q from private.erasure_storage_removals_candidate where account_id=a and request_id=r and reservation_id=h and reservation_revision=v and reservation_token=t and metadata_absence_at is null;
 if not found then return false;end if;
 return exists(select 1 from jsonb_array_elements(m->'objects') o where o=jsonb_build_object('objectId',q.object_id,'bucket',q.bucket,'path',q.path,'version',q.object_version));
end $$;
revoke all on function private.erasure_storage_dispatch_open_candidate(uuid,uuid,bigint,uuid,uuid) from public,anon,authenticated,service_role;

-- Reconcile only actual metadata absence. A replacement path or a pending
-- upload of ANY owner blocks observation. This is NOT physical deletion proof.
-- Caller may reconcile after lease expiry; never dispatch during reconciliation.
create function private.erasure_observe_storage_absence_candidate(a uuid,r uuid,v bigint,t uuid,h uuid)
returns boolean language plpgsql volatile security invoker set search_path='' set row_security=off as $$
declare j private.account_erasure_jobs_candidate%rowtype; q private.erasure_storage_removals_candidate%rowtype;
begin
 perform 1 from private.account_erasure_serial_gate_candidate where account_id=a and lock_slot=0 for update;
 if not found then raise exception 'ERASURE_GATE_MISSING';end if;
 perform 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced for share;
 if not found then raise exception 'ERASURE_FENCE_REQUIRED';end if;
 select * into j from private.account_erasure_jobs_candidate where account_id=a and request_id=r for update;
 if not found or j.step_index<>4 or j.revision is distinct from v or not (
 (j.state='leased' and t is not null and j.lease_token=t and j.lease_until>clock_timestamp()) or
 (j.state='reconcile' and t is null)) then raise exception 'STALE_ERASURE_LEASE';end if;
 if not exists(select 1 from auth.users where id=a) or exists(select 1 from auth.sessions where user_id=a) then raise exception 'ERASURE_STORAGE_AUTH_STATE';end if;
 select * into q from private.erasure_storage_removals_candidate where account_id=a and request_id=r and reservation_id=h for update;
 if not found then raise exception 'ERASURE_STORAGE_RESERVATION_REQUIRED';end if;
 if exists(select 1 from storage.objects o where o.id=q.object_id or (o.bucket_id=q.bucket and o.name=q.path))
 or exists(select 1 from storage.s3_multipart_uploads u where u.bucket_id=q.bucket and u.key=q.path)
 or exists(select 1 from storage.s3_multipart_uploads_parts p where p.bucket_id=q.bucket and p.key=q.path) then return false;end if;
 update private.erasure_storage_removals_candidate set metadata_absence_at=coalesce(metadata_absence_at,clock_timestamp()) where reservation_id=h;
 return true;
end $$;
revoke all on function private.erasure_observe_storage_absence_candidate(uuid,uuid,bigint,uuid,uuid) from public,anon,authenticated,service_role;

-- Even a trusted positive stage-four proof cannot pass while any Storage
-- metadata remains or an unresolved reservation exists. All reservation
-- rows (including observed ones) remain restrictive until approved final
-- provider verification and receipt minimization; no retention policy here.
do $patch$
declare p regprocedure; def text; anchor text;
begin
 p:=to_regprocedure('private.erasure_record_candidate(uuid,uuid,bigint,uuid,text,uuid,jsonb)');
 def:=pg_get_functiondef(p);
 anchor:='if advance and j.step_index<=5 and not exists(select 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced) then raise exception ''FENCE_MISSING'';end if;';
 if (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_STORAGE_WORKER_DRIFT';end if;
 execute replace(def,anchor,anchor||chr(10)||' if advance and j.step_index=4 and (exists(select 1 from private.erasure_storage_removals_candidate where account_id=a) or exists(select 1 from jsonb_each_text(private.erasure_storage_inventory_candidate(a)) x where x.value::bigint<>0)) then raise exception ''ERASURE_STORAGE_RECONCILIATION_REQUIRED'';end if;');
end $patch$;
