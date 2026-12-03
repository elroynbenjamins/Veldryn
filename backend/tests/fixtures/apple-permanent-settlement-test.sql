-- DISPOSABLE CI ONLY. Minimal synthetic auth/session and commerce schemas.
\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create schema private;
create table auth.users(id uuid primary key,is_anonymous boolean not null default false);
create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
create table private.account_commerce_entitlements_v1(account_id uuid primary key,vip boolean,vip_plus boolean,supporter_active boolean,supporter_expires_at timestamptz);
create table private.commerce_promo_entitlements_v1(account_id uuid primary key,vip boolean,vip_plus boolean,supporter_lifetime boolean,supporter_expires_at timestamptz);
-- Exact shared registry definition from #1452 0915caa; do not activate.
create table private.account_erasure_write_fence_candidate(
 account_id uuid primary key references auth.users(id) on delete cascade,
 fenced boolean not null default false
);
alter table private.account_erasure_write_fence_candidate enable row level security;
revoke all on table private.account_erasure_write_fence_candidate from public,anon,authenticated,service_role;

\ir ../../../docs/operations/apple-erasure-serialization-gate-candidate.sql
\ir ../../../docs/operations/apple-managed-auth-bridge-candidate.sql
\ir ../../../docs/operations/apple-commerce-reader-candidate.sql
\ir ../../../docs/operations/apple-permanent-settlement-candidate.sql
insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into auth.sessions values ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000001',null),
 ('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000002',null);
insert into private.account_erasure_write_fence_candidate(account_id) select id from auth.users;
insert into private.account_erasure_serial_gate_candidate(account_id) select id from auth.users;
insert into private.apple_account_bindings_candidate values ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000021'),
 ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000022');
insert into private.account_commerce_entitlements_v1 values ('00000000-0000-4000-8000-000000000001',true,false,false,null);
insert into private.commerce_promo_entitlements_v1 values ('00000000-0000-4000-8000-000000000001',false,false,true,null);
do $$
declare a uuid:='00000000-0000-4000-8000-000000000001'; b uuid:='00000000-0000-4000-8000-000000000002';
 s uuid:='00000000-0000-4000-8000-000000000011'; s2 uuid:='00000000-0000-4000-8000-000000000012';
 t uuid:='00000000-0000-4000-8000-000000000021'; t2 uuid:='00000000-0000-4000-8000-000000000022';
 n bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint; r jsonb; e record;
begin
 r:=private.apple_commit_permanent_settlement_candidate(a,s,t,'Sandbox','vipplus','101','101',n-1000,n-500,null);
 if r->>'disposition'<>'delivered' or r ? 'durablyCommitted' then raise exception 'bad delivery';end if;
 select * into e from private.commerce_entitlements_v1(a);
 if not(e.vip and e.vip_plus and e.supporter) then raise exception 'union lost';end if;
 r:=private.apple_commit_permanent_settlement_candidate(a,s,t,'Sandbox','vipplus','101','101',n-1000,n-500,null);
 if r->>'disposition'<>'already_delivered' then raise exception 'duplicate';end if;
 r:=private.apple_commit_permanent_settlement_candidate(a,s,t,'Sandbox','vipplus','101','101',n-1000,n,n-100);
 if r->>'disposition'<>'not_entitled' then raise exception 'refund';end if;
 r:=private.apple_commit_permanent_settlement_candidate(a,s,t,'Sandbox','vipplus','101','101',n-1000,n-500,null);
 if r->>'disposition'<>'not_entitled' then raise exception 'stale refund resurrected';end if;
 select * into e from private.commerce_entitlements_v1(a);
 if not(e.vip and not e.vip_plus and e.supporter) then raise exception 'refund clobbered other source';end if;
 begin
 perform private.apple_commit_permanent_settlement_candidate(b,s2,t2,'Sandbox','vipplus','101','101',n-1000,n,null);
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'CHAIN_CONFLICT' then raise;end if;end;
 begin
 perform private.apple_commit_permanent_settlement_candidate(a,s2,t,'Sandbox','vip','102','102',n-1000,n,null);
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'ACTIVE_SESSION_REQUIRED' then raise;end if;end;
 -- Missing gate and anonymous linked state cannot be bypassed by a live session.
 delete from private.account_erasure_serial_gate_candidate where account_id=a;
 begin
 perform private.apple_commit_permanent_settlement_candidate(a,s,t,'Sandbox','vip','102','102',n-1000,n,null);
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'APPLE_SERIAL_GATE_MISSING' then raise;end if;end;
 insert into private.account_erasure_serial_gate_candidate(account_id) values(a);
 update auth.users set is_anonymous=true where id=a;
 begin
 perform private.apple_commit_permanent_settlement_candidate(a,s,t,'Sandbox','vip','102','102',n-1000,n,null);
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'APPLE_LINKED_ACCOUNT_REQUIRED' then raise;end if;end;
 update auth.users set is_anonymous=false where id=a;
 update private.account_erasure_write_fence_candidate set fenced=true where account_id=a;
 begin
 perform private.apple_commit_permanent_settlement_candidate(a,s,t,'Sandbox','vip','102','102',n-1000,n,null);
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'APPLE_ACCOUNT_FENCED' then raise;end if;end;
 if (select count(*) from private.apple_transactions_candidate)<>1 then raise exception 'unexpected ledger rows';end if;
 if exists(select 1 from private.apple_commerce_projection_candidate where account_id=b) then raise exception 'wrong account projection';end if;
end $$;
do $$
begin
 if has_function_privilege('authenticated','private.apple_commit_permanent_settlement_candidate(uuid,uuid,uuid,text,text,text,text,bigint,bigint,bigint)','execute')
 or has_function_privilege('service_role','private.apple_commit_permanent_settlement_candidate(uuid,uuid,uuid,text,text,text,text,bigint,bigint,bigint)','execute')
 or has_table_privilege('authenticated','private.apple_transactions_candidate','insert')
 or has_table_privilege('service_role','private.apple_commerce_projection_candidate','update')
 or not (select relrowsecurity from pg_class where oid='private.apple_transactions_candidate'::regclass)
 then raise exception 'UNSAFE_GRANTS';end if;
 begin
 perform private.apple_commit_permanent_settlement_candidate('00000000-0000-4000-8000-000000000001',null,null,'Sandbox','vip','1','1',1,1,null);
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'APPLE_ACCOUNT_FENCED' then raise;end if;end;
 begin
 perform private.apple_commit_permanent_settlement_candidate(null,null,null,'Sandbox','Supporter','1','1',1,1,null);
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'PERMANENT_PRODUCT_REQUIRED' then raise;end if;end;
end $$;
