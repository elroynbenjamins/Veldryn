-- REVIEW ONLY. Restricted to two independently reviewed settings tables.
-- Not a migration, public RPC, full dependency settlement or Auth delete.
-- Requires complete writer fencing, session revocation and trusted approval.
create function private.erasure_remove_settings_candidate(a uuid,r uuid,v bigint,t uuid)
returns jsonb language plpgsql volatile security invoker
set search_path='' set row_security=off as $$
declare j private.account_erasure_jobs_candidate%rowtype;
 p record; target oid; shape text; n_account bigint; n_device bigint;
begin
 if a is null or r is null or v is null or t is null then raise exception 'INVALID_ERASURE_LEASE';end if;
 -- Shared account gate, registry, then job, before touching settings.
 perform 1 from private.account_erasure_serial_gate_candidate where account_id=a for update;
 if not found then raise exception 'ERASURE_GATE_MISSING';end if;
 perform 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced for share;
 if not found then raise exception 'ERASURE_FENCE_REQUIRED';end if;
 select * into j from private.account_erasure_jobs_candidate where account_id=a and request_id=r for update;
 if not found or j.state<>'leased' or j.step_index<>4 or j.revision is distinct from v
 or j.lease_token is distinct from t or j.lease_until<=clock_timestamp()
 then raise exception 'STALE_ERASURE_LEASE';end if;
 if not exists(select 1 from auth.users where id=a) then raise exception 'AUTH_ACCOUNT_REQUIRED';end if;
 if exists(select 1 from auth.sessions where user_id=a) then raise exception 'SESSIONS_STILL_PRESENT';end if;
 if (select count(distinct step_index) from private.account_erasure_evidence_candidate
 where account_id=a and request_id=r and step_index between 0 and 3
 and decision in ('verified','verified_effect'))<>4 then raise exception 'ERASURE_PRIOR_PROOF_REQUIRED';end if;
 -- NOWAIT: do not wait behind a possibly unreviewed settings writer.
 -- This is a conservative maintenance-only lock, NOT an online scheduler.
 lock table public.account_settings,public.device_settings in share row exclusive mode nowait;
 for p in select * from (values
 ('public.account_settings','aaa8ce71ec732ba1bbb6225669ac6749'),
 ('public.device_settings','99c4d28adee7434e3e21eb2dc304ea94')) q(relation_name,expected_hash)
 loop
 target:=to_regclass(p.relation_name);
 select md5(coalesce(string_agg(attname||':'||format_type(atttypid,atttypmod)||':'||attnotnull::text,',' order by attnum),'')) into shape
 from pg_catalog.pg_attribute where attrelid=target and attnum>0 and not attisdropped;
 if target is null or shape is distinct from p.expected_hash
 or not exists(select 1 from pg_catalog.pg_class where oid=target and relkind='r' and not relispartition)
 or exists(select 1 from pg_catalog.pg_inherits where inhparent=target or inhrelid=target)
 or exists(select 1 from pg_catalog.pg_constraint where contype='f' and confrelid=target)
 or exists(select 1 from pg_catalog.pg_trigger where tgrelid=target and not tgisinternal)
 or exists(select 1 from pg_catalog.pg_rewrite where ev_class=target)
 then raise exception 'ERASURE_SETTINGS_SCHEMA_DRIFT';end if;
 end loop;
 delete from public.account_settings where account_id=a;
 get diagnostics n_account=row_count;
 delete from public.device_settings where account_id=a;
 get diagnostics n_device=row_count;
 if exists(select 1 from public.account_settings where account_id=a)
 or exists(select 1 from public.device_settings where account_id=a)
 then raise exception 'ERASURE_SETTINGS_REMAIN';end if;
 -- Counts only; no settings, device identifiers or arbitrary user data.
 -- Does not advance job: other stage-four dependencies remain outstanding.
 return pg_catalog.jsonb_build_object('accountSettingsRemoved',n_account,'deviceSettingsRemoved',n_device);
end $$;
revoke all on function private.erasure_remove_settings_candidate(uuid,uuid,bigint,uuid)
 from public,anon,authenticated,service_role;
