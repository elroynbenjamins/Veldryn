-- REVIEW ONLY. Sandbox ingress and owner resolution. No LOGIN or deployment.
-- Ingress accepts independently verified Apple facts, never grants benefits.
-- Reader exposes exact token or current lease lookup, never raw table access.
create role veldryn_apple_notification_ingress_owner_candidate nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_notification_ingress_candidate nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_notification_ingress_login nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
grant veldryn_apple_notification_ingress_candidate to veldryn_apple_notification_ingress_login with inherit false,set true;
grant usage on schema private to veldryn_apple_notification_ingress_candidate,veldryn_apple_notification_ingress_owner_candidate;
-- Duplicate checks require only immutable reads. No inbox/task UPDATE/DELETE.
grant select,insert(notification_id,payload_sha256,signed_at_ms,notification_type,task_kind,account_id,original_transaction_id,transaction_id,state)
 on private.apple_notification_inbox_candidate to veldryn_apple_notification_ingress_owner_candidate;
grant insert(notification_id) on private.apple_notification_tasks_candidate to veldryn_apple_notification_ingress_owner_candidate;
create policy apple_ingress_owner_read_candidate on private.apple_notification_inbox_candidate
 for select to veldryn_apple_notification_ingress_owner_candidate using(true);
create policy apple_ingress_owner_insert_candidate on private.apple_notification_inbox_candidate
 for insert to veldryn_apple_notification_ingress_owner_candidate with check(true);
create policy apple_ingress_owner_task_insert_candidate on private.apple_notification_tasks_candidate
 for insert to veldryn_apple_notification_ingress_owner_candidate with check(
 state='ready' and revision=0 and attempts=0 and lease_token is null and lease_until is null
 and exists(select 1 from private.apple_notification_inbox_candidate e
 where e.notification_id=apple_notification_tasks_candidate.notification_id and e.state='queued'));
grant create on schema private to veldryn_apple_notification_ingress_owner_candidate;
alter function private.apple_accept_notification_candidate(uuid,text,bigint,text,text,uuid,text,text) security definer;
alter function private.apple_accept_notification_candidate(uuid,text,bigint,text,text,uuid,text,text)
 owner to veldryn_apple_notification_ingress_owner_candidate;
revoke create on schema private from veldryn_apple_notification_ingress_owner_candidate;
revoke all on function private.apple_accept_notification_candidate(uuid,text,bigint,text,text,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function private.apple_accept_notification_candidate(uuid,text,bigint,text,text,uuid,text,text)
 to veldryn_apple_notification_ingress_candidate;

create role veldryn_apple_notification_reader_owner_candidate nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_notification_reader_candidate nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_notification_reader_login nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
grant veldryn_apple_notification_reader_candidate to veldryn_apple_notification_reader_login with inherit false,set true;
grant usage on schema private to veldryn_apple_notification_reader_candidate;
grant usage on schema private,auth to veldryn_apple_notification_reader_owner_candidate;
grant select(account_id,app_account_token) on private.apple_account_bindings_candidate to veldryn_apple_notification_reader_owner_candidate;
grant select(account_id,fenced) on private.account_erasure_write_fence_candidate to veldryn_apple_notification_reader_owner_candidate;
grant select(id,is_anonymous) on auth.users to veldryn_apple_notification_reader_owner_candidate;
grant select(notification_id,account_id,state,task_kind) on private.apple_notification_inbox_candidate to veldryn_apple_notification_reader_owner_candidate;
grant select(notification_id,state,revision,lease_token,lease_until) on private.apple_notification_tasks_candidate to veldryn_apple_notification_reader_owner_candidate;
create policy apple_reader_owner_binding_candidate on private.apple_account_bindings_candidate for select to veldryn_apple_notification_reader_owner_candidate using(true);
create policy apple_reader_owner_fence_candidate on private.account_erasure_write_fence_candidate for select to veldryn_apple_notification_reader_owner_candidate using(true);
create policy apple_reader_owner_auth_candidate on auth.users for select to veldryn_apple_notification_reader_owner_candidate using(true);
create policy apple_reader_owner_inbox_candidate on private.apple_notification_inbox_candidate for select to veldryn_apple_notification_reader_owner_candidate using(state='queued');
create policy apple_reader_owner_tasks_candidate on private.apple_notification_tasks_candidate for select to veldryn_apple_notification_reader_owner_candidate using(state='leased');
create function private.apple_notification_owner_by_token_candidate(p_token uuid)
 returns table(account_id text,app_account_token text,fenced boolean,is_anonymous boolean)
 language sql stable security definer set search_path='' as $$
 select b.account_id::text,b.app_account_token::text,f.fenced,u.is_anonymous
 from private.apple_account_bindings_candidate b
 join private.account_erasure_write_fence_candidate f on f.account_id=b.account_id
 join auth.users u on u.id=b.account_id
 where b.app_account_token=p_token and f.fenced=false and u.is_anonymous=false
$$;
create function private.apple_notification_owner_by_lease_candidate(p_account uuid,p_notification uuid,p_revision bigint,p_lease uuid,p_kind text)
 returns table(account_id text,app_account_token text,fenced boolean,is_anonymous boolean)
 language sql volatile security definer set search_path='' as $$
 select b.account_id::text,b.app_account_token::text,f.fenced,u.is_anonymous
 from private.apple_notification_inbox_candidate e
 join private.apple_notification_tasks_candidate t on t.notification_id=e.notification_id
 join private.apple_account_bindings_candidate b on b.account_id=e.account_id
 join private.account_erasure_write_fence_candidate f on f.account_id=b.account_id
 join auth.users u on u.id=b.account_id
 where e.notification_id=p_notification and e.account_id=p_account and e.state='queued'
 and e.task_kind=p_kind and p_kind in ('reconcile_transaction','reconcile_subscription')
 and t.state='leased' and t.revision=p_revision and t.lease_token=p_lease
 and t.lease_until>pg_catalog.clock_timestamp() and f.fenced=false and u.is_anonymous=false
$$;
grant create on schema private to veldryn_apple_notification_reader_owner_candidate;
alter function private.apple_notification_owner_by_token_candidate(uuid) owner to veldryn_apple_notification_reader_owner_candidate;
alter function private.apple_notification_owner_by_lease_candidate(uuid,uuid,bigint,uuid,text) owner to veldryn_apple_notification_reader_owner_candidate;
revoke create on schema private from veldryn_apple_notification_reader_owner_candidate;
revoke all on function private.apple_notification_owner_by_token_candidate(uuid),
 private.apple_notification_owner_by_lease_candidate(uuid,uuid,bigint,uuid,text) from public,anon,authenticated,service_role;
grant execute on function private.apple_notification_owner_by_token_candidate(uuid),
 private.apple_notification_owner_by_lease_candidate(uuid,uuid,bigint,uuid,text) to veldryn_apple_notification_reader_candidate;
-- Reader is only a snapshot, not entitlement authorization. Settlement
-- independently acquires the shared account gate and rechecks the lease.
