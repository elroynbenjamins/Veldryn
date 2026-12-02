-- REVIEW CANDIDATE. Private server-only Apple Sandbox account token and
-- membership context. Depends on permanent-settlement bindings candidate,
-- Apple reader candidate, and reviewed account-erasure write-fence registry.
-- Not a migration or public API. The caller must independently verify a
-- signed, unexpired Supabase JWT; this function rechecks the live session.
create function private.apple_bind_account_candidate(a uuid,s uuid)
returns uuid language plpgsql volatile security invoker set search_path='' as $$
declare fenced_now boolean; token uuid;
begin
 if a is null or s is null then raise exception 'APPLE_SESSION_REQUIRED';end if;
 -- Shared lock order with commerce settlement and account erasure:
 -- account registry first, then auth identity/session and Apple binding.
 select fenced into fenced_now
 from private.account_erasure_write_fence_candidate where account_id=a for update;
 if not found or fenced_now then raise exception 'APPLE_ACCOUNT_FENCED_OR_UNREGISTERED';end if;
 perform 1 from auth.users u where u.id=a and u.is_anonymous is false for share;
 if not found then raise exception 'APPLE_LINKED_ACCOUNT_REQUIRED';end if;
 perform 1 from auth.sessions q where q.id=s and q.user_id=a
  and (q.not_after is null or q.not_after>pg_catalog.clock_timestamp()) for share;
 if not found then raise exception 'APPLE_SESSION_REQUIRED';end if;
 select app_account_token into token from private.apple_account_bindings_candidate
  where account_id=a for update;
 if not found then
  -- A never-recycled random UUID, not the public account ID or caller token.
  insert into private.apple_account_bindings_candidate(account_id,app_account_token)
  values(a,pg_catalog.gen_random_uuid()) on conflict(account_id) do nothing;
  select app_account_token into token from private.apple_account_bindings_candidate
   where account_id=a for update;
 end if;
 if token is null then raise exception 'APPLE_BINDING_UNAVAILABLE';end if;
 return token;
end $$;
revoke all on function private.apple_bind_account_candidate(uuid,uuid)
 from public,anon,authenticated,service_role;

create function private.apple_current_context_candidate(a uuid,s uuid)
returns table(app_account_token uuid,vip boolean,vip_plus boolean,supporter boolean)
language plpgsql volatile security invoker set search_path='' as $$
declare token uuid; ent record;
begin
 token:=private.apple_bind_account_candidate(a,s);
 select * into strict ent from private.commerce_entitlements_v1(a);
 return query select token,coalesce(ent.vip,false)::boolean,
  coalesce(ent.vip_plus,false)::boolean,coalesce(ent.supporter,false)::boolean;
end $$;
revoke all on function private.apple_current_context_candidate(uuid,uuid)
 from public,anon,authenticated,service_role;
