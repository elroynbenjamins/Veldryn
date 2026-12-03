\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create table auth.users(id uuid primary key);
insert into auth.users values ('11111111-2222-4333-8444-555555555555'),('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee');
\ir apple-commerce-ledger-prototype.sql
insert into apple_commerce_draft.account_bindings values
 ('11111111-2222-4333-8444-555555555555','99999999-2222-4333-8444-555555555555'),
 ('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','88888888-2222-4333-8444-555555555555');
do $$
declare
 a constant uuid:='11111111-2222-4333-8444-555555555555';
 b constant uuid:='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
 t constant uuid:='99999999-2222-4333-8444-555555555555';
 u constant uuid:='88888888-2222-4333-8444-555555555555';
 r text;
begin
 foreach r in array array['anon','authenticated','service_role'] loop
  if has_schema_privilege(r,'apple_commerce_draft','USAGE') or has_table_privilege(r,'apple_commerce_draft.transactions','INSERT') or has_function_privilege(r,'apple_commerce_draft.record_verified_fact(uuid,uuid,text,text,text,text,bigint,bigint,bigint,bigint)','EXECUTE') then raise exception 'ROLE_LEAK';end if;
 end loop;
 if (select count(*) from pg_class c join pg_namespace n on c.relnamespace=n.oid where n.nspname='apple_commerce_draft' and c.relkind='r' and c.relrowsecurity)<>3 then raise exception 'RLS_MISSING';end if;
 if apple_commerce_draft.record_verified_fact(a,t,'Sandbox','vip','1001','1001',100,200,null,null)<>'recorded' then raise exception 'FIRST_RECORD';end if;
 if apple_commerce_draft.record_verified_fact(a,t,'Sandbox','vip','1001','1001',100,200,null,null)<>'duplicate' then raise exception 'DUPLICATE';end if;
 if apple_commerce_draft.record_verified_fact(a,t,'Sandbox','vip','1001','1001',100,300,null,250)<>'updated' then raise exception 'REFUND';end if;
 if apple_commerce_draft.record_verified_fact(a,t,'Sandbox','vip','1001','1001',100,200,null,null)<>'stale' then raise exception 'STALE';end if;
 begin
  perform apple_commerce_draft.record_verified_fact(a,t,'Sandbox','vip','1001','1001',100,400,null,null);
  raise exception 'REPLAY_ACCEPTED';
 exception when raise_exception then if sqlerrm<>'REVOCATION_CONFLICT' then raise;end if;end;
 begin
  perform apple_commerce_draft.record_verified_fact(b,u,'Sandbox','vip','1002','1001',100,400,null,null);
  raise exception 'CROSS_OWNER_ACCEPTED';
 exception when raise_exception then if sqlerrm<>'CHAIN_CONFLICT' then raise;end if;end;
 begin
  perform apple_commerce_draft.record_verified_fact(b,t,'Sandbox','vip','1002','1002',100,400,null,null);
  raise exception 'CROSS_TOKEN_ACCEPTED';
 exception when raise_exception then if sqlerrm<>'BINDING_CONFLICT' then raise;end if;end;
 begin
  perform apple_commerce_draft.record_verified_fact(b,u,'Sandbox','vip','1001','1002',100,400,null,null);
  raise exception 'CROSS_TRANSACTION_ACCEPTED';
 exception when raise_exception then if sqlerrm<>'TRANSACTION_CONFLICT' then raise;end if;end;
 if exists(select 1 from apple_commerce_draft.original_chains where original_transaction_id='1002') then raise exception 'ORPHAN_CHAIN';end if;
 begin
  perform apple_commerce_draft.record_verified_fact(a,t,'Production','vip','1003','1003',100,200,null,null);
  raise exception 'PRODUCTION_ACCEPTED';
 exception when raise_exception then if sqlerrm<>'INVALID_FACT' then raise;end if;end;
 if apple_commerce_draft.record_verified_fact(a,t,'Sandbox','Supporter','2001','2001',100,200,1000,null)<>'recorded' then raise exception 'SUBSCRIPTION';end if;
 if apple_commerce_draft.record_verified_fact(a,t,'Sandbox','Supporter','2002','2001',900,950,1900,null)<>'recorded' then raise exception 'RENEWAL';end if;
 if (select count(*) from apple_commerce_draft.transactions)<>3 then raise exception 'RECEIPT_COUNT';end if;
 if (select revoked_ms from apple_commerce_draft.transactions where transaction_id='1001')<>250 then raise exception 'TOMBSTONE_LOST';end if;
 begin
  delete from auth.users where id=a;
  raise exception 'CUSTODY_LOST';
 exception when foreign_key_violation then null;end;
 raise notice 'PASS ledger schema, custody, role isolation, replay, refund, renewal, rollback';
end $$;

-- App Store Connect SKU is exact-case; lowercase must never create a chain.
do $$begin
 begin
 perform apple_commerce_draft.record_verified_fact('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','Sandbox','supporter','9001','9001',100,200,1000,null);
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'INVALID_FACT' then raise;end if;end;
end $$;
