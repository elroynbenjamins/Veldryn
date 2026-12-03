-- REVIEW ONLY. No deletion, no public API, no retention policy approval.
-- Catalog-driven, count-only residual scan. Run as trusted internal owner
-- after writer quiescence. It does NOT discover arbitrary JSON/text payloads,
-- indirect character references, external storage paths, backups or logs.
create function private.erasure_residual_inventory_candidate(p_account uuid)
returns jsonb language plpgsql volatile security invoker
set search_path='' set row_security=off as $$
declare r record; n bigint; scanned integer:=0; entries jsonb:='[]'::jsonb;
begin
 if p_account is null then raise exception 'INVALID_ERASURE_ACCOUNT';end if;
 -- Fail closed on a new foreign-key shape not covered by this scanner.
 if exists(select 1 from pg_catalog.pg_constraint k
 where k.contype='f' and k.confrelid='auth.users'::regclass
 and (cardinality(k.conkey)<>1 or cardinality(k.confkey)<>1 or
 k.confkey[1]<>(select attnum from pg_catalog.pg_attribute where attrelid='auth.users'::regclass and attname='id')))
 then raise exception 'ERASURE_UNSUPPORTED_AUTH_FK';end if;
 for r in
 with direct_columns as (
 select distinct k.conrelid as relid,k.conkey[1] as attnum
 from pg_catalog.pg_constraint k where k.contype='f' and k.confrelid='auth.users'::regclass
 ), candidates as (
 select ns.nspname as schema_name,c.relname as table_name,a.attname as column_name,
 case when d.relid is not null then 'auth_fk' else 'named_uuid' end as kind
 from pg_catalog.pg_class c join pg_catalog.pg_namespace ns on ns.oid=c.relnamespace
 join pg_catalog.pg_attribute a on a.attrelid=c.oid
 left join direct_columns d on d.relid=c.oid and d.attnum=a.attnum
 where c.relkind in ('r','p') and a.attnum>0 and not a.attisdropped
 and (d.relid is not null or (ns.nspname in ('public','private')
 and a.atttypid='uuid'::regtype and a.attname ~ '(account_id|user_id|owner_id)$'))
 )
 select * from candidates order by schema_name,table_name,column_name
 loop
 -- ONLY counts each physical relation without double-counting partitions.
 execute pg_catalog.format('select count(*) from only %I.%I where %I=$1',
 r.schema_name,r.table_name,r.column_name) into n using p_account;
 scanned:=scanned+1;
 if n>0 then entries:=entries||pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
 'schema',r.schema_name,'table',r.table_name,'column',r.column_name,'kind',r.kind,'count',n));end if;
 end loop;
 -- Storage's owner columns are not covered by the application UUID scan.
 -- Both current and legacy ownership columns are checked once per object.
 if to_regclass('storage.objects') is null then raise exception 'ERASURE_STORAGE_SCHEMA_MISSING';end if;
 execute 'select count(*) from storage.objects where owner=$1 or owner_id=$1::text' into n using p_account;
 if n>0 then entries:=entries||pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
 'schema','storage','table','objects','column','owner/owner_id','kind','storage_owner','count',n));end if;
 return pg_catalog.jsonb_build_object('authPresent',exists(select 1 from auth.users where id=p_account),
 'sessionsPresent',exists(select 1 from auth.sessions where user_id=p_account),
 'scannedColumns',scanned,'matches',entries);
end $$;
revoke all on function private.erasure_residual_inventory_candidate(uuid) from public,anon,authenticated,service_role;

create function private.erasure_require_residual_clear_candidate(p_account uuid)
returns void language plpgsql volatile security invoker set search_path='' as $$
declare inventory jsonb;
begin
 inventory:=private.erasure_residual_inventory_candidate(p_account);
 if inventory->'authPresent' is distinct from 'false'::jsonb or
 inventory->'sessionsPresent' is distinct from 'false'::jsonb
 then raise exception 'ERASURE_AUTH_OR_SESSION_REMAINS';end if;
 -- The existing worker intentionally keeps its job/attempt/evidence IDs
 -- pending approved minimization and disposal. Do not waive any other
 -- ownership, including the Apple grant vault, ledger and replay registry.
 if exists(select 1 from pg_catalog.jsonb_array_elements(inventory->'matches') x
 where not (x->>'schema'='private' and x->>'column'='account_id' and
 x->>'table' in ('account_erasure_jobs_candidate','account_erasure_attempts_candidate','account_erasure_evidence_candidate')))
 then raise exception 'ERASURE_RESIDUAL_OWNERSHIP';end if;
end $$;
revoke all on function private.erasure_require_residual_clear_candidate(uuid) from public,anon,authenticated,service_role;

-- Tighten the existing worker's verified stage-seven transition, including
-- reconciliation. Do not rely solely on caller-supplied affirmative booleans.
-- Exact single-anchor check; if the worker has drifted, stop for review.
do $patch$
declare p regprocedure; def text; anchor text; replacement text;
begin
 p:=to_regprocedure('private.erasure_record_candidate(uuid,uuid,bigint,uuid,text,uuid,jsonb)');
 if p is null then raise exception 'ERASURE_WORKER_MISSING';end if;
 def:=pg_get_functiondef(p);
 anchor:='if advance and j.step_index in (6,7) and exists(select 1 from auth.users where id=a) then raise exception ''AUTH_STILL_PRESENT'';end if;';
 if (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_WORKER_DRIFT';end if;
 replacement:=anchor||chr(10)||
 ' if advance and j.step_index in (6,7) and exists(select 1 from auth.sessions where user_id=a) then raise exception ''SESSIONS_STILL_PRESENT'';end if;'||chr(10)||
 ' if advance and j.step_index=7 then perform private.erasure_require_residual_clear_candidate(a);end if;';
 execute replace(def,anchor,replacement);
end $patch$;
