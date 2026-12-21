-- Account-wide Enchanting foundation.
-- Row shape copies Exploration (account_exploration_v1); the merge rule copies
-- Faith: xp is the sum, over unique characters, of the largest legitimate legacy
-- mirror, and the level is recomputed from that sum on the ordinary profession
-- curve. Legacy character skills[] rows are never rewritten.
--
-- Installing this migration changes nothing on its own: without a row in
-- public.account_enchanting_v1 the client keeps its character-local behaviour.

create or replace function public.enchanting_skill_level_from_xp_v1(p_xp bigint)
returns integer
language plpgsql
immutable
security invoker
set search_path=pg_catalog
as $$
declare
  v_level integer:=1;
  v_spent bigint:=0;
  v_need bigint;
begin
  if p_xp is null or p_xp<0 then raise exception 'INVALID_ENCHANTING_XP';end if;
  while v_level<100 loop
    v_need:=floor(floor(90*power(v_level::double precision,1.42)+v_level*35)*1.6)::bigint;
    if v_spent+v_need>p_xp then return v_level;end if;
    v_spent:=v_spent+v_need;
    v_level:=v_level+1;
  end loop;
  return 100;
end $$;

-- Cumulative XP at level 100 on the profession curve: the mastery ceiling the
-- merged ledger may never exceed.
create or replace function public.enchanting_mastery_xp_v1()
returns bigint
language sql
immutable
security invoker
set search_path=pg_catalog
as $$
 select coalesce(sum(floor(floor(90*power(l::double precision,1.42)+l*35)*1.6)::bigint),0)
 from generate_series(1,99) l
$$;

create table if not exists public.account_enchanting_v1(
 account_id uuid primary key references auth.users(id) on delete cascade,
 xp bigint not null check(xp>=0),
 level integer not null check(level between 1 and 100),
 source_character_ids uuid[] not null default '{}',
 -- Ownership lock: at most one character may hold the shared ledger at a time.
 owner_character_id uuid,
 owner_claimed_at timestamptz,
 migrated_at timestamptz not null,
 updated_at timestamptz not null default now(),
 check((owner_character_id is null)=(owner_claimed_at is null))
);

alter table public.account_enchanting_v1 enable row level security;
revoke all on public.account_enchanting_v1 from public,anon,authenticated;
grant select,insert,update,delete on public.account_enchanting_v1 to service_role;

-- One locked transaction per account. Blocks on in-flight Enchanting work so a
-- reservation can never be settled under a level it did not start with.
create or replace function public.enchanting_migrate_account_server_v1(p_account_id uuid,p_now timestamptz)
returns jsonb
language plpgsql
security invoker
set search_path=public,pg_temp
as $$
declare
 v_state jsonb;
 v_main jsonb;
 v_chars jsonb;
 v_char jsonb;
 v_skill jsonb;
 v_job jsonb;
 v_char_id uuid;
 v_xp bigint;
 v_mirror bigint;
 v_total_xp bigint:=0;
 v_sources uuid[]:='{}';
 v_count integer:=0;
 v_blocked uuid[]:='{}';
 v_cap bigint:=public.enchanting_mastery_xp_v1();
 v_existing public.account_enchanting_v1%rowtype;
begin
 if p_account_id is null or p_now is null then raise exception 'INVALID_MIGRATION_REQUEST';end if;
 perform pg_advisory_xact_lock(hashtextextended('enchanting-migrate:'||p_account_id::text,0));
 select * into v_existing from public.account_enchanting_v1 where account_id=p_account_id;
 if found then
  return jsonb_build_object('accountId',p_account_id,'alreadyMigrated',true,'xp',v_existing.xp,
   'level',v_existing.level,'characters',cardinality(v_existing.source_character_ids));
 end if;
 select state into strict v_state from public.online_game_states where account_id=p_account_id for update;

 -- Unclaimed Forge gem work and reserved Enchanting processing must settle first.
 for v_job in select value from jsonb_array_elements(
   case when jsonb_typeof(v_state#>'{account,equipmentCraftingQueue}')='array'
    then v_state#>'{account,equipmentCraftingQueue}' else '[]'::jsonb end) loop
  if v_job->>'recipeId' like 'gem_combine:%' or v_job->>'recipeId' like 'gem_refine:%' then
   v_blocked:=array_append(v_blocked,(v_job->>'ownerCharacterId')::uuid);
  end if;
 end loop;
 if v_state#>>'{activity,processing,skillId}'='enchanting' then
  v_blocked:=array_append(v_blocked,(v_state#>>'{character,id}')::uuid);
 end if;
 if cardinality(v_blocked)>0 then
  raise exception 'ENCHANTING_UNSETTLED_WORK: %',array_to_string(v_blocked,',');
 end if;

 v_main:=jsonb_build_object(
  'character',coalesce(v_state->'character','{}'::jsonb),
  'skills',coalesce(v_state->'skills','[]'::jsonb)
 );
 v_chars:=jsonb_build_array(v_main)||case when jsonb_typeof(v_state->'otherCharacters')='array' then v_state->'otherCharacters' else '[]'::jsonb end;
 for v_char in select value from jsonb_array_elements(v_chars) loop
  v_char_id:=(v_char#>>'{character,id}')::uuid;
  if v_char_id is null or v_char_id=any(v_sources) then raise exception 'INVALID_CHARACTER_SNAPSHOT';end if;
  if (v_char#>>'{activity,processing,skillId}')='enchanting' then
   raise exception 'ENCHANTING_UNSETTLED_WORK: %',v_char_id;
  end if;
  v_sources:=array_append(v_sources,v_char_id);v_count:=v_count+1;
  -- Faith's merge rule: the larger legitimate legacy mirror, once per character.
  -- A malformed legacy value must name its character: this runs for the whole
  -- roster in one pass, and a bare cast error would not say which save to fix.
  begin
   v_xp:=0;v_mirror:=coalesce((v_char#>>'{character,enchantingXp}')::bigint,0);
   for v_skill in select value from jsonb_array_elements(coalesce(v_char->'skills','[]'::jsonb)) loop
    if v_skill->>'skillId'='enchanting' then
     v_xp:=coalesce((v_skill->>'xp')::bigint,0);
     exit;
    end if;
   end loop;
  exception when invalid_text_representation or numeric_value_out_of_range then
   raise exception 'INVALID_ENCHANTING_XP: %',v_char_id;
  end;
  if v_xp<0 or v_mirror<0 or v_xp>v_cap or v_mirror>v_cap then raise exception 'INVALID_ENCHANTING_XP: %',v_char_id;end if;
  v_xp:=greatest(v_xp,v_mirror);
  v_total_xp:=least(v_cap,v_total_xp+v_xp);
 end loop;

 insert into public.account_enchanting_v1(account_id,xp,level,source_character_ids,migrated_at)
 values(p_account_id,v_total_xp,public.enchanting_skill_level_from_xp_v1(v_total_xp),v_sources,p_now);

 -- Install the read-only client mirror in the same transaction; legacy skills[]
 -- rows stay exactly as they were, on every character including parked ones.
 -- The revision must advance like every other server-side write to this row:
 -- the gameplay commit is a compare-and-swap on it, and without the bump a
 -- command loaded just before this ran would commit its older state over the
 -- mirror, leaving a ledger row that reports "already migrated" forever.
 update public.online_game_states
 set state=jsonb_set(
   jsonb_set(state,'{account,longTermAccountScopeId}',to_jsonb(p_account_id::text),true),
   '{account,enchantingProgress}',
   jsonb_build_object('version',1,'accountId',p_account_id::text,'xp',v_total_xp),true),
  revision=revision+1,updated_at=p_now
 where account_id=p_account_id;

 return jsonb_build_object('accountId',p_account_id,'alreadyMigrated',false,'xp',v_total_xp,
  'level',public.enchanting_skill_level_from_xp_v1(v_total_xp),'characters',v_count);
end $$;

-- Ownership lock. A second character cannot begin Enchanting work while another
-- holds the ledger; the holder may re-acquire its own lock idempotently.
create or replace function public.enchanting_acquire_owner_server_v1(p_account_id uuid,p_character_id uuid,p_now timestamptz)
returns jsonb
language plpgsql
security invoker
set search_path=public,pg_temp
as $$
declare v_row public.account_enchanting_v1%rowtype;
begin
 if p_account_id is null or p_character_id is null or p_now is null then raise exception 'INVALID_ENCHANTING_LOCK_REQUEST';end if;
 select * into strict v_row from public.account_enchanting_v1 where account_id=p_account_id for update;
 if v_row.owner_character_id is not null and v_row.owner_character_id<>p_character_id then
  raise exception 'ENCHANTING_LEDGER_BUSY: %',v_row.owner_character_id;
 end if;
 if not (p_character_id=any(v_row.source_character_ids)) then
  -- Characters created after migration join the ledger on first use.
  update public.account_enchanting_v1
  set source_character_ids=array_append(source_character_ids,p_character_id)
  where account_id=p_account_id;
 end if;
 update public.account_enchanting_v1
 set owner_character_id=p_character_id,owner_claimed_at=p_now,updated_at=p_now
 where account_id=p_account_id;
 -- The level a newly reserved activity freezes at.
 return jsonb_build_object('accountId',p_account_id,'ownerCharacterId',p_character_id,
  'xp',v_row.xp,'level',public.enchanting_skill_level_from_xp_v1(v_row.xp));
end $$;

create or replace function public.enchanting_release_owner_server_v1(p_account_id uuid,p_character_id uuid,p_now timestamptz)
returns jsonb
language plpgsql
security invoker
set search_path=public,pg_temp
as $$
declare v_row public.account_enchanting_v1%rowtype;
begin
 if p_account_id is null or p_character_id is null or p_now is null then raise exception 'INVALID_ENCHANTING_LOCK_REQUEST';end if;
 select * into strict v_row from public.account_enchanting_v1 where account_id=p_account_id for update;
 if v_row.owner_character_id is distinct from p_character_id then
  raise exception 'ENCHANTING_LEDGER_NOT_HELD';
 end if;
 update public.account_enchanting_v1
 set owner_character_id=null,owner_claimed_at=null,updated_at=p_now
 where account_id=p_account_id;
 return jsonb_build_object('accountId',p_account_id,'ownerCharacterId',null,'xp',v_row.xp,
  'level',public.enchanting_skill_level_from_xp_v1(v_row.xp));
end $$;

-- Monotonic reconcile of the authoritative row from a settled client state.
-- XP never moves backwards and never passes the mastery ceiling, so a replayed
-- or stale save cannot rewrite the ledger.
create or replace function public.enchanting_sync_from_state_server_v1(p_account_id uuid,p_now timestamptz)
returns jsonb
language plpgsql
security invoker
set search_path=public,pg_temp
as $$
declare
 v_row public.account_enchanting_v1%rowtype;
 v_state jsonb;
 v_claimed bigint;
 v_next bigint;
 v_cap bigint:=public.enchanting_mastery_xp_v1();
begin
 if p_account_id is null or p_now is null then raise exception 'INVALID_ENCHANTING_SYNC_REQUEST';end if;
 select * into strict v_row from public.account_enchanting_v1 where account_id=p_account_id for update;
 select state into strict v_state from public.online_game_states where account_id=p_account_id for update;
 if v_state#>>'{account,enchantingProgress,accountId}' is distinct from p_account_id::text then
  raise exception 'ENCHANTING_PROJECTION_SCOPE_MISMATCH';
 end if;
 v_claimed:=coalesce((v_state#>>'{account,enchantingProgress,xp}')::bigint,0);
 if v_claimed<0 then raise exception 'INVALID_ENCHANTING_XP';end if;
 v_next:=least(v_cap,greatest(v_row.xp,v_claimed));
 update public.account_enchanting_v1
 set xp=v_next,level=public.enchanting_skill_level_from_xp_v1(v_next),updated_at=p_now
 where account_id=p_account_id;
 -- Re-publish the mirror so a clamped or rejected client value cannot persist.
 -- Only a real change advances the revision, so the common in-step sync does
 -- not invalidate a gameplay command that is already in flight.
 update public.online_game_states
 set state=jsonb_set(state,'{account,enchantingProgress}',
   jsonb_build_object('version',1,'accountId',p_account_id::text,'xp',v_next),true),
  revision=revision+1,updated_at=p_now
 where account_id=p_account_id
  and state#>'{account,enchantingProgress}' is distinct from
   jsonb_build_object('version',1,'accountId',p_account_id::text,'xp',v_next);
 return jsonb_build_object('accountId',p_account_id,'xp',v_next,
  'level',public.enchanting_skill_level_from_xp_v1(v_next),'rejectedXp',greatest(0,v_claimed-v_next));
end $$;

create or replace function public.enchanting_snapshot_server_v1(p_account_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path=public,pg_temp
as $$
declare v_row public.account_enchanting_v1%rowtype;
begin
 select * into v_row from public.account_enchanting_v1 where account_id=p_account_id;
 if not found then return jsonb_build_object('accountId',p_account_id,'migrated',false);end if;
 return jsonb_build_object('accountId',v_row.account_id,'migrated',true,'xp',v_row.xp,'level',v_row.level,
  'ownerCharacterId',v_row.owner_character_id,'characters',cardinality(v_row.source_character_ids));
end $$;

revoke all on function public.enchanting_skill_level_from_xp_v1(bigint) from public,anon,authenticated;
revoke all on function public.enchanting_mastery_xp_v1() from public,anon,authenticated;
revoke all on function public.enchanting_migrate_account_server_v1(uuid,timestamptz) from public,anon,authenticated;
revoke all on function public.enchanting_acquire_owner_server_v1(uuid,uuid,timestamptz) from public,anon,authenticated;
revoke all on function public.enchanting_release_owner_server_v1(uuid,uuid,timestamptz) from public,anon,authenticated;
revoke all on function public.enchanting_sync_from_state_server_v1(uuid,timestamptz) from public,anon,authenticated;
revoke all on function public.enchanting_snapshot_server_v1(uuid) from public,anon,authenticated;
grant execute on function public.enchanting_skill_level_from_xp_v1(bigint) to service_role;
grant execute on function public.enchanting_mastery_xp_v1() to service_role;
grant execute on function public.enchanting_migrate_account_server_v1(uuid,timestamptz) to service_role;
grant execute on function public.enchanting_acquire_owner_server_v1(uuid,uuid,timestamptz) to service_role;
grant execute on function public.enchanting_release_owner_server_v1(uuid,uuid,timestamptz) to service_role;
grant execute on function public.enchanting_sync_from_state_server_v1(uuid,timestamptz) to service_role;
grant execute on function public.enchanting_snapshot_server_v1(uuid) to service_role;
