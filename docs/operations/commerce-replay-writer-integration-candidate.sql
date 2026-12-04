-- REVIEW ONLY. No migration, backfill, key provisioning or activation.
-- Requires shared gate, replay registry, Google live writer and Apple Sandbox ledger.
-- Before activation audit all existing direct writers and backfill every verified
-- identifier, including linked tokens, using this exact canonical digest.
create table private.commerce_replay_key_candidate(
 singleton boolean primary key default true check(singleton),
 key_material bytea not null check(octet_length(key_material)=32)
);
alter table private.commerce_replay_key_candidate enable row level security;
revoke all on private.commerce_replay_key_candidate from public,anon,authenticated,service_role;

create function private.commerce_identity_digest_candidate(s text,k text,raw_id text)
returns bytea language plpgsql volatile security invoker set search_path='' as $$
declare secret_key bytea;
begin
 if raw_id is null or octet_length(raw_id) not between 1 and 8192
 or s is null or k is null or not (
 (s='google_play' and k='purchase_token') or
 (s in ('apple_sandbox','apple_production') and k in ('original_transaction','transaction')))
 then raise exception 'INVALID_COMMERCE_IDENTITY';end if;
 select key_material into secret_key from private.commerce_replay_key_candidate where singleton;
 if not found then raise exception 'COMMERCE_REPLAY_KEY_UNAVAILABLE';end if;
 -- Exact provider string; no trimming, normalization or case folding.
 -- JSON array encoding disambiguates field boundaries in one app namespace.
 return extensions.hmac(pg_catalog.convert_to(pg_catalog.jsonb_build_array(
 'veldryn-commerce-replay-v1',s,k,raw_id)::text,'UTF8'),secret_key,'sha256');
end $$;
revoke all on function private.commerce_identity_digest_candidate(text,text,text) from public,anon,authenticated,service_role;

-- Trusted fixed-table trigger, not a callable digest or entitlement API.
-- The writer already holds the account gate. This owner-only helper avoids
-- granting restricted Apple writers key or registry access.
create function private.commerce_replay_guard_row_candidate()
returns trigger language plpgsql security definer set search_path='' as $$
declare s text; d bytea; linked bytea; i bytea; linked_owner uuid;
begin
 if tg_table_schema<>'private' or tg_op not in ('INSERT','UPDATE') then
 raise exception 'COMMERCE_REPLAY_TRIGGER_CONTEXT';end if;
 perform private.apple_settlement_account_guard_candidate(new.account_id);
 if tg_table_name='google_play_purchases_v1' then
  s:='google_play';
  if tg_op='UPDATE' and (old.account_id is distinct from new.account_id or old.purchase_token is distinct from new.purchase_token) then
   raise exception 'COMMERCE_IDENTITY_IMMUTABLE';end if;
  d:=private.commerce_identity_digest_candidate(s,'purchase_token',new.purchase_token);
  if new.linked_purchase_token is not null then
   linked:=private.commerce_identity_digest_candidate(s,'purchase_token',new.linked_purchase_token);
   if linked=d then raise exception 'COMMERCE_LINK_INVALID';end if;
   select account_id into linked_owner from private.commerce_replay_registry_candidate
    where scope=s and identity_kind='purchase_token' and identity_digest=linked;
   if not found or linked_owner is distinct from new.account_id then raise exception 'COMMERCE_LINK_UNAVAILABLE';end if;
  end if;
  for i in select distinct x from unnest(array[d,linked]) x where x is not null order by x loop
   perform private.commerce_claim_identity_candidate(new.account_id,s,'purchase_token',i);
  end loop;
 elsif tg_table_name='apple_transactions_candidate' then
  -- Current Apple ledger is Sandbox only. Production is a separate composition.
  s:='apple_sandbox';
  if tg_op='UPDATE' and (old.account_id is distinct from new.account_id or old.transaction_id is distinct from new.transaction_id or old.original_transaction_id is distinct from new.original_transaction_id) then
   raise exception 'COMMERCE_IDENTITY_IMMUTABLE';end if;
  perform private.commerce_claim_identity_candidate(new.account_id,s,'original_transaction',
   private.commerce_identity_digest_candidate(s,'original_transaction',new.original_transaction_id));
  perform private.commerce_claim_identity_candidate(new.account_id,s,'transaction',
   private.commerce_identity_digest_candidate(s,'transaction',new.transaction_id));
 else raise exception 'COMMERCE_REPLAY_TRIGGER_CONTEXT';end if;
 return new;
end $$;
revoke all on function private.commerce_replay_guard_row_candidate() from public,anon,authenticated,service_role;

-- Preserve existing service-only RPC ACL; pin reviewed staging definition.
-- Gate first before purchase row locks, not only in the row trigger.
do $patch$
declare p regprocedure; def text; anchor text:=chr(10)||'begin'||chr(10); pos integer;
begin
 p:=to_regprocedure('public.google_play_record_purchase_v1(uuid,text,text,text,text,boolean,text,timestamptz,timestamptz,boolean,text,text,text,boolean,text,text,text,text)');
 if p is null then raise exception 'GOOGLE_WRITER_MISSING';end if;
 def:=pg_get_functiondef(p);
 if md5(def)<>'c958410b87200445819f3f5aeda986d1' then raise exception 'GOOGLE_WRITER_DRIFT';end if;
 if has_function_privilege('authenticated',p,'EXECUTE') or has_function_privilege('anon',p,'EXECUTE')
 or not has_function_privilege('service_role',p,'EXECUTE') then raise exception 'GOOGLE_WRITER_ACL_DRIFT';end if;
 def:=replace(def,chr(13)||chr(10),chr(10));
 pos:=strpos(def,anchor);
 if pos=0 then raise exception 'GOOGLE_WRITER_ANCHOR';end if;
 def:=substr(def,1,pos+6)||' perform private.apple_settlement_account_guard_candidate(p_account_id);'||chr(10)||substr(def,pos+7);
 execute def;
end $patch$;
-- Review all direct service paths before approving this change.
revoke insert,update,delete,truncate on private.google_play_purchases_v1 from public,anon,authenticated,service_role;
do $acl$
begin
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) r
 where has_any_column_privilege(r,'private.google_play_purchases_v1','INSERT,UPDATE')
 or has_table_privilege(r,'private.google_play_purchases_v1','DELETE,TRUNCATE'))
 then raise exception 'GOOGLE_DIRECT_WRITE_REMAINS';end if;
end $acl$;
create trigger commerce_replay_google_guard_candidate before insert or update on private.google_play_purchases_v1
 for each row execute function private.commerce_replay_guard_row_candidate();
create trigger commerce_replay_apple_guard_candidate before insert or update on private.apple_transactions_candidate
 for each row execute function private.commerce_replay_guard_row_candidate();
