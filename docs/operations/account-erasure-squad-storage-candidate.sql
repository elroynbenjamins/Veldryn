-- REVIEW ONLY. Read-only dependency checks; no deletion or reward mutation.
-- Requires complete writer drain; metadata absence is not external storage proof.
create function private.erasure_squad_inventory_candidate(a uuid)
returns jsonb language plpgsql volatile security invoker
set search_path='' set row_security=off as $$
declare j jsonb;
begin
 if a is null then raise exception 'INVALID_ERASURE_ACCOUNT';end if;
 lock table public.characters,public.account_squad_members,public.account_squads,
 public.squad_api_receipts,public.squad_arena_defenses,public.squad_arena_matches,
 public.squad_arena_reward_claims,public.squad_arena_reward_entitlements,
 public.squad_arena_season_accounts,public.squad_arena_seasons,public.squad_loadout_history,
 public.squad_loadouts,public.squad_trial_floor_results,public.squad_trial_runs in share mode nowait;
 if (select count(*) from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
 where n.nspname in ('public','private') and c.relkind in ('r','p') and c.relname ~ '^(account_squad|squad_)')<>13
 then raise exception 'ERASURE_SQUAD_SCHEMA_REVIEW';end if;
 j:=jsonb_build_object(
 'squads',(select count(*) from public.account_squads where account_id=a),
 'formationMembers',(select count(*) from public.account_squad_members m where exists(select 1 from public.account_squads s where s.id=m.squad_id and s.account_id=a) or exists(select 1 from public.characters c where c.id=m.character_id and c.account_id=a)),
 'foreignFormationMembers',(select count(*) from public.account_squad_members m join public.characters c on c.id=m.character_id join public.account_squads s on s.id=m.squad_id where c.account_id=a and s.account_id<>a),
 'loadouts',(select count(*) from public.squad_loadouts l join public.account_squads s on s.id=l.squad_id where s.account_id=a),
 'loadoutHistory',(select count(*) from public.squad_loadout_history l join public.account_squads s on s.id=l.squad_id where s.account_id=a),
 'defenses',(select count(*) from public.squad_arena_defenses d where d.account_id=a or exists(select 1 from public.account_squads s where s.id=d.squad_id and s.account_id=a)),
 'matches',(select count(*) from public.squad_arena_matches where attacker_account_id=a or defender_account_id=a),
 'unclaimedRewards',(select count(*) from public.squad_arena_reward_entitlements where account_id=a and claimed_at is null),
 'claimedEntitlements',(select count(*) from public.squad_arena_reward_entitlements where account_id=a and claimed_at is not null),
 'rewardClaims',(select count(*) from public.squad_arena_reward_claims where account_id=a),
 'seasonAccounts',(select count(*) from public.squad_arena_season_accounts where account_id=a),
 'activeTrials',(select count(*) from public.squad_trial_runs t where t.status='active' and (t.account_id=a or exists(select 1 from public.account_squads s where s.id=t.squad_id and s.account_id=a))),
 'historicalTrials',(select count(*) from public.squad_trial_runs t where t.status<>'active' and (t.account_id=a or exists(select 1 from public.account_squads s where s.id=t.squad_id and s.account_id=a))),
 'trialFloors',(select count(*) from public.squad_trial_floor_results f join public.squad_trial_runs t on t.id=f.run_id where t.account_id=a or exists(select 1 from public.account_squads s where s.id=t.squad_id and s.account_id=a)),
 'receipts',(select count(*) from public.squad_api_receipts where account_id=a));
 return j;
end $$;
revoke all on function private.erasure_squad_inventory_candidate(uuid) from public,anon,authenticated,service_role;

create function private.erasure_storage_inventory_candidate(a uuid)
returns jsonb language plpgsql volatile security invoker
set search_path='' set row_security=off as $$
begin
 if a is null then raise exception 'INVALID_ERASURE_ACCOUNT';end if;
 -- Storage metadata must remain read-only. No table locks or SQL mutations
 -- against managed storage. Worker drain and upload fencing are prerequisites.
 if exists(select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
 join pg_catalog.pg_attribute x on x.attrelid=c.oid where n.nspname='storage' and c.relkind in ('r','p') and x.attnum>0 and not x.attisdropped
 and x.attname in ('owner','owner_id','account_id','user_id') and c.relname not in ('objects','buckets','s3_multipart_uploads','s3_multipart_uploads_parts'))
 then raise exception 'ERASURE_STORAGE_SCHEMA_REVIEW';end if;
 return jsonb_build_object(
 'objects',(select count(*) from storage.objects where owner=a or owner_id=a::text),
 'archivedVersions',(select count(*) from storage.objects where (owner=a or owner_id=a::text) and archived_at is not null),
 'deleteMarkers',(select count(*) from storage.objects where (owner=a or owner_id=a::text) and is_delete_marker),
 'ownedBuckets',(select count(*) from storage.buckets where owner=a or owner_id=a::text),
 'ambiguousOwnership',(select count(*) from storage.objects where (owner=a or owner_id=a::text) and owner is not null and owner_id is not null and owner::text<>owner_id),
 'sharedPaths',(select count(*) from storage.objects x where (x.owner=a or x.owner_id=a::text) and exists(select 1 from storage.objects y where y.bucket_id=x.bucket_id and y.name=x.name and y.id<>x.id and not (coalesce(y.owner=a,false) or coalesce(y.owner_id=a::text,false)))),
 'multipartUploads',(select count(*) from storage.s3_multipart_uploads where owner_id=a::text),
 'multipartParts',(select count(*) from storage.s3_multipart_uploads_parts p where p.owner_id=a::text or exists(select 1 from storage.s3_multipart_uploads u where u.id=p.upload_id and u.owner_id=a::text)));
end $$;
revoke all on function private.erasure_storage_inventory_candidate(uuid) from public,anon,authenticated,service_role;

create function private.erasure_require_squad_storage_clear_candidate(a uuid)
returns void language plpgsql volatile security invoker set search_path='' as $$
begin
 if exists(select 1 from jsonb_each_text(private.erasure_squad_inventory_candidate(a)) x where x.value::bigint<>0)
 then raise exception 'ERASURE_SQUAD_SETTLEMENT_REQUIRED';end if;
 if exists(select 1 from jsonb_each_text(private.erasure_storage_inventory_candidate(a)) x where x.value::bigint<>0)
 then raise exception 'ERASURE_STORAGE_SETTLEMENT_REQUIRED';end if;
end $$;
revoke all on function private.erasure_require_squad_storage_clear_candidate(uuid) from public,anon,authenticated,service_role;
