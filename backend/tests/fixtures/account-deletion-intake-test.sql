-- Disposable PostgreSQL CI ONLY. Never execute against a Supabase project.
\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema private;
grant usage on schema public, private, auth to anon,authenticated,service_role;
-- Exercise explicit revocation even when the owner has permissive defaults.
alter default privileges in schema private grant all on tables to service_role;
alter default privileges in schema public grant execute on functions to service_role;
alter default privileges in schema private grant execute on functions to service_role;
create table auth.users(id uuid primary key,is_anonymous boolean not null);
create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
-- Test doubles for PostgREST-supplied JWT claims. They are NOT token verification.
create function auth.jwt() returns jsonb language sql stable as $$
 select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$
 select nullif(auth.jwt()->>'sub','')::uuid
$$;
\ir ../../supabase/migrations/20261119183000_online_account_deletion_requests_v1.sql

insert into auth.users values
 ('00000000-0000-4000-8000-000000000001',false),
 ('00000000-0000-4000-8000-000000000002',true);
insert into auth.sessions values
 ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000001',null),
 ('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000002',now()+interval '1 hour'),
 ('00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000001',now()-interval '1 second');

do $$
begin
 if not (select relrowsecurity from pg_class where oid='private.online_account_deletion_requests_v1'::regclass) then raise exception 'missing RLS';end if;
 if has_table_privilege('authenticated','private.online_account_deletion_requests_v1','SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('anon','private.online_account_deletion_requests_v1','SELECT,INSERT,UPDATE,DELETE') then raise exception 'client table grant';end if;
 if has_table_privilege('service_role','private.online_account_deletion_requests_v1','INSERT,UPDATE,DELETE,TRUNCATE') or not has_table_privilege('service_role','private.online_account_deletion_requests_v1','SELECT') then raise exception 'service privileges';end if;
 if has_function_privilege('authenticated','private.online_account_deletion_request_guard_v1()','EXECUTE') or has_function_privilege('service_role','private.online_account_deletion_request_guard_v1()','EXECUTE') or has_function_privilege('anon','private.online_account_deletion_request_guard_v1()','EXECUTE') then raise exception 'exposed guard';end if;
 if has_function_privilege('anon','public.submit_online_account_deletion_request_v1(uuid,text,uuid)','EXECUTE') or has_function_privilege('service_role','public.submit_online_account_deletion_request_v1(uuid,text,uuid)','EXECUTE') then raise exception 'exposed RPC';end if;
end $$;

set role authenticated;
select set_config('request.jwt.claims','{}',false);
do $$
begin
 perform public.online_account_deletion_request_status_v1('00000000-0000-4000-8000-000000000001');
 raise exception 'expected auth rejection';
exception when others then if sqlerrm<>'AUTH_REQUIRED' then raise;end if;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","session_id":"00000000-0000-4000-8000-000000000013"}',false);
do $$
begin
 perform public.online_account_deletion_request_status_v1('00000000-0000-4000-8000-000000000001');
 raise exception 'expected expired session rejection';
exception when others then if sqlerrm<>'ACTIVE_SESSION_REQUIRED' then raise;end if;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","session_id":"00000000-0000-4000-8000-000000000012"}',false);
do $$
begin
 perform public.online_account_deletion_request_status_v1('00000000-0000-4000-8000-000000000001');
 raise exception 'expected cross-session rejection';
exception when others then if sqlerrm<>'ACTIVE_SESSION_REQUIRED' then raise;end if;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","session_id":"00000000-0000-4000-8000-000000000011"}',false);
do $$
declare a jsonb;b jsonb;
begin
 begin
  perform public.submit_online_account_deletion_request_v1('00000000-0000-4000-8000-000000000002','DELETE ACCOUNT','00000000-0000-4000-8000-000000000021');
  raise exception 'expected cross-account rejection';
 exception when others then if sqlerrm<>'ACCOUNT_CHANGED' then raise;end if;end;
 begin
  perform public.submit_online_account_deletion_request_v1('00000000-0000-4000-8000-000000000001','delete account','00000000-0000-4000-8000-000000000021');
  raise exception 'expected confirmation rejection';
 exception when others then if sqlerrm<>'INVALID_DELETION_CONFIRMATION' then raise;end if;end;
 a:=public.submit_online_account_deletion_request_v1('00000000-0000-4000-8000-000000000001','DELETE ACCOUNT','00000000-0000-4000-8000-000000000021');
 b:=public.submit_online_account_deletion_request_v1('00000000-0000-4000-8000-000000000001','DELETE ACCOUNT','00000000-0000-4000-8000-000000000022');
 if a is distinct from b or a->>'status' is distinct from 'pending_review' or a->>'erasureCompleted' is distinct from 'false' then raise exception 'idempotency or receipt failure';end if;
 b:=public.cancel_online_account_deletion_request_v1('00000000-0000-4000-8000-000000000001','KEEP ACCOUNT');
 if b->>'status' is distinct from 'cancelled' then raise exception 'cancel failed';end if;
 b:=public.submit_online_account_deletion_request_v1('00000000-0000-4000-8000-000000000001','DELETE ACCOUNT','00000000-0000-4000-8000-000000000022');
 if b->>'requestId' is distinct from '00000000-0000-4000-8000-000000000022' then raise exception 'reopen failed';end if;
end $$;
reset role;
update private.online_account_deletion_requests_v1 set status='reviewing' where account_id='00000000-0000-4000-8000-000000000001';
set role authenticated;
do $$
declare a jsonb;b jsonb;
begin
 a:=public.cancel_online_account_deletion_request_v1('00000000-0000-4000-8000-000000000001','KEEP ACCOUNT');
 b:=public.online_account_deletion_request_status_v1('00000000-0000-4000-8000-000000000001');
 if a is distinct from b or a->>'status' is distinct from 'reviewing' or a->>'requestId' is null or a->>'requestedAtMs' is null then raise exception 'review cancellation receipt';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","session_id":"00000000-0000-4000-8000-000000000012"}',false);
do $$
declare a jsonb;
begin
 a:=public.submit_online_account_deletion_request_v1('00000000-0000-4000-8000-000000000002','DELETE ACCOUNT','00000000-0000-4000-8000-000000000023');
 if a->>'status' is distinct from 'pending_review' or a->>'erasureCompleted' is distinct from 'false' then raise exception 'guest request failed';end if;
end $$;
reset role;
delete from auth.sessions where id='00000000-0000-4000-8000-000000000012';
set role authenticated;
do $$
begin
 perform public.online_account_deletion_request_status_v1('00000000-0000-4000-8000-000000000002');
 raise exception 'expected revoked session rejection';
exception when others then if sqlerrm<>'ACTIVE_SESSION_REQUIRED' then raise;end if;
end $$;
reset role;
do $$
begin
 if (select count(*) from auth.users)<>2 or (select count(*) from private.online_account_deletion_requests_v1)<>2 then raise exception 'unexpected erasure or request count';end if;
end $$;
select 'PASS isolated deletion intake ownership, session expiry/revocation, grants, guest, replay, cancel/reopen, review receipt, no user erasure';
