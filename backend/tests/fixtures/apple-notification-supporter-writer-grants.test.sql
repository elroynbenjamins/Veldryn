\set ON_ERROR_STOP on
-- Disposable PostgreSQL managed-Auth ownership simulation. No real Auth users, Apple network, payments.
begin;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
-- Reproduce the actual managed boundary: migration actor can read and
-- lock Auth rows and create private objects, but does NOT own Auth,
-- cannot grant Auth schema USAGE or UPDATE and is not superuser.
create role veldryn_ci_auth_owner nologin noinherit nosuperuser;
create role veldryn_ci_migration_actor nologin noinherit nosuperuser nocreatedb createrole bypassrls;
create schema auth authorization veldryn_ci_auth_owner;
create schema private authorization veldryn_ci_migration_actor;
set local role veldryn_ci_auth_owner;
create table auth.users(id uuid primary key,is_anonymous boolean not null);
create table auth.sessions(id uuid primary key,user_id uuid not null,not_after timestamptz);
alter table auth.users enable row level security;
alter table auth.sessions enable row level security;
grant usage on schema auth to veldryn_ci_migration_actor;
grant select,references on auth.users to veldryn_ci_migration_actor;
grant select,update on auth.sessions to veldryn_ci_migration_actor;
reset role;
set local role veldryn_ci_migration_actor;
set local createrole_self_grant='';
do $managed_install$
begin
 if (select rolsuper from pg_roles where rolname=current_user)
  or pg_has_role(current_user,'veldryn_ci_auth_owner','MEMBER')
  or has_schema_privilege(current_user,'auth','USAGE WITH GRANT OPTION')
  or has_column_privilege(current_user,'auth.sessions','id','UPDATE WITH GRANT OPTION')
  or not has_column_privilege(current_user,'auth.sessions','id','UPDATE')
 then raise exception 'INVALID_MANAGED_MIGRATION_SIMULATION';end if;
end $managed_install$;
create table private.account_erasure_write_fence_candidate(account_id uuid primary key,fenced boolean not null default false);
-- Synthetic intake table with the reviewed migration's exact columns and
-- constraints; no production migration copied or applied in this fixture.
create table private.online_account_deletion_requests_v1 (
 account_id uuid primary key references auth.users(id) on delete cascade,
 request_id uuid not null,
 status text not null default 'pending_review'
 check(status in ('pending_review','cancelled','reviewing','erasure_blocked')),
 policy_version text not null default 'deletion-request-v1',
 requested_at timestamptz not null default pg_catalog.transaction_timestamp(),
 updated_at timestamptz not null default pg_catalog.transaction_timestamp()
);
alter table private.online_account_deletion_requests_v1 enable row level security;
\i docs/operations/apple-erasure-serialization-gate-candidate.sql
\i docs/operations/apple-managed-auth-bridge-candidate.sql
\i docs/operations/account-erasure-begin-candidate.sql
create table private.account_commerce_entitlements_v1(
 account_id uuid primary key,vip boolean default false,vip_plus boolean default false,
 supporter_active boolean default false,supporter_expires_at timestamptz
);
create table private.commerce_promo_entitlements_v1(
 account_id uuid primary key,vip boolean default false,vip_plus boolean default false,
 supporter_lifetime boolean default false,supporter_expires_at timestamptz
);
create table private.apple_commerce_projection_candidate(
 account_id uuid primary key references auth.users(id) on delete restrict,
 vip boolean not null default false,vip_plus boolean not null default false,
 supporter_expires_at timestamptz,updated_at timestamptz not null default clock_timestamp()
);
create or replace function private.commerce_entitlements_v1(p_account_id uuid)
returns table(vip boolean,vip_plus boolean,supporter boolean)
language sql stable security definer set search_path='' as $function$
 select
   coalesce(e.vip,false) or coalesce(e.vip_plus,false) or coalesce(p.vip,false) or coalesce(p.vip_plus,false)
     or coalesce(a.vip,false) or coalesce(a.vip_plus,false),
   coalesce(e.vip_plus,false) or coalesce(p.vip_plus,false) or coalesce(a.vip_plus,false),
   (coalesce(e.supporter_active,false) and (e.supporter_expires_at is null or e.supporter_expires_at>now()))
     or coalesce(p.supporter_lifetime,false) or coalesce(p.supporter_expires_at>now(),false)
     or coalesce(a.supporter_expires_at>now(),false)
 from (select 1) seed
 left join private.account_commerce_entitlements_v1 e on e.account_id=p_account_id
 left join private.commerce_promo_entitlements_v1 p on p.account_id=p_account_id
 left join private.apple_commerce_projection_candidate a on a.account_id=p_account_id;
$function$;

create table private.supporter_badge_progress_v2(
 account_id uuid primary key,
 verified_since timestamptz,
 coverage_until timestamptz,
 last_verified_at timestamptz,
 credited_seconds numeric(20,3) not null default 0,
 last_checkpoint_at timestamptz not null default now(),
 accruing boolean not null default false
);
\i docs/operations/apple-permanent-settlement-candidate.sql
\i docs/operations/apple-subscription-settlement-candidate.sql
-- The complete actual badge coverage + checkpoint functions, intentionally
-- excludes player_badges_v1, which requires unrelated user-facing tables.
\i backend/tests/fixtures/apple-supporter-badge-functions-only.sql
revoke execute on function private.refresh_supporter_badge_progress_v2(uuid) from public,anon,authenticated;
grant execute on function private.refresh_supporter_badge_progress_v2(uuid) to service_role;
\i docs/operations/apple-notification-inbox-candidate.sql
\i docs/operations/apple-notification-worker-candidate.sql
\i docs/operations/apple-notification-supporter-atomic-candidate.sql
\i docs/operations/apple-notification-permanent-atomic-candidate.sql
\i docs/operations/apple-notification-permanent-writer-grants-candidate.sql
\i docs/operations/apple-notification-supporter-writer-grants-candidate.sql
\i docs/operations/apple-notification-queue-grants-candidate.sql
\i docs/operations/apple-notification-receipt-recovery-candidate.sql
\i docs/operations/apple-notification-recovery-grants-candidate.sql
\i docs/operations/apple-notification-ingress-reader-grants-candidate.sql
\i docs/operations/apple-notification-executor-preflight-candidate.sql
\i docs/operations/apple-interactive-writer-grants-candidate.sql
\i docs/operations/apple-server-context-candidate.sql
\i docs/operations/apple-server-context-grants-candidate.sql
-- All candidate DDL above ran as the managed non-superuser actor.
-- The CI harness now returns to its superuser solely to seed synthetic data
-- and switch between the actual restricted roles for the regression.
reset role;

insert into auth.users values ('00000000-0000-4000-8000-000000000001',false),
 ('00000000-0000-4000-8000-000000000002',true);
insert into private.account_erasure_write_fence_candidate values
 ('00000000-0000-4000-8000-000000000001',false),
 ('00000000-0000-4000-8000-000000000002',false);
insert into private.account_erasure_serial_gate_candidate(account_id)
 values('00000000-0000-4000-8000-000000000001');
insert into private.apple_account_bindings_candidate values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003');
insert into private.account_commerce_entitlements_v1(
 account_id,supporter_active,supporter_expires_at,vip)
 values('00000000-0000-4000-8000-000000000001',false,null,true);
insert into private.commerce_promo_entitlements_v1(
 account_id,supporter_lifetime,vip_plus)
 values('00000000-0000-4000-8000-000000000001',false,true);
insert into private.apple_commerce_projection_candidate(
 account_id,vip,vip_plus) values('00000000-0000-4000-8000-000000000001',true,false);

-- All newly installed Apple roles are independent of managed Auth.
do $managed_auth$
declare r record;
begin
 for r in select rolname from pg_roles where rolname like 'veldryn_apple_%' loop
  if has_schema_privilege(r.rolname,'auth','USAGE')
   or has_any_column_privilege(r.rolname,'auth.users','SELECT')
   or has_any_column_privilege(r.rolname,'auth.users','UPDATE')
   or has_any_column_privilege(r.rolname,'auth.sessions','SELECT')
   or has_any_column_privilege(r.rolname,'auth.sessions','UPDATE')
  then raise exception 'APPLE_ROLE_HAS_MANAGED_AUTH_ACCESS: %',r.rolname;end if;
  if r.rolname not like '%_owner_candidate' and (
   has_function_privilege(r.rolname,'private.apple_auth_linked_candidate(uuid)','EXECUTE') or
   has_function_privilege(r.rolname,'private.apple_auth_lock_session_candidate(uuid,uuid)','EXECUTE'))
  then raise exception 'APPLE_GATEWAY_HAS_RAW_AUTH_HELPER: %',r.rolname;end if;
 end loop;
 if not has_function_privilege('service_role','private.refresh_supporter_badge_progress_v2(uuid)','EXECUTE')
 then raise exception 'EXISTING_BADGE_SERVICE_ACL_LOST';end if;
end $managed_auth$;

-- Both writer principals coexist; prove actual gateway and owner isolation.
do $permissions$
declare
 g text:='veldryn_apple_supporter_writer_candidate';
 o text:='veldryn_apple_supporter_writer_owner_candidate';
 l text:='veldryn_apple_supporter_writer_login';
 p text:='veldryn_apple_permanent_writer_candidate';
 f text:='private.apple_notification_commit_supporter_candidate(uuid,bigint,uuid,text,text,text,bigint,bigint,bigint,bigint,bigint,integer,bigint,boolean,boolean,bigint,text)';
 pf text:='private.apple_notification_commit_permanent_candidate(uuid,bigint,uuid,text,text,text,bigint,bigint,bigint,text)';
 denied boolean;
begin
 if has_function_privilege('veldryn_apple_notification_queue_candidate',f,'EXECUTE')
  or has_function_privilege('veldryn_apple_notification_queue_candidate',pf,'EXECUTE')
  or has_any_column_privilege('veldryn_apple_notification_queue_owner_candidate','private.apple_transactions_candidate','INSERT')
  or has_any_column_privilege('veldryn_apple_notification_queue_owner_candidate','private.apple_commerce_projection_candidate','UPDATE')
  or has_any_column_privilege('veldryn_apple_notification_queue_owner_candidate','private.account_erasure_write_fence_candidate','UPDATE')
  or has_function_privilege(g,'private.apple_notification_queue_claim_candidate(text)','EXECUTE')
  or has_function_privilege(p,'private.apple_notification_queue_finish_candidate(uuid,bigint,uuid,text,uuid,boolean,text)','EXECUTE')
 then raise exception 'QUEUE_SETTLEMENT_PRIVILEGE_CROSSOVER';end if;
 if has_function_privilege('veldryn_apple_notification_recovery_candidate',f,'EXECUTE')
  or has_function_privilege('veldryn_apple_notification_recovery_candidate',pf,'EXECUTE')
  or has_function_privilege('veldryn_apple_notification_queue_candidate','private.apple_notification_recover_receipt_candidate(uuid)','EXECUTE')
  or has_function_privilege(g,'private.apple_notification_recover_receipt_candidate(uuid)','EXECUTE')
  or has_function_privilege(p,'private.apple_notification_recover_receipt_candidate(uuid)','EXECUTE')
  or has_function_privilege('veldryn_apple_notification_recovery_candidate','private.apple_notification_queue_claim_candidate(text)','EXECUTE')
  or has_function_privilege('veldryn_apple_notification_recovery_owner_candidate','private.refresh_supporter_badge_progress_v2(uuid)','EXECUTE')
  or has_any_column_privilege('veldryn_apple_notification_recovery_owner_candidate','private.apple_commerce_projection_candidate','UPDATE')
  or has_any_column_privilege('veldryn_apple_notification_recovery_owner_candidate','private.supporter_badge_progress_v2','UPDATE')
 then raise exception 'RECOVERY_SETTLEMENT_PRIVILEGE_CROSSOVER';end if;
 if not has_function_privilege(g,f,'EXECUTE')
  or has_function_privilege(l,f,'EXECUTE')
  or has_function_privilege(g,pf,'EXECUTE') or has_function_privilege(p,f,'EXECUTE')
  or pg_has_role(g,o,'MEMBER') or pg_has_role(l,o,'MEMBER')
  or pg_has_role(p,o,'MEMBER')
  or has_schema_privilege(o,'private','CREATE')
  or exists(select 1 from pg_roles where rolname in (g,o,l)
    and (rolcanlogin or rolsuper or rolbypassrls or rolinherit or rolcreaterole or rolcreatedb))
  or not exists(select 1 from pg_proc where oid=f::regprocedure
    and prosecdef and proowner=(select oid from pg_roles where rolname=o))
 then raise exception 'INVALID_SUPPORTER_WRITER_IDENTITY';end if;
 if has_function_privilege(g,'private.apple_record_verified_fact_candidate(uuid,uuid,text,text,text,text,bigint,bigint,bigint,bigint)','EXECUTE')
  or has_function_privilege(g,'private.apple_notification_claim_kind_candidate(text)','EXECUTE')
  or has_function_privilege(g,'private.apple_notification_finish_candidate(uuid,bigint,uuid,text,uuid,boolean,text)','EXECUTE')
  or has_function_privilege(g,'private.refresh_supporter_badge_progress_v2(uuid)','EXECUTE')
  or has_function_privilege(p,'private.refresh_supporter_badge_progress_v2(uuid)','EXECUTE')
  or not has_function_privilege(o,'private.refresh_supporter_badge_progress_v2(uuid)','EXECUTE')
  or has_any_column_privilege(g,'private.apple_transactions_candidate','SELECT')
  or has_any_column_privilege(g,'private.apple_notification_receipts_candidate','INSERT')
  or has_any_column_privilege(g,'private.supporter_badge_progress_v2','UPDATE')
  or has_any_column_privilege(o,'auth.users','UPDATE')
  or has_any_column_privilege(o,'private.account_erasure_write_fence_candidate','UPDATE')
  or has_column_privilege(o,'private.apple_notification_tasks_candidate','state','UPDATE')
  or has_column_privilege(o,'private.apple_account_bindings_candidate','app_account_token','UPDATE')
  or has_column_privilege(o,'private.apple_subscription_requests_candidate','session_id','INSERT')
  or has_column_privilege(o,'private.apple_commerce_projection_candidate','vip','UPDATE')
  or has_column_privilege(o,'private.apple_commerce_projection_candidate','vip_plus','UPDATE')
  or has_any_column_privilege(o,'private.account_commerce_entitlements_v1','UPDATE')
  or has_any_column_privilege(o,'private.commerce_promo_entitlements_v1','UPDATE')
 then raise exception 'SUPPORTER_WRITER_PRIVILEGE_ESCAPE';end if;
 execute 'set local role veldryn_apple_supporter_writer_candidate';
 denied:=false;
 begin
  perform private.refresh_supporter_badge_progress_v2('00000000-0000-4000-8000-000000000001');
 exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'GATEWAY_DIRECT_BADGE_ACCESS';end if;
 denied:=false;
 begin
  update private.account_erasure_write_fence_candidate set fenced=false;
 exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'GATEWAY_FENCE_ACCESS';end if;
 denied:=false;
 begin
  insert into private.apple_notification_receipts_candidate(notification_id,revision,receipt_id,account_id,original_transaction_id,transaction_id,provider_snapshot_digest)
  values('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',1,'11111111-2222-4333-8444-555555555555',
   '00000000-0000-4000-8000-000000000001','100','200',repeat('a',64));
 exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'GATEWAY_DIRECT_RECEIPT_ACCESS';end if;
 execute 'reset role';
 insert into private.apple_original_chains_candidate(original_transaction_id,account_id,app_account_token,product_id)
 values('7001','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','vip');
 insert into private.apple_transactions_candidate(transaction_id,original_transaction_id,account_id,app_account_token,product_id,purchase_ms,signed_ms)
 values('7002','7001','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','vip',1,2);
 execute 'set local role veldryn_apple_supporter_writer_owner_candidate';
 if exists(select 1 from private.apple_transactions_candidate where product_id='vip')
 then raise exception 'OWNER_CAN_READ_VIP';end if;
 update private.apple_transactions_candidate set signed_ms=3 where transaction_id='7002';
 if found then raise exception 'OWNER_CAN_UPDATE_VIP';end if;
 denied:=false;
 begin
  insert into private.apple_original_chains_candidate(original_transaction_id,account_id,app_account_token,product_id)
  values('7003','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','vipplus');
 exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'OWNER_CAN_INSERT_VIPPLUS';end if;
 execute 'reset role';
 delete from private.apple_transactions_candidate where transaction_id='7002';
 delete from private.apple_original_chains_candidate where original_transaction_id='7001';
end $permissions$;

do $checks$
declare
 a uuid:='00000000-0000-4000-8000-000000000001';
 active_id uuid:='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
 renewal_id uuid:='bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';
 grace_id uuid:='cccccccc-dddd-4eee-8fff-aaaaaaaaaaaa';
 refund_id uuid:='dddddddd-eeee-4fff-8fff-aaaaaaaaaaaa';
 fenced_id uuid:='eeeeeeee-ffff-4aaa-8bbb-cccccccccccc';
 device_session uuid:='ffffffff-1111-4222-8333-444444444444';
 claim jsonb;proof jsonb;receipt uuid;
 denied boolean;
 now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 purchase_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint-3600000;
 signed_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint-3500000;
 renew_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint-3400000;
 observed_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint-2000;
 active_expires bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint+3600000;
 v_badge private.supporter_badge_progress_v2%rowtype;
 pre_erasure_commerce jsonb;
 interactive_q bigint;
 interactive_observed timestamptz;
begin
 if has_function_privilege('veldryn_apple_settlement_lock_candidate',
  'private.apple_notification_commit_supporter_candidate(uuid,bigint,uuid,text,text,text,bigint,bigint,bigint,bigint,bigint,integer,bigint,boolean,boolean,bigint,text)',
  'EXECUTE') or
   has_table_privilege('veldryn_apple_settlement_lock_candidate',
     'private.apple_subscription_requests_candidate','INSERT') or
   has_table_privilege('veldryn_apple_settlement_lock_candidate',
     'private.apple_notification_receipts_candidate','INSERT')
 then raise exception 'LOCK_ROLE_IS_A_SUPPORTER_WRITER';end if;
 if has_function_privilege('authenticated',
  'private.apple_notification_commit_supporter_candidate(uuid,bigint,uuid,text,text,text,bigint,bigint,bigint,bigint,bigint,integer,bigint,boolean,boolean,bigint,text)',
  'EXECUTE') or has_function_privilege('service_role',
  'private.apple_notification_commit_supporter_candidate(uuid,bigint,uuid,text,text,text,bigint,bigint,bigint,bigint,bigint,integer,bigint,boolean,boolean,bigint,text)',
  'EXECUTE') then raise exception 'PUBLIC_SUPPORTER_WRITER_ACCESS';end if;
 -- Separate interactive gateway identities are limited to their own product
 -- and cannot call notification, ledger, receipt or erasure primitives.
 declare
  pgw text:='veldryn_apple_interactive_permanent_candidate';
  sgw text:='veldryn_apple_interactive_supporter_candidate';
  po text:='veldryn_apple_interactive_permanent_owner_candidate';
  so text:='veldryn_apple_interactive_supporter_owner_candidate';
  pf text:='private.apple_commit_permanent_settlement_candidate(uuid,uuid,uuid,text,text,text,text,bigint,bigint,bigint)';
  sf text:='private.apple_commit_subscription_candidate(uuid,uuid,uuid,text,bigint,text,bigint,bigint,bigint,bigint,bigint,integer,bigint,boolean,boolean,timestamptz)';
  af text:='private.apple_allocate_subscription_request_candidate(uuid,uuid,uuid,text)';
  session_id uuid:='00000000-0000-4000-8000-000000000075';
  q bigint; result jsonb;
 begin
  if not has_function_privilege(pgw,pf,'EXECUTE')
   or not has_function_privilege(sgw,sf,'EXECUTE') or not has_function_privilege(sgw,af,'EXECUTE')
   or has_function_privilege(pgw,sf,'EXECUTE') or has_function_privilege(pgw,af,'EXECUTE')
   or has_function_privilege(sgw,pf,'EXECUTE')
   or has_function_privilege('veldryn_apple_permanent_writer_candidate',pf,'EXECUTE')
   or has_function_privilege('veldryn_apple_supporter_writer_candidate',sf,'EXECUTE')
   or pg_has_role(pgw,po,'MEMBER') or pg_has_role(sgw,so,'MEMBER')
   or pg_has_role('veldryn_apple_interactive_permanent_login',po,'MEMBER')
   or pg_has_role('veldryn_apple_interactive_supporter_login',so,'MEMBER')
   or exists(select 1 from pg_roles where rolname in
     (pgw,sgw,po,so,'veldryn_apple_interactive_permanent_login','veldryn_apple_interactive_supporter_login')
     and (rolcanlogin or rolsuper or rolbypassrls or rolinherit or rolcreaterole or rolcreatedb))
   or has_function_privilege(pgw,'private.apple_notification_commit_permanent_candidate(uuid,bigint,uuid,text,text,text,bigint,bigint,bigint,text)','EXECUTE')
   or has_function_privilege(sgw,'private.apple_notification_commit_supporter_candidate(uuid,bigint,uuid,text,text,text,bigint,bigint,bigint,bigint,bigint,integer,bigint,boolean,boolean,bigint,text)','EXECUTE')
   or has_function_privilege('veldryn_apple_interactive_permanent_login',pf,'EXECUTE')
   or has_function_privilege('veldryn_apple_interactive_supporter_login',sf,'EXECUTE')
   or has_any_column_privilege(pgw,'auth.sessions','SELECT')
   or has_any_column_privilege(sgw,'private.apple_transactions_candidate','INSERT')
   or has_any_column_privilege(po,'private.apple_notification_receipts_candidate','INSERT')
   or has_any_column_privilege(so,'private.apple_notification_tasks_candidate','UPDATE')
   or has_any_column_privilege(so,'private.account_erasure_write_fence_candidate','UPDATE')
   or has_column_privilege(so,'private.apple_subscription_requests_candidate','notification_id','INSERT')
   or has_column_privilege(po,'auth.sessions','not_after','UPDATE')
   or has_schema_privilege(po,'private','CREATE') or has_schema_privilege(so,'private','CREATE')
  then raise exception 'INTERACTIVE_PRIVILEGE_CROSSOVER';end if;
  -- Roll back positive effects before the original notification regression.
  begin
   insert into auth.sessions values(session_id,a,null);
   execute 'set local role veldryn_apple_interactive_permanent_owner_candidate';
   denied:=false;
   begin
    update auth.sessions set id=id where id=session_id;
   exception when insufficient_privilege then denied:=true;end;
   if not denied then raise exception 'INTERACTIVE_OWNER_CAN_UPDATE_SESSION';end if;
   execute 'reset role';
   execute 'set local role veldryn_apple_interactive_permanent_candidate';
   result:=private.apple_commit_permanent_settlement_candidate(a,session_id,
    '00000000-0000-4000-8000-000000000003','Sandbox','vipplus','7501','7501',purchase_ms,signed_ms,null);
   if result->>'disposition' is distinct from 'delivered'
   then raise exception 'RESTRICTED_PERMANENT_NOT_DELIVERED';end if;
   execute 'reset role';
   execute 'set local role veldryn_apple_interactive_supporter_candidate';
   q:=private.apple_allocate_subscription_request_candidate(a,session_id,
    '00000000-0000-4000-8000-000000000003','7502');
   result:=private.apple_commit_subscription_candidate(a,session_id,
    '00000000-0000-4000-8000-000000000003','7502',q,'7502',
    purchase_ms,signed_ms,active_expires,null,renew_ms,1,null,false,true,clock_timestamp());
   if result->>'disposition' is distinct from 'delivered'
   then raise exception 'RESTRICTED_SUPPORTER_NOT_DELIVERED';end if;
   execute 'reset role';
   execute 'set local role veldryn_apple_interactive_supporter_owner_candidate';
   if exists(select 1 from private.apple_transactions_candidate where transaction_id='7501')
   then raise exception 'INTERACTIVE_SUPPORTER_READ_PERMANENT';end if;
   update private.apple_transactions_candidate set signed_ms=apple_transactions_candidate.signed_ms+1 where transaction_id='7501';
   if found then raise exception 'INTERACTIVE_SUPPORTER_CHANGED_PERMANENT';end if;
   execute 'reset role';
   execute 'set local role veldryn_apple_interactive_permanent_owner_candidate';
   if exists(select 1 from private.apple_transactions_candidate where transaction_id='7502')
   then raise exception 'INTERACTIVE_PERMANENT_READ_SUPPORTER';end if;
   update private.apple_transactions_candidate set signed_ms=apple_transactions_candidate.signed_ms+1 where transaction_id='7502';
   if found then raise exception 'INTERACTIVE_PERMANENT_CHANGED_SUPPORTER';end if;
   execute 'reset role';
   if not exists(select 1 from private.apple_transactions_candidate where transaction_id='7501')
    or not exists(select 1 from private.apple_transactions_candidate where transaction_id='7502')
    or exists(select 1 from private.apple_notification_receipts_candidate)
   then raise exception 'INTERACTIVE_EFFECT_INVALID';end if;
   raise exception 'ROLLBACK_INTERACTIVE_TEST';
  exception when raise_exception then
   if sqlerrm<>'ROLLBACK_INTERACTIVE_TEST' then raise;end if;
  end;
 end;
 -- Context can read the existing immutable binding and combined sources,
 -- but cannot call either checkout or notification settlement.
 declare
  g text:='veldryn_apple_context_candidate';
  o text:='veldryn_apple_context_owner_candidate';
  context_row record;
  ctx_session uuid:='00000000-0000-4000-8000-000000000076';
 begin
  if has_function_privilege(g,'private.apple_commit_permanent_settlement_candidate(uuid,uuid,uuid,text,text,text,text,bigint,bigint,bigint)','EXECUTE')
   or has_function_privilege(g,'private.apple_notification_queue_claim_candidate(text)','EXECUTE')
   or has_any_column_privilege(o,'private.apple_transactions_candidate','INSERT')
   or has_any_column_privilege(o,'private.apple_commerce_projection_candidate','UPDATE')
   or has_any_column_privilege(o,'private.apple_notification_receipts_candidate','INSERT')
   or has_function_privilege('veldryn_apple_interactive_permanent_candidate','private.apple_current_context_candidate(uuid,uuid)','EXECUTE')
  then raise exception 'CONTEXT_COMMERCE_PRIVILEGE_CROSSOVER';end if;
  insert into auth.sessions values(ctx_session,a,null);
  execute 'set local role veldryn_apple_context_candidate';
  select * into context_row from private.apple_current_context_candidate(a,ctx_session);
  execute 'reset role';
  if context_row.app_account_token is distinct from '00000000-0000-4000-8000-000000000003'::uuid
   or context_row.vip is distinct from true or context_row.vip_plus is distinct from true
  then raise exception 'CONTEXT_SOURCE_UNION_INVALID';end if;
 end;
 -- The original interactive schema still allows a REAL user-session request
 -- and the new check constraint forbids forged dual-source and source-less rows.
 insert into auth.sessions values(device_session,a,null);
 insert into private.apple_subscription_requests_candidate(
  account_id,app_account_token,original_transaction_id,session_id)
 values(a,'00000000-0000-4000-8000-000000000003','9001',device_session);
 denied:=false;
 begin
  insert into private.apple_subscription_requests_candidate(
   account_id,app_account_token,original_transaction_id,session_id,notification_id)
  values(a,'00000000-0000-4000-8000-000000000003','9001',session_id,active_id);
 exception when others then denied:=true;end;
 if not denied then raise exception 'FABRICATED_SESSION_ORIGIN';end if;

 perform private.apple_accept_notification_candidate(
  active_id,repeat('a',64),now_ms-5000,'SUBSCRIBED',
  'reconcile_subscription',a,'1001','1002');
 claim:=private.apple_notification_claim_kind_candidate('reconcile_subscription');
 if claim->>'notificationId' is distinct from active_id::text then raise exception 'ACTIVE_CLAIM_WRONG';end if;
 denied:=false;
 begin
  perform private.apple_notification_commit_supporter_candidate(
   active_id,1,'00000000-0000-4000-8000-000000000099',
   '1002','1002','1001',purchase_ms,signed_ms,active_expires,
   null,renew_ms,1,null,false,true,observed_ms,repeat('a',64));
 exception when others then denied:=true;end;
 if not denied then raise exception 'WRONG_LEASE_SETTLED';end if;
 denied:=false;
 begin
  perform private.apple_notification_commit_supporter_candidate(
   active_id,1,(claim->>'leaseToken')::uuid,
   '1002','1002','1001',purchase_ms,signed_ms,active_expires,
   null,renew_ms,4,null,false,true,observed_ms,repeat('a',64));
 exception when others then denied:=true;end;
 if not denied then raise exception 'GRACE_WITHOUT_VERIFIED_COVERAGE';end if;
 if exists(select 1 from private.apple_transactions_candidate) or
    exists(select 1 from private.apple_notification_receipts_candidate)
 then raise exception 'REJECTED_SUPPORTER_CHANGED_LEDGER';end if;

 -- No account gate => no Supporter time, badge or receipt may advance.
 delete from private.account_erasure_serial_gate_candidate where account_id=a;
 denied:=false;
 begin
  perform private.apple_notification_commit_supporter_candidate(
   active_id,1,(claim->>'leaseToken')::uuid,
   '1002','1002','1001',purchase_ms,signed_ms,active_expires,
   null,renew_ms,1,null,false,true,observed_ms,repeat('a',64));
 exception when raise_exception then
  if sqlerrm<>'APPLE_SERIAL_GATE_MISSING' then raise;end if;
  denied:=true;
 end;
 if not denied then raise exception 'MISSING_GATE_SETTLED_SUPPORTER';end if;
 if exists(select 1 from private.apple_transactions_candidate)
 then raise exception 'MISSING_GATE_CHANGED_SUPPORTER_LEDGER';end if;
 insert into private.account_erasure_serial_gate_candidate(account_id) values(a);
 execute 'set local role veldryn_apple_supporter_writer_candidate';
 proof:=private.apple_notification_commit_supporter_candidate(
  active_id,1,(claim->>'leaseToken')::uuid,
  '1002','1002','1001',purchase_ms,signed_ms,active_expires,
  null,renew_ms,1,null,false,true,observed_ms,repeat('a',64));
 execute 'reset role';
 receipt:=(proof->>'receiptId')::uuid;
 if receipt is null or proof->>'productId' is distinct from 'Supporter'
  or proof->>'disposition' is distinct from 'delivered'
 then raise exception 'ACTIVE_RECEIPT_MISSING';end if;
 if (select supporter_expires_at from private.apple_commerce_projection_candidate
   where account_id=a)<=clock_timestamp()+interval '55 minutes'
 then raise exception 'SUPPORTER_NOT_ACTIVATED';end if;
 select * into v_badge from private.supporter_badge_progress_v2 where account_id=a;
 if not found or v_badge.accruing is distinct from true
 then raise exception 'BADGE_ACTIVE_CHECKPOINT_MISSING';end if;
 if exists(select 1 from private.apple_subscription_requests_candidate
  where notification_id=active_id and session_id is not null)
 then raise exception 'FAKE_USER_SESSION_PERSISTED';end if;
 denied:=false;
 begin
  perform private.apple_notification_commit_supporter_candidate(
   active_id,1,(claim->>'leaseToken')::uuid,
   '1002','1002','1001',purchase_ms,signed_ms,active_expires,
   null,renew_ms,1,null,false,true,observed_ms,repeat('a',64));
 exception when others then denied:=true;end;
 if not denied then raise exception 'REPLAY_CREATED_NEW_SUBSCRIPTION_SEQUENCE';end if;
 if private.apple_notification_finish_candidate(active_id,1,
   (claim->>'leaseToken')::uuid,'done',receipt,false,null)<>'done'
 then raise exception 'ACTIVE_NOTIFICATION_NOT_FINISHED';end if;

 -- A valid lease for a different account must not take over a chain
 -- already owned by the first account or allocate a durable receipt.
 insert into auth.users values('00000000-0000-4000-8000-000000000004',false);
 insert into private.account_erasure_write_fence_candidate values
  ('00000000-0000-4000-8000-000000000004',false);
 insert into private.account_erasure_serial_gate_candidate(account_id)
  values('00000000-0000-4000-8000-000000000004');
 insert into private.apple_account_bindings_candidate(account_id,app_account_token)
  values('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000005');
 perform private.apple_accept_notification_candidate(
  '12345678-1234-4234-8234-123456789abc',repeat('9',64),now_ms-4000,'DID_RENEW',
  'reconcile_subscription','00000000-0000-4000-8000-000000000004','1001','1009');
 claim:=private.apple_notification_claim_kind_candidate('reconcile_subscription');
 if claim->>'notificationId' is distinct from '12345678-1234-4234-8234-123456789abc'
 then raise exception 'CROSS_OWNER_CLAIM_WRONG';end if;
 execute 'set local role veldryn_apple_supporter_writer_candidate';
 denied:=false;
 begin
  perform private.apple_notification_commit_supporter_candidate(
   '12345678-1234-4234-8234-123456789abc',1,(claim->>'leaseToken')::uuid,
   '1009','1009','1001',purchase_ms,signed_ms,active_expires,
   null,renew_ms,1,null,false,true,observed_ms,repeat('9',64));
 exception when raise_exception then
  if sqlerrm<>'SUPPORTER_CHAIN_CONFLICT' then raise;end if;
  denied:=true;
 end;
 if not denied then raise exception 'CROSS_ACCOUNT_SUPPORTER_ACCEPTED';end if;
 execute 'reset role';
 if exists(select 1 from private.apple_transactions_candidate where transaction_id='1009')
  or exists(select 1 from private.apple_commerce_projection_candidate where account_id='00000000-0000-4000-8000-000000000004')
  or exists(select 1 from private.supporter_badge_progress_v2 where account_id='00000000-0000-4000-8000-000000000004')
  or exists(select 1 from private.apple_subscription_requests_candidate where notification_id='12345678-1234-4234-8234-123456789abc')
  or exists(select 1 from private.apple_notification_receipts_candidate where notification_id='12345678-1234-4234-8234-123456789abc')
 then raise exception 'CROSS_ACCOUNT_SUPPORTER_WRITE_PERSISTED';end if;
 perform private.apple_notification_finish_candidate(
  '12345678-1234-4234-8234-123456789abc',1,(claim->>'leaseToken')::uuid,
  'review',null,false,'owner_mismatch');

 -- A real device request is allocated before the notification settlement.
 -- It must not be able to overwrite the later authoritative sequence.
 interactive_q:=private.apple_allocate_subscription_request_candidate(a,device_session,
  '00000000-0000-4000-8000-000000000003','1001');
 interactive_observed:=clock_timestamp();
 -- New renewal transaction in the same original chain. Event tx is new;
 -- the status may point to a later signed transaction as well.
 perform private.apple_accept_notification_candidate(
  renewal_id,repeat('b',64),now_ms-4000,'DID_RENEW',
  'reconcile_subscription',a,'1001','1003');
 claim:=private.apple_notification_claim_kind_candidate('reconcile_subscription');
 if claim->>'notificationId' is distinct from renewal_id::text then raise exception 'RENEWAL_CLAIM';end if;
 execute 'set local role veldryn_apple_supporter_writer_candidate';
 proof:=private.apple_notification_commit_supporter_candidate(
  renewal_id,1,(claim->>'leaseToken')::uuid,
  '1003','1005','1001',purchase_ms+60000,signed_ms+60000,
  active_expires+7200000,null,renew_ms+60000,1,null,false,false,
  observed_ms+1000,repeat('b',64));
 execute 'reset role';
 if proof->>'disposition' is distinct from 'delivered' then raise exception 'RENEWAL_GRANT';end if;
 if (select transaction_id from private.apple_subscription_snapshot_candidate
  where original_transaction_id='1001') is distinct from '1005'
 then raise exception 'LATEST_TRANSACTION_NOT_USED';end if;
 if (select max(sequence_id) from private.apple_subscription_requests_candidate
  where original_transaction_id='1001') is distinct from
  (select sequence_id from private.apple_subscription_snapshot_candidate
    where original_transaction_id='1001')
 then raise exception 'SHARED_SEQUENCE_NOT_ADVANCED';end if;
 -- Simulate a lost acknowledgement AFTER the real restricted writer has
 -- created its receipt; quarantine via the real queue capability, then
 -- close through recovery without changing any payment or badge data.
 declare
  saved jsonb;
  recovered jsonb;
  original_receipt uuid:=(proof->>'receiptId')::uuid;
 begin
  select jsonb_build_array(
   (select to_jsonb(x) from private.apple_subscription_snapshot_candidate x where original_transaction_id='1001'),
   (select to_jsonb(x) from private.apple_commerce_projection_candidate x where account_id=a),
   (select to_jsonb(x) from private.supporter_badge_progress_v2 x where account_id=a),
   (select count(*) from private.apple_transactions_candidate),
   (select count(*) from private.apple_subscription_requests_candidate),
   (select count(*) from private.apple_notification_receipts_candidate))
  into saved;
  execute 'set local role veldryn_apple_notification_queue_candidate';
  if private.apple_notification_queue_finish_candidate(renewal_id,1,(claim->>'leaseToken')::uuid,'review',null,false,'database_unavailable')<>'review'
  then raise exception 'RENEWAL_QUARANTINE_FAILED';end if;
  execute 'reset role';
  execute 'set local role veldryn_apple_notification_recovery_candidate';
  recovered:=private.apple_notification_recover_receipt_candidate(renewal_id);
  if recovered->>'status' is distinct from 'recovered' or (recovered->>'receiptId')::uuid is distinct from original_receipt
  then raise exception 'ACTUAL_WRITER_RECEIPT_RECOVERY_FAILED';end if;
  if (private.apple_notification_recover_receipt_candidate(renewal_id))->>'status' is distinct from 'already_done'
  then raise exception 'ACTUAL_WRITER_RECOVERY_REPLAY_FAILED';end if;
  execute 'reset role';
  if (select state from private.apple_notification_tasks_candidate where notification_id=renewal_id)<>'done'
   or saved is distinct from jsonb_build_array(
   (select to_jsonb(x) from private.apple_subscription_snapshot_candidate x where original_transaction_id='1001'),
   (select to_jsonb(x) from private.apple_commerce_projection_candidate x where account_id=a),
   (select to_jsonb(x) from private.supporter_badge_progress_v2 x where account_id=a),
   (select count(*) from private.apple_transactions_candidate),
   (select count(*) from private.apple_subscription_requests_candidate),
   (select count(*) from private.apple_notification_receipts_candidate))
  then raise exception 'RECOVERY_REPLAYED_PAYMENT_OR_BADGE_EFFECT';end if;
 end;
 denied:=false;
 begin
  perform private.apple_commit_subscription_candidate(a,device_session,
   '00000000-0000-4000-8000-000000000003','1001',interactive_q,'1002',
   purchase_ms,signed_ms,active_expires,null,renew_ms,1,null,false,true,interactive_observed);
 exception when raise_exception then
  if sqlerrm<>'STALE_SUBSCRIPTION_SEQUENCE' then raise;end if;
  denied:=true;
 end;
 if not denied then raise exception 'STALE_INTERACTIVE_REQUEST_OVERWROTE_NOTIFICATION';end if;
 -- Auto-renew OFF never cuts short already purchased time.

 -- Verified billing grace after paid period expired.
 perform private.apple_accept_notification_candidate(
  grace_id,repeat('c',64),now_ms-3000,'DID_FAIL_TO_RENEW',
  'reconcile_subscription',a,'1001','1006');
 claim:=private.apple_notification_claim_kind_candidate('reconcile_subscription');
 execute 'set local role veldryn_apple_supporter_writer_candidate';
 proof:=private.apple_notification_commit_supporter_candidate(
  grace_id,1,(claim->>'leaseToken')::uuid,
  '1006','1007','1001',purchase_ms+120000,signed_ms+120000,
  now_ms-1000,null,renew_ms+120000,4,now_ms+3600000,true,false,
  observed_ms+1500,repeat('c',64));
 execute 'reset role';
 if proof->>'disposition' is distinct from 'delivered' then raise exception 'GRACE_NOT_ACTIVE';end if;
 if (select supporter_expires_at from private.apple_commerce_projection_candidate
  where account_id=a)<=clock_timestamp()+interval '55 minutes'
 then raise exception 'GRACE_COVERAGE_NOT_PROJECTED';end if;

 -- Existing promo lifetime Supporter survives a future Apple-only refund.
 update private.commerce_promo_entitlements_v1 set supporter_lifetime=true
 where account_id=a;
 perform private.refresh_supporter_badge_progress_v2(a);
 -- A signed refund tombstone on the same current transaction clears only
 -- Apple coverage. Google/promo/source VIP must not be overwritten.
 perform private.apple_accept_notification_candidate(
  refund_id,repeat('d',64),now_ms-2000,'REFUND',
  'reconcile_subscription',a,'1001','1007');
 claim:=private.apple_notification_claim_kind_candidate('reconcile_subscription');
 execute 'set local role veldryn_apple_supporter_writer_candidate';
 proof:=private.apple_notification_commit_supporter_candidate(
  refund_id,1,(claim->>'leaseToken')::uuid,
  '1007','1007','1001',purchase_ms+120000,signed_ms+200000,
  now_ms-1000,signed_ms+180000,renew_ms+180000,5,null,false,false,
  observed_ms+1700,repeat('d',64));
 execute 'reset role';
 if proof->>'disposition' is distinct from 'not_entitled' then raise exception 'REFUND_COVERAGE_STILL_ACTIVE';end if;
 if (select supporter_expires_at from private.apple_commerce_projection_candidate
  where account_id=a) is not null then raise exception 'REFUND_DID_NOT_CLEAR_APPLE';end if;
 if (select vip from private.apple_commerce_projection_candidate where account_id=a)
  is distinct from true or
  (select vip from private.account_commerce_entitlements_v1 where account_id=a)
  is distinct from true or
  (select vip_plus from private.commerce_promo_entitlements_v1 where account_id=a)
  is distinct from true then raise exception 'OTHER_SOURCES_OVERWRITTEN';end if;
 if (select supporter_lifetime from private.commerce_promo_entitlements_v1
  where account_id=a) is distinct from true
 then raise exception 'REFUND_OVERWROTE_LIFETIME_PROMO';end if;
 if (select accruing from private.supporter_badge_progress_v2 where account_id=a)
  is distinct from true then raise exception 'REFUND_PAUSED_INDEPENDENT_PROMO_BADGE';end if;
 -- Once the independent promo source ends, Apple-only refund must not
 -- manufacture more Supporter time and badge accrual must stop.
 update private.commerce_promo_entitlements_v1
 set supporter_lifetime=false where account_id=a;
 perform private.refresh_supporter_badge_progress_v2(a);
 if (select accruing from private.supporter_badge_progress_v2 where account_id=a)
  is distinct from false then raise exception 'BADGE_CONTINUED_WITHOUT_ANY_SOURCE';end if;

 -- Real ingress and queue create a valid permanent lease before deletion.
 -- A separate writer cannot use this lease to grant benefits after fencing.
 declare
  permanent_id uuid:='ffffffff-1111-4222-8333-555555555555';
  pc jsonb;
 begin
  execute 'set local role veldryn_apple_notification_ingress_candidate';
  if private.apple_accept_notification_candidate(permanent_id,repeat('8',64),now_ms-1000,
   'ONE_TIME_CHARGE','reconcile_transaction',a,'9008','9009')<>'inserted'
  then raise exception 'PERMANENT_INGRESS_FAILED';end if;
  execute 'reset role';
  execute 'set local role veldryn_apple_notification_queue_candidate';
  pc:=private.apple_notification_queue_claim_candidate('reconcile_transaction');
  execute 'reset role';
  if pc->>'notificationId' is distinct from permanent_id::text
  then raise exception 'PERMANENT_LEASE_WRONG';end if;
  execute 'set local role veldryn_apple_notification_preflight_candidate';
  if (private.apple_notification_executor_preflight_candidate(permanent_id,1,(pc->>'leaseToken')::uuid,'reconcile_transaction'))->>'accountId' is distinct from a::text
  then raise exception 'PERMANENT_PREFLIGHT_FAILED';end if;
  execute 'reset role';
 end;
 -- Fenced accounts and stale revisions cannot create subscriptions or receipts.
 perform private.apple_accept_notification_candidate(
  fenced_id,repeat('e',64),now_ms-1000,'DID_RENEW',
  'reconcile_subscription',a,'8001','8002');
 claim:=private.apple_notification_claim_kind_candidate('reconcile_subscription');
 -- Allocate a genuine interactive request while the account is still open.
 interactive_q:=private.apple_allocate_subscription_request_candidate(a,device_session,
  '00000000-0000-4000-8000-000000000003','8101');
 interactive_observed:=clock_timestamp();
 -- Exercise actual trusted begin, not a synthetic fence toggle.
 declare
  req uuid:='00000000-0000-4000-8000-000000000022';
  approval uuid:='00000000-0000-4000-8000-000000000032';
  sess uuid:='00000000-0000-4000-8000-000000000012';
  result jsonb;
 begin
  insert into auth.sessions values(sess,a,null);
  insert into private.online_account_deletion_requests_v1(account_id,request_id,status)
   values(a,req,'pending_review');
  insert into private.account_erasure_approval_candidate(
   approval_id,account_id,request_id,session_id,verified_at,expires_at)
   values(approval,a,req,sess,clock_timestamp()-interval '1 second',clock_timestamp()+interval '2 minutes');
  select jsonb_build_array(
   (select to_jsonb(x) from private.apple_commerce_projection_candidate x where account_id=a),
   (select to_jsonb(x) from private.supporter_badge_progress_v2 x where account_id=a),
   (select count(*) from private.apple_transactions_candidate),
   (select count(*) from private.apple_notification_receipts_candidate))
   into pre_erasure_commerce;
  begin
   perform private.begin_account_erasure_candidate(a,req,'00000000-0000-4000-8000-000000000099');
   raise exception 'INVALID_APPROVAL_ACCEPTED';
  exception when raise_exception then
   if sqlerrm<>'APPROVAL_REQUIRED' then raise;end if;
  end;
  if (select fenced from private.account_erasure_write_fence_candidate where account_id=a)
   or exists(select 1 from private.account_erasure_jobs_candidate where account_id=a)
  then raise exception 'INVALID_APPROVAL_CHANGED_PAYMENT_BOUNDARY';end if;
  result:=private.begin_account_erasure_candidate(a,req,approval);
  if result->>'state' is distinct from 'blocked' or result->>'replayed' is distinct from 'false'
  then raise exception 'ERASURE_BEGIN_NOT_BLOCKED';end if;
  result:=private.begin_account_erasure_candidate(a,req,approval);
  if result->>'replayed' is distinct from 'true'
   or (select count(*) from private.account_erasure_jobs_candidate where account_id=a)<>1
   or (select fenced from private.account_erasure_write_fence_candidate where account_id=a) is distinct from true
  then raise exception 'ERASURE_BEGIN_REPLAY_OR_FENCE_FAILED';end if;
  if pre_erasure_commerce is distinct from jsonb_build_array(
   (select to_jsonb(x) from private.apple_commerce_projection_candidate x where account_id=a),
   (select to_jsonb(x) from private.supporter_badge_progress_v2 x where account_id=a),
   (select count(*) from private.apple_transactions_candidate),
   (select count(*) from private.apple_notification_receipts_candidate))
  then raise exception 'ERASURE_BEGIN_MUTATED_COMMERCE_OR_BADGE';end if;
 end;
 denied:=false;
 execute 'set local role veldryn_apple_supporter_writer_candidate';
 begin
  perform private.apple_notification_commit_supporter_candidate(
   fenced_id,1,(claim->>'leaseToken')::uuid,
   '8002','8002','8001',purchase_ms,signed_ms,active_expires,
   null,renew_ms,1,null,false,true,observed_ms,repeat('f',64));
 exception when raise_exception then
  if sqlerrm<>'APPLE_ACCOUNT_FENCED' then raise;end if;
  denied:=true;
 end;
 execute 'reset role';
 if not denied then raise exception 'WRITE_FENCE_BYPASSED';end if;
 execute 'set local role veldryn_apple_notification_reader_candidate';
 if exists(select 1 from private.apple_notification_owner_by_token_candidate('00000000-0000-4000-8000-000000000003'))
  or exists(select 1 from private.apple_notification_owner_by_lease_candidate(a,fenced_id,1,(claim->>'leaseToken')::uuid,'reconcile_subscription'))
 then raise exception 'ERASURE_OWNER_READ_BYPASS';end if;
 execute 'reset role';
 execute 'set local role veldryn_apple_notification_recovery_candidate';
 denied:=false;
 begin
  perform private.apple_notification_recover_receipt_candidate(renewal_id);
 exception when raise_exception then
  if sqlerrm<>'APPLE_ACCOUNT_FENCED' then raise;end if;
  denied:=true;
 end;
 execute 'reset role';
 if not denied then raise exception 'RECOVERY_AFTER_ERASURE_ACCEPTED';end if;
 if (select fenced from private.account_erasure_write_fence_candidate where account_id='00000000-0000-4000-8000-000000000004') is distinct from false
 then raise exception 'ERASURE_AFFECTED_UNRELATED_ACCOUNT';end if;
 declare
  permanent_id uuid:='ffffffff-1111-4222-8333-555555555555';
  token uuid;
 begin
  select lease_token into token from private.apple_notification_tasks_candidate where notification_id=permanent_id;
  execute 'set local role veldryn_apple_permanent_writer_candidate';
  denied:=false;
  begin
   perform private.apple_notification_commit_permanent_candidate(permanent_id,1,token,
    'vipplus','9009','9008',purchase_ms,signed_ms,null,repeat('8',64));
  exception when raise_exception then
   if sqlerrm<>'APPLE_ACCOUNT_FENCED' then raise;end if;
   denied:=true;
  end;
  execute 'reset role';
  if not denied then raise exception 'PERMANENT_AFTER_ERASURE_ACCEPTED';end if;
  execute 'set local role veldryn_apple_notification_preflight_candidate';
  denied:=false;
  begin
   perform private.apple_notification_executor_preflight_candidate(permanent_id,1,token,'reconcile_transaction');
  exception when raise_exception then
   if sqlerrm<>'APPLE_ACCOUNT_FENCED' then raise;end if;
   denied:=true;
  end;
  execute 'reset role';
  if not denied then raise exception 'PREFLIGHT_AFTER_ERASURE_ACCEPTED';end if;
  if exists(select 1 from private.apple_transactions_candidate where transaction_id='9009')
   or exists(select 1 from private.apple_notification_receipts_candidate where notification_id=permanent_id)
  then raise exception 'POST_ERASURE_PERMANENT_EFFECT';end if;
 end;
 execute 'set local role veldryn_apple_context_candidate';
 denied:=false;
 begin
  perform private.apple_current_context_candidate(a,device_session);
 exception when raise_exception then
  if sqlerrm<>'APPLE_ACCOUNT_FENCED' then raise;end if;
  denied:=true;
 end;
 execute 'reset role';
 if not denied then raise exception 'CONTEXT_AFTER_ERASURE_ACCEPTED';end if;
 -- Previously allocated checkout and a fresh allocation must both fail
 -- after approved erasure even if the device session is still present.
 begin
  perform private.apple_commit_permanent_settlement_candidate(a,device_session,
   '00000000-0000-4000-8000-000000000003','Sandbox','vip','8102','8102',purchase_ms,signed_ms,null);
  raise exception 'INTERACTIVE_PERMANENT_BYPASSED_ERASURE';
 exception when raise_exception then if sqlerrm<>'APPLE_ACCOUNT_FENCED' then raise;end if;end;
 begin
  perform private.apple_allocate_subscription_request_candidate(a,device_session,
   '00000000-0000-4000-8000-000000000003','8103');
  raise exception 'INTERACTIVE_ALLOCATION_BYPASSED_ERASURE';
 exception when raise_exception then if sqlerrm<>'APPLE_ACCOUNT_FENCED' then raise;end if;end;
 begin
  perform private.apple_commit_subscription_candidate(a,device_session,
   '00000000-0000-4000-8000-000000000003','8101',interactive_q,'8101',
   purchase_ms,signed_ms,active_expires,null,renew_ms,1,null,false,true,interactive_observed);
  raise exception 'INTERACTIVE_COMMIT_BYPASSED_ERASURE';
 exception when raise_exception then if sqlerrm<>'APPLE_ACCOUNT_FENCED' then raise;end if;end;
 if pre_erasure_commerce is distinct from jsonb_build_array(
  (select to_jsonb(x) from private.apple_commerce_projection_candidate x where account_id=a),
  (select to_jsonb(x) from private.supporter_badge_progress_v2 x where account_id=a),
  (select count(*) from private.apple_transactions_candidate),
  (select count(*) from private.apple_notification_receipts_candidate))
 or exists(select 1 from private.apple_subscription_requests_candidate where notification_id=fenced_id)
 then raise exception 'POST_ERASURE_COMMERCE_OR_BADGE_MUTATED';end if;
 if (select count(*) from private.apple_notification_receipts_candidate)<>4
 then raise exception 'UNEXPECTED_SUPPORTER_RECEIPT_COUNT';end if;
end $checks$;
rollback;
