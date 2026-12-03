-- REVIEW ONLY. Alternative to issuing a new database login with inherited
-- PUBLIC network privileges. No secrets, new role memberships or shared ACL
-- changes. The authenticated caller supplies no account/session arguments.
-- Supabase Data API JWT validation is a required trust boundary.
-- Existing authenticated role privileges are NOT expanded except for these
-- two self-only entrypoints. Never mount this candidate without load testing,
-- deployment approval and complete writer coverage.
create function private.erasure_bootstrap_self_candidate()
returns boolean language plpgsql volatile security definer set search_path='' as $$
declare a uuid; s text; claims jsonb;
begin
 a:=auth.uid(); claims:=auth.jwt();
 if a is null or claims->>'sub' is distinct from a::text
 or claims->>'role' is distinct from 'authenticated' then return false;end if;
 s:=claims->>'session_id';
 if s is null or s !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then return false;end if;
 return private.erasure_bootstrap_session_candidate(a,s::uuid);
end $$;
revoke all on function private.erasure_bootstrap_self_candidate() from public,anon,authenticated,service_role;
grant execute on function private.erasure_bootstrap_self_candidate() to authenticated;
-- Public wrapper is INVOKER, not a publicly callable definer.
create function public.erasure_bootstrap_self_candidate()
returns boolean language sql volatile security invoker set search_path='' as $$
 select private.erasure_bootstrap_self_candidate()
$$;
revoke all on function public.erasure_bootstrap_self_candidate() from public,anon,authenticated,service_role;
grant execute on function public.erasure_bootstrap_self_candidate() to authenticated;
do $acl$
begin
 if exists(select 1 from unnest(array['anon','service_role']) x where has_function_privilege(x,'public.erasure_bootstrap_self_candidate()','EXECUTE') or has_function_privilege(x,'private.erasure_bootstrap_self_candidate()','EXECUTE'))
 or has_function_privilege('authenticated','private.erasure_bootstrap_session_candidate(uuid,uuid)','EXECUTE')
 or has_function_privilege('authenticated','private.erasure_bootstrap_gateway_candidate(uuid,uuid)','EXECUTE')
 or has_function_privilege('authenticated','private.erasure_provision_account_candidate(uuid)','EXECUTE') then raise exception 'ERASURE_SELF_BOOTSTRAP_ACL';end if;
end $acl$;
