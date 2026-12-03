-- Rollback-only: clone setup, install schema-remapped candidate, then test.
create schema erasure_squad_fixture;
create schema erasure_storage_fixture;
create schema erasure_squad_private;
create table erasure_squad_fixture.characters (like public.characters including defaults including constraints including indexes);
create table erasure_squad_fixture.account_squad_members (like public.account_squad_members including defaults including constraints including indexes);
create table erasure_squad_fixture.account_squads (like public.account_squads including defaults including constraints including indexes);
create table erasure_squad_fixture.squad_api_receipts (like public.squad_api_receipts including defaults including constraints including indexes);
create table erasure_squad_fixture.squad_arena_defenses (like public.squad_arena_defenses including defaults including constraints including indexes);
create table erasure_squad_fixture.squad_arena_matches (like public.squad_arena_matches including defaults including constraints including indexes);
create table erasure_squad_fixture.squad_arena_reward_claims (like public.squad_arena_reward_claims including defaults including constraints including indexes);
create table erasure_squad_fixture.squad_arena_reward_entitlements (like public.squad_arena_reward_entitlements including defaults including constraints including indexes);
create table erasure_squad_fixture.squad_arena_season_accounts (like public.squad_arena_season_accounts including defaults including constraints including indexes);
create table erasure_squad_fixture.squad_arena_seasons (like public.squad_arena_seasons including defaults including constraints including indexes);
create table erasure_squad_fixture.squad_loadout_history (like public.squad_loadout_history including defaults including constraints including indexes);
create table erasure_squad_fixture.squad_loadouts (like public.squad_loadouts including defaults including constraints including indexes);
create table erasure_squad_fixture.squad_trial_floor_results (like public.squad_trial_floor_results including defaults including constraints including indexes);
create table erasure_squad_fixture.squad_trial_runs (like public.squad_trial_runs including defaults including constraints including indexes);
create table erasure_storage_fixture.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,owner uuid,owner_id text,archived_at timestamptz,is_delete_marker boolean not null default false);
create table erasure_storage_fixture.buckets(id text primary key,owner uuid,owner_id text);
create table erasure_storage_fixture.s3_multipart_uploads(id text primary key,owner_id text);
create table erasure_storage_fixture.s3_multipart_uploads_parts(id uuid primary key default gen_random_uuid(),upload_id text,owner_id text);

-- INSERT schema-remapped candidate here.
do $test$
declare a uuid:='d38e0000-1212-4c33-9abc-000000000161'; b uuid:='d38e0000-1212-4c33-9abc-000000000162'; c uuid:='d38e0000-1212-4c33-9abc-000000000163'; ch uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); t uuid:=gen_random_uuid(); j jsonb; denied boolean:=false;
begin
 insert into erasure_squad_fixture.characters(id,account_id,name,class_id) values(ch,a,'Synthetic','test');
 insert into erasure_squad_fixture.account_squads(id,account_id,mode) values(s,b,'arena'),(t,a,'trial');
 insert into erasure_squad_fixture.account_squad_members(squad_id,character_id,slot,position) values(s,ch,1,'front');
 insert into erasure_squad_fixture.squad_trial_runs(account_id,squad_id,season_key,status,alive_character_ids) values(a,t,'synthetic','active','[]');
 insert into erasure_squad_fixture.squad_arena_matches(season_id,attacker_account_id,defender_account_id,attacker_squad_version,defender_squad_version,seed_hash,result,attacker_rating_before,defender_rating_before,attacker_rating_delta,defender_rating_delta) values('synthetic',b,a,1,1,'test','{}',1000,1000,10,-10);
 insert into erasure_squad_fixture.squad_arena_reward_entitlements(season_id,account_id,kind,reward_tier,source_id) values('synthetic',a,'ranked_win',1,'synthetic'),('synthetic',b,'defense_win',1,'synthetic');
 j:=erasure_squad_private.erasure_squad_inventory_candidate(a);
 if j->>'foreignFormationMembers'<>'1' or j->>'activeTrials'<>'1' or j->>'matches'<>'1' or j->>'unclaimedRewards'<>'1' then raise exception 'SQUAD_SCAN';end if;
 begin perform erasure_squad_private.erasure_require_squad_storage_clear_candidate(a);exception when raise_exception then denied:=sqlerrm='ERASURE_SQUAD_SETTLEMENT_REQUIRED';end;
 if not denied then raise exception 'SQUAD_BYPASS';end if;
 perform erasure_squad_private.erasure_require_squad_storage_clear_candidate(c);
 insert into erasure_storage_fixture.buckets values('synthetic',null,null);
 insert into erasure_storage_fixture.objects(bucket_id,name,owner,owner_id,archived_at) values('synthetic','path',c,c::text,now()),('synthetic','path',b,b::text,null),('synthetic','conflict',c,b::text,null);
 insert into erasure_storage_fixture.objects(bucket_id,name,owner_id,is_delete_marker) values('synthetic','marker',c::text,true);
 insert into erasure_storage_fixture.s3_multipart_uploads values('synthetic-upload',c::text);
 insert into erasure_storage_fixture.s3_multipart_uploads_parts(upload_id) values('synthetic-upload');
 j:=erasure_squad_private.erasure_storage_inventory_candidate(c);
 if j->>'objects'<>'3' or j->>'archivedVersions'<>'1' or j->>'deleteMarkers'<>'1' or j->>'sharedPaths'<>'1' or j->>'ambiguousOwnership'<>'1' or j->>'multipartUploads'<>'1' or j->>'multipartParts'<>'1' then raise exception 'STORAGE_SCAN';end if;
 denied:=false;begin perform erasure_squad_private.erasure_require_squad_storage_clear_candidate(c);exception when raise_exception then denied:=sqlerrm='ERASURE_STORAGE_SETTLEMENT_REQUIRED';end;
 if not denied then raise exception 'STORAGE_BYPASS';end if;
 if (select count(*) from erasure_squad_fixture.squad_arena_matches where attacker_account_id=b)<>1 or (select count(*) from erasure_squad_fixture.squad_arena_reward_entitlements where account_id=b)<>1 or (select count(*) from erasure_storage_fixture.objects where owner=b)<>1 then raise exception 'COUNTERPARTY_CHANGED';end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,'erasure_squad_private.erasure_require_squad_storage_clear_candidate(uuid)','EXECUTE') or has_function_privilege(x,'erasure_squad_private.erasure_storage_inventory_candidate(uuid)','EXECUTE')) then raise exception 'ACL';end if;
end $test$;
select true as assertions_passed;
