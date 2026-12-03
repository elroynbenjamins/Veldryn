-- DISPOSABLE CI ONLY. Auth/session and JWT claims are synthetic.
\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create schema private;
create table auth.users(id uuid primary key);
create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('fixture.uid',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',current_setting('fixture.session',true))$$;
\ir ../../supabase/migrations/20261119183000_online_account_deletion_requests_v1.sql
create table private.account_erasure_write_fence_candidate(
 account_id uuid primary key references auth.users(id) on delete cascade,
 fenced boolean not null default false
);
alter table private.account_erasure_write_fence_candidate enable row level security;
revoke all on table private.account_erasure_write_fence_candidate from public,anon,authenticated,service_role;
create function private.assert_account_write_open_candidate(p_account_id uuid)
returns void language plpgsql volatile security definer set search_path='' as $$
declare v_fenced boolean;
begin
 if p_account_id is null or not exists(select 1 from auth.users where id=p_account_id) then raise exception 'ACCOUNT_REQUIRED';end if;
 insert into private.account_erasure_write_fence_candidate(account_id) values(p_account_id) on conflict(account_id) do nothing;
 select fenced into v_fenced from private.account_erasure_write_fence_candidate where account_id=p_account_id for update;
 if not found then raise exception 'ACCOUNT_REQUIRED';end if;
 if v_fenced then raise exception 'ACCOUNT_WRITE_FENCED';end if;
end $$;
revoke all on function private.assert_account_write_open_candidate(uuid) from public,anon,authenticated,service_role;
grant execute on function private.assert_account_write_open_candidate(uuid) to service_role;

\ir ../../../docs/operations/apple-erasure-serialization-gate-candidate.sql
\ir ../../../docs/operations/account-erasure-begin-candidate.sql
insert into auth.users values ('00000000-0000-4000-8000-000000000002'),('00000000-0000-4000-8000-000000000003');
insert into auth.sessions values ('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000002',null),('00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000003',null);
insert into private.online_account_deletion_requests_v1(account_id,request_id,status) values
 ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000022','pending_review'),
 ('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000023','cancelled');
insert into private.account_erasure_approval_candidate(approval_id,account_id,request_id,session_id,verified_at,expires_at) values
 ('00000000-0000-4000-8000-000000000032','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000022','00000000-0000-4000-8000-000000000012',now()-interval '1 second',now()+interval '2 minutes'),
 ('00000000-0000-4000-8000-000000000033','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000023','00000000-0000-4000-8000-000000000013',now()-interval '1 second',now()+interval '2 minutes'),
 ('00000000-0000-4000-8000-000000000034','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000022','00000000-0000-4000-8000-000000000013',now()-interval '1 second',now()+interval '2 minutes'),
 ('00000000-0000-4000-8000-000000000035','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000022','00000000-0000-4000-8000-000000000012',now()-interval '2 minutes',now()-interval '1 minute');
do $$
declare a uuid:='00000000-0000-4000-8000-000000000002'; b uuid:='00000000-0000-4000-8000-000000000003';
 r uuid:='00000000-0000-4000-8000-000000000022'; r2 uuid:='00000000-0000-4000-8000-000000000023';
 p uuid:='00000000-0000-4000-8000-000000000032'; j jsonb;
begin
 begin perform private.begin_account_erasure_candidate(b,r2,'00000000-0000-4000-8000-000000000033');raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'REQUEST_NOT_PENDING' then raise;end if;end;
 begin perform private.begin_account_erasure_candidate(a,r2,p);raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'REQUEST_CHANGED' then raise;end if;end;
 begin perform private.begin_account_erasure_candidate(a,r,'00000000-0000-4000-8000-000000000034');raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'ACTIVE_SESSION_REQUIRED' then raise;end if;end;
 begin perform private.begin_account_erasure_candidate(a,r,'00000000-0000-4000-8000-000000000035');raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'APPROVAL_REQUIRED' then raise;end if;end;
 if exists(select 1 from private.account_erasure_write_fence_candidate)
  or exists(select 1 from private.account_erasure_jobs_candidate)
  or exists(select 1 from private.account_erasure_serial_gate_candidate)
 then raise exception 'failed approval mutated state';end if;
 j:=private.begin_account_erasure_candidate(a,r,p);
 if j->>'state'<>'blocked' or (j->>'stepIndex')::int<>0 or (j->>'replayed')::boolean then raise exception 'unsafe initial state';end if;
 j:=private.begin_account_erasure_candidate(a,r,p);
 if not (j->>'replayed')::boolean or (select count(*) from private.account_erasure_jobs_candidate)<>1 then raise exception 'duplicate job';end if;
 if not exists(select 1 from private.account_erasure_serial_gate_candidate
   where account_id=a and lock_slot=0)
 then raise exception 'ERASURE_SERIAL_GATE_NOT_DURABLE';end if;
 if not exists(select 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced)
 or not exists(select 1 from private.online_account_deletion_requests_v1 where account_id=a and status='reviewing')
 or not exists(select 1 from private.account_erasure_approval_candidate where approval_id=p and consumed_at is not null)
 then raise exception 'atomic transition missing';end if;
 begin perform private.assert_account_write_open_candidate(a);raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'ACCOUNT_WRITE_FENCED' then raise;end if;end;
 if exists(select 1 from private.account_erasure_write_fence_candidate where account_id=b)
  or exists(select 1 from private.account_erasure_serial_gate_candidate where account_id=b)
 then raise exception 'unrelated account changed';end if;
end $$;
-- The real linked Apple-lock role sees the committed erasure fence and
-- cannot settle from an old session or a receipt after deletion has begun.
set role veldryn_apple_settlement_lock_candidate;
do $apple$
declare denied boolean:=false;
begin
 begin
  perform private.apple_settlement_account_guard_candidate(
   '00000000-0000-4000-8000-000000000002');
 exception when raise_exception then
  if sqlerrm<>'APPLE_ACCOUNT_FENCED' then raise;end if;
  denied:=true;
 end;
 if not denied then raise exception 'APPLE_SETTLED_AFTER_ERASURE_FENCE';end if;
end $apple$;
reset role;
select set_config('fixture.uid','00000000-0000-4000-8000-000000000002',false);
select set_config('fixture.session','00000000-0000-4000-8000-000000000012',false);
set role authenticated;
do $$declare j jsonb;begin
 j:=public.cancel_online_account_deletion_request_v1('00000000-0000-4000-8000-000000000002','KEEP ACCOUNT');
 if j->>'status'<>'reviewing' then raise exception 'late cancellation won';end if;
end $$;
reset role;
do $$
begin
 if has_function_privilege('authenticated','private.account_erasure_serial_gate_begin_candidate(uuid)','execute')
  or has_function_privilege('service_role','private.account_erasure_serial_gate_begin_candidate(uuid)','execute')
  or has_function_privilege('veldryn_apple_settlement_lock_candidate','private.account_erasure_serial_gate_begin_candidate(uuid)','execute')
 then raise exception 'ERASURE_GATE_EXPOSED';end if;
 if has_function_privilege('authenticated','private.begin_account_erasure_candidate(uuid,uuid,uuid)','execute')
 or has_function_privilege('service_role','private.begin_account_erasure_candidate(uuid,uuid,uuid)','execute')
 or has_table_privilege('service_role','private.account_erasure_approval_candidate','insert')
 or has_table_privilege('authenticated','private.account_erasure_jobs_candidate','update')
 or not (select relrowsecurity from pg_class where oid='private.account_erasure_jobs_candidate'::regclass)
 then raise exception 'UNSAFE_GRANTS';end if;
 begin
 perform private.begin_account_erasure_candidate('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000021');
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'ACCOUNT_REQUIRED' then raise;end if;end;
end $$;
