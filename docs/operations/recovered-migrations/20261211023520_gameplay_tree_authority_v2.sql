-- RECOVERED PRODUCTION HISTORY — REVIEW ONLY. DO NOT REPLAY.
-- Source: supabase_migrations.schema_migrations, production version 20261211023520.
-- Original recorded SQL follows unchanged.
-- Release candidate: service-only saved Stat Tree read plus gameplay CAS fence.
-- No activation, backfill, equipment, balances or combat rewards modified.
-- The save endpoint already serializes choice changes using the account lock
-- and locks the authoritative game row before inserting/updating a build.
-- Advance its revision in the SAME transaction: any gameplay calculation
-- started with the old tree/save pair must lose the existing gameplay CAS.
create or replace function private.fence_gameplay_tree_revision_v2()
returns trigger language plpgsql security definer set search_path=pg_catalog,public,private as $$
begin
 if tg_op='UPDATE' then
  if new.account_id<>old.account_id or new.character_id<>old.character_id or new.revision<>old.revision+1 then
   raise exception 'choice_tree_revision_invalid';
  end if;
 elsif new.revision<>1 then
  raise exception 'choice_tree_revision_invalid';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('party-account:'||new.account_id::text,0));
 update public.online_game_states set revision=revision+1
 where account_id=new.account_id and revision>=1 and revision<9007199254740990;
 if not found then raise exception 'choice_tree_gameplay_fence_missing'; end if;
 return new;
end $$;
revoke all on function private.fence_gameplay_tree_revision_v2() from public,anon,authenticated,service_role;
create trigger choice_tree_gameplay_revision_fence_v2
 after insert or update on private.combat_v2_choice_loadouts_review_v1
 for each row execute function private.fence_gameplay_tree_revision_v2();

-- Read the tree and game revision from one MVCC snapshot. A concurrent choice
-- save changes the game revision, so the existing commit CAS rejects stale
-- computations. No user supplied effects, no new reward writer.
create or replace function public.read_gameplay_tree_server_v2(p_account_id uuid,p_character_id uuid,p_expected_version bigint)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,private as $$
declare result jsonb;
begin
 select jsonb_build_object('accountId',g.account_id,'characterId',g.character_id,
  'gameRevision',g.revision,'buildRevision',b.revision,
  'classId',c.class_id,'characterLevel',c.level,'policyVersion',b.state->>'policyVersion',
  -- Only the explicitly selected combat slot can supply skill identities.
  -- Equipment is already resolved from the actual equipped gameplay state.
  'skills',case when b.state#>'{builds,selectedSlot}'='0'::jsonb then
    (b.state#>'{builds,presets,0,selected}') - 'equipment'
   else null end,
  'slotEmpty',coalesce(b.state#>'{builds,presets,0}'='null'::jsonb and b.state#>'{trees,0}'='null'::jsonb and b.state#>'{builds,selectedSlot}'='null'::jsonb,false),
  'nodes',case when b.revision is null then null
   when b.state#>'{builds,selectedSlot}'='1'::jsonb or b.state#>'{builds,presets,0}' is null then 'false'::jsonb
   when b.state#>'{builds,presets,0}'='null'::jsonb and b.state#>'{trees,0}'='null'::jsonb and b.state#>'{builds,selectedSlot}'='null'::jsonb then null
   else b.state#>'{trees,0}' end)
 into result from public.online_game_states g
 join public.characters c on c.id=g.character_id and c.account_id=g.account_id
 left join private.combat_v2_choice_loadouts_review_v1 b on b.character_id=c.id and b.account_id=c.account_id
 where g.account_id=p_account_id and g.character_id=p_character_id and g.revision=p_expected_version
  and g.state#>>'{character,id}'=p_character_id::text and g.state#>>'{character,classId}'=c.class_id;
 if result is null then raise exception 'stale_state'; end if;
 return result;
end $$;
revoke all on function public.read_gameplay_tree_server_v2(uuid,uuid,bigint) from public,anon,authenticated;
grant execute on function public.read_gameplay_tree_server_v2(uuid,uuid,bigint) to service_role;

-- Existing regional reservation and tonic transaction remain the sole writers.
-- Serialize with their existing regional lock first; keep the game row locked
-- until the immutable player snapshot commits. A retry returns the prior receipt.
create or replace function public.reserve_regional_combat_tree_server_v2(
 p_account_id uuid,p_character_id uuid,p_request_id text,p_request_hash text,
 p_receipt_id uuid,p_encounter_id text,p_zone_id text,p_encounter_kind text,p_content_id text,
 p_server_seed text,p_player_definition jsonb,p_expected_version bigint,p_tonic_id text
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public,private as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('regional-combat:'||p_account_id::text,0));
 if not exists(select 1 from public.regional_combat_receipts_v1 r where r.account_id=p_account_id and r.request_id=p_request_id) then
  perform 1 from public.online_game_states g where g.account_id=p_account_id and g.character_id=p_character_id and g.revision=p_expected_version for update;
  if not found then raise exception 'stale_state'; end if;
 end if;
 if p_tonic_id is not null then
  return public.reserve_regional_combat_with_tonic_server_v1(p_account_id,p_character_id,p_request_id,p_request_hash,p_receipt_id,p_encounter_id,p_zone_id,p_encounter_kind,p_content_id,p_server_seed,p_player_definition,p_tonic_id);
 end if;
 return public.reserve_regional_combat_server_v1(p_account_id,p_character_id,p_request_id,p_request_hash,p_receipt_id,p_encounter_id,p_zone_id,p_encounter_kind,p_content_id,p_server_seed,p_player_definition);
end $$;
revoke all on function public.reserve_regional_combat_tree_server_v2(uuid,uuid,text,text,uuid,text,text,text,text,text,jsonb,bigint,text) from public,anon,authenticated;
grant execute on function public.reserve_regional_combat_tree_server_v2(uuid,uuid,text,text,uuid,text,text,text,text,text,jsonb,bigint,text) to service_role;
