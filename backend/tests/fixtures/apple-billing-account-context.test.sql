\set ON_ERROR_STOP on
-- Disposable local PostgreSQL only. No real Auth, IAP, or Apple requests.
begin;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema private;
create schema auth;
create table auth.users(id uuid primary key,is_anonymous boolean not null);
create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
create table private.account_erasure_write_fence_candidate(account_id uuid primary key,fenced boolean not null);
create table private.apple_account_bindings_candidate(
 account_id uuid primary key references auth.users(id) on delete restrict,
 app_account_token uuid not null unique, unique(account_id,app_account_token));
alter table private.apple_account_bindings_candidate enable row level security;
revoke all on private.apple_account_bindings_candidate from public,anon,authenticated,service_role;
create function private.commerce_entitlements_v1(a uuid)
returns table(vip boolean,vip_plus boolean,supporter boolean)
language sql stable security invoker as $$
 select a='00000000-0000-4000-8000-000000000001'::uuid,
 false,
 a='00000000-0000-4000-8000-000000000001'::uuid
$$;
\i docs/operations/apple-server-context-candidate.sql
insert into auth.users values
 ('00000000-0000-4000-8000-000000000001',false),
 ('00000000-0000-4000-8000-000000000006',true),
 ('00000000-0000-4000-8000-000000000007',false);
insert into auth.sessions values
 ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001',null),
 ('00000000-0000-4000-8000-000000000008','00000000-0000-4000-8000-000000000006',null),
 ('00000000-0000-4000-8000-000000000009','00000000-0000-4000-8000-000000000007',clock_timestamp()-interval '1 day');
insert into private.account_erasure_write_fence_candidate values
 ('00000000-0000-4000-8000-000000000001',false),
 ('00000000-0000-4000-8000-000000000006',false),
 ('00000000-0000-4000-8000-000000000007',false);
do $test$
declare a uuid:='00000000-0000-4000-8000-000000000001';
 s uuid:='00000000-0000-4000-8000-000000000002';
 token uuid; next_token uuid; context record; raised boolean;
begin
 if has_function_privilege('authenticated','private.apple_current_context_candidate(uuid,uuid)','EXECUTE') or
    has_function_privilege('service_role','private.apple_bind_account_candidate(uuid,uuid)','EXECUTE') or
    has_table_privilege('anon','private.apple_account_bindings_candidate','SELECT')
 then raise exception 'PRIVILEGE_LEAK';end if;
 select * into context from private.apple_current_context_candidate(a,s);
 token:=context.app_account_token;
 if token is null or token=a or context.vip is distinct from true or
  context.vip_plus is distinct from false or context.supporter is distinct from true
 then raise exception 'CONTEXT_INVALID';end if;
 next_token:=private.apple_bind_account_candidate(a,s);
 if next_token is distinct from token then raise exception 'TOKEN_ROTATED';end if;
 if (select count(*) from private.apple_account_bindings_candidate where account_id=a)<>1 then raise exception 'DUPLICATE_BINDING';end if;
 for raised in select false loop end loop; -- prove each denial via subtransactions
 raised:=false;
 begin perform private.apple_bind_account_candidate('00000000-0000-4000-8000-000000000006','00000000-0000-4000-8000-000000000008');
 exception when others then raised:=true;end;
 if not raised then raise exception 'GUEST_TOKEN_ISSUED';end if;
 raised:=false;
 begin perform private.apple_bind_account_candidate('00000000-0000-4000-8000-000000000007','00000000-0000-4000-8000-000000000009');
 exception when others then raised:=true;end;
 if not raised then raise exception 'EXPIRED_SESSION_ISSUED';end if;
 raised:=false;
 begin perform private.apple_bind_account_candidate(a,'00000000-0000-4000-8000-000000000009');
 exception when others then raised:=true;end;
 if not raised then raise exception 'FOREIGN_SESSION_ACCEPTED';end if;
 update private.account_erasure_write_fence_candidate set fenced=true where account_id=a;
 raised:=false;
 begin perform private.apple_bind_account_candidate(a,s);
 exception when others then raised:=true;end;
 if not raised then raise exception 'WRITE_FENCE_BYPASSED';end if;
 if (select count(*) from private.apple_account_bindings_candidate)<>1 then raise exception 'UNAUTHORIZED_BINDING';end if;
end $test$;
rollback;
