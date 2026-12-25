-- RECOVERED PRODUCTION HISTORY — REVIEW ONLY. DO NOT REPLAY.
-- Source: supabase_migrations.schema_migrations, production version 20261211094659.
-- Original recorded SQL follows unchanged.
-- REVIEW CANDIDATE ONLY. Install before cutoff; run backfill separately.
-- Reuses the deployed realm duration extractor; no changes to gameplay or finalizer.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
do $$begin
 if clock_timestamp()>=timestamptz '2026-12-31 00:00+00' then raise exception 'chronicle_install_after_cutoff'; end if;
 if to_regprocedure('private.realm_activity_extract_online_v1(jsonb,timestamp with time zone)') is null then raise exception 'duration_extractor_missing'; end if;
 if exists(select 1 from private.remembrance_chronicle_snapshots where season_year=2026) then raise exception 'chronicle_already_frozen'; end if;
end$$;
create table private.remembrance_2026_extended_meta(
 singleton boolean primary key default true check(singleton),
 installed_at timestamptz not null default clock_timestamp(),
 duration_tracked_since timestamptz,
 crafting_tracked_since timestamptz,
 backfilled_at timestamptz,
 progress_seeded_at timestamptz
);
create table private.remembrance_2026_extended_receipts(
 account_id uuid not null references auth.users(id) on delete cascade,
 receipt_id text not null,
 settled_at timestamptz not null check(settled_at>=timestamptz '2026-01-01 00:00+00' and settled_at<timestamptz '2026-12-31 00:00+00'),
 durations_ms jsonb not null check(jsonb_typeof(durations_ms)='object'),
 crafting_actions bigint not null check(crafting_actions>=0),
 primary key(account_id,receipt_id)
);
create table private.remembrance_2026_extended_progress(
 account_id uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null,
 observed_at timestamptz not null check(observed_at<timestamptz '2026-12-31 00:00+00'),
 metrics jsonb not null check(jsonb_typeof(metrics)='object')
);
create table private.remembrance_2026_extended_errors(
 day date not null, source text not null, failures bigint not null default 0,
 primary key(day,source)
);
alter table private.remembrance_2026_extended_meta enable row level security;
alter table private.remembrance_2026_extended_receipts enable row level security;
alter table private.remembrance_2026_extended_progress enable row level security;
alter table private.remembrance_2026_extended_errors enable row level security;
revoke all on private.remembrance_2026_extended_meta,private.remembrance_2026_extended_receipts,private.remembrance_2026_extended_progress,private.remembrance_2026_extended_errors from public,anon,authenticated,service_role;

create function private.remembrance_extended_extract_2026(p_response jsonb,p_settled_at timestamptz)
returns table(durations_ms jsonb,crafting_actions bigint)
language sql stable set search_path='' as $$
 with d as (
  select activity_kind,sum(activity_ms)::bigint n
  from private.realm_activity_extract_online_v1(p_response,p_settled_at)
  where activity_kind in ('combat','mining','woodcutting','fishing','herbalism','smithing','cooking','tailoring','enchanting','alchemy','faith','training','exploration')
    and activity_ms>0 group by 1
 ), entries as (
  select value e from jsonb_array_elements(case
   when jsonb_typeof(p_response#>'{result,reward,activityResults}')='array'
   then case when jsonb_array_length(p_response#>'{result,reward,activityResults}')>0
     then p_response#>'{result,reward,activityResults}' else jsonb_build_array(p_response->'result') end
   else jsonb_build_array(p_response->'result') end)
 ), craft as (
  select coalesce(sum(case when jsonb_typeof(e#>'{reward,craftingActions}')='number'
    and e#>>'{reward,craftingActions}' ~ '^[0-9]{1,9}$'
    then (e#>>'{reward,craftingActions}')::bigint else 0 end),0)::bigint n
  from entries where e#>>'{activity,kind}' in ('processing','alchemy')
 )
 select coalesce((select jsonb_object_agg(activity_kind,n) from d),'{}'::jsonb),(select n from craft);
$$;

-- End-state counts, not lifetime acquisitions. The current character and all
-- stored otherCharacters are deduplicated. No names or inventory data retained.
create function private.remembrance_extended_progress_2026(p_state jsonb)
returns jsonb language sql immutable set search_path='' as $$
 with slots as (
  select p_state s,0::bigint ord union all select value,ordinality from jsonb_array_elements(
   case when jsonb_typeof(p_state->'otherCharacters')='array' then p_state->'otherCharacters' else '[]'::jsonb end) with ordinality
 ), chars as (
  select distinct on (s#>>'{character,id}') s from slots
   where jsonb_typeof(s->'character')='object' and nullif(s#>>'{character,id}','') is not null
   order by s#>>'{character,id}',ord
 ), pets as (
  select value #>> '{}' id from jsonb_array_elements(
   case when jsonb_typeof(p_state#>'{account,unlockedCosmeticPetIds}')='array' then p_state#>'{account,unlockedCosmeticPetIds}' else '[]'::jsonb end) where jsonb_typeof(value)='string'
  union select v.value #>> '{}' from chars cross join lateral jsonb_array_elements(
   case when jsonb_typeof(s#>'{character,ownedPetIds}')='array' then s#>'{character,ownedPetIds}' else '[]'::jsonb end) v where jsonb_typeof(v.value)='string'
 ), companions as (
  select distinct value #>> '{}' id from jsonb_array_elements(
   case when jsonb_typeof(p_state#>'{account,unlockedCombatCompanionIds}')='array' then p_state#>'{account,unlockedCombatCompanionIds}' else '[]'::jsonb end) where jsonb_typeof(value)='string'
 ), bosses as (
  select distinct v.value #>> '{}' id from chars cross join lateral jsonb_array_elements(
   case when jsonb_typeof(s->'defeatedBossIds')='array' then s->'defeatedBossIds' else '[]'::jsonb end) v where jsonb_typeof(v.value)='string'
 ), monsters as (
  select distinct v.value #>> '{}' id from chars cross join lateral jsonb_array_elements(
   case when jsonb_typeof(s->'unlockedMonsterIds')='array' then s->'unlockedMonsterIds' else '[]'::jsonb end) v where jsonb_typeof(v.value)='string'
 )
 select jsonb_strip_nulls(jsonb_build_object(
   'charactersOwned',case when jsonb_typeof(p_state->'otherCharacters')='array' and jsonb_typeof(p_state->'account')='object' then (select count(*) from chars) end,
   'highestCombatLevel',(select max(case when s#>>'{character,level}' ~ '^[0-9]{1,4}$' then (s#>>'{character,level}')::int end) from chars),
   'petsOwned',case when exists(select 1 from chars) and not exists(select 1 from chars where jsonb_typeof(s#>'{character,ownedPetIds}') is distinct from 'array') then (select count(*) from pets where id<>'') end,
   'companionsOwned',case when jsonb_typeof(p_state#>'{account,unlockedCombatCompanionIds}')='array' then (select count(*) from companions where id<>'') end,
   'uniqueBossesDefeated',case when exists(select 1 from chars) and not exists(select 1 from chars where jsonb_typeof(s->'defeatedBossIds') is distinct from 'array') then (select count(*) from bosses where id<>'') end,
   'uniqueMonstersUnlocked',case when exists(select 1 from chars) and not exists(select 1 from chars where jsonb_typeof(s->'unlockedMonsterIds') is distinct from 'array') then (select count(*) from monsters where id<>'') end));
$$;
create function private.remembrance_extended_receipt_trigger_2026()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.action<>'online_game_v1' or new.created_at<timestamptz '2026-01-01 00:00+00'
 or new.created_at>=timestamptz '2026-12-31 00:00+00' or clock_timestamp()>=timestamptz '2026-12-31 00:00+00'
 or not private.remembrance_eligible_receipt_account_2026(new.account_id) then return new; end if;
 insert into private.remembrance_2026_extended_receipts
 select new.account_id,new.idempotency_key,new.created_at,e.durations_ms,e.crafting_actions
 from private.remembrance_extended_extract_2026(new.response,new.created_at) e
 where e.durations_ms<>'{}'::jsonb or e.crafting_actions>0 on conflict do nothing;
 return new;
exception when others then
 begin
  insert into private.remembrance_2026_extended_errors as d(day,source,failures)
  values((clock_timestamp() at time zone 'UTC')::date,'receipt',1)
  on conflict(day,source) do update set failures=d.failures+1;
 exception when others then null;end;
 raise warning 'Chronicle extended receipt capture failed: %',sqlstate;
 return new;
end$$;
create function private.remembrance_extended_state_trigger_2026()
returns trigger language plpgsql security definer set search_path='' as $$
declare observed timestamptz:=clock_timestamp();
begin
 if observed>=timestamptz '2026-12-31 00:00+00'
 or not private.remembrance_eligible_receipt_account_2026(new.account_id) then return new;end if;
 insert into private.remembrance_2026_extended_progress as p
 values(new.account_id,new.revision,observed,private.remembrance_extended_progress_2026(new.state))
 on conflict(account_id) do update set revision=excluded.revision,observed_at=excluded.observed_at,metrics=excluded.metrics
 where excluded.observed_at>=p.observed_at;
 return new;
exception when others then
 begin
  insert into private.remembrance_2026_extended_errors as d(day,source,failures)
  values((clock_timestamp() at time zone 'UTC')::date,'state',1)
  on conflict(day,source) do update set failures=d.failures+1;
 exception when others then null;end;
 raise warning 'Chronicle extended state capture failed: %',sqlstate;
 return new;
end$$;
create function private.backfill_remembrance_extended_2026()
returns bigint language plpgsql security definer set search_path='' as $$
declare n bigint;started timestamptz:=clock_timestamp(); earliest_duration timestamptz; earliest_crafting timestamptz;
begin
 if started>=timestamptz '2026-12-31 00:00+00' then raise exception 'chronicle_backfill_after_cutoff';end if;
 perform 1 from private.remembrance_2026_extended_meta where singleton for update;
 with retained as materialized (
  select r.account_id,r.idempotency_key,r.created_at,e.durations_ms,e.crafting_actions
  from public.server_action_receipts r cross join lateral private.remembrance_extended_extract_2026(r.response,r.created_at) e
  where r.action='online_game_v1' and r.created_at>=timestamptz '2026-01-01 00:00+00'
  and r.created_at<=started and private.remembrance_eligible_receipt_account_2026(r.account_id)
 ), added as (
  insert into private.remembrance_2026_extended_receipts
  select account_id,idempotency_key,created_at,durations_ms,crafting_actions from retained
  where durations_ms<>'{}'::jsonb or crafting_actions>0 on conflict do nothing returning 1
 )
 select (select count(*) from added),(select min(created_at) from retained where durations_ms<>'{}'::jsonb),(select min(created_at) from retained where crafting_actions>0) into n,earliest_duration,earliest_crafting;
 if clock_timestamp()>=timestamptz '2026-12-31 00:00+00' then raise exception 'chronicle_backfill_after_cutoff';end if;
 update private.remembrance_2026_extended_meta set duration_tracked_since=least(coalesce(duration_tracked_since,installed_at),coalesce(earliest_duration,installed_at)),crafting_tracked_since=least(coalesce(crafting_tracked_since,installed_at),coalesce(earliest_crafting,installed_at)),backfilled_at=clock_timestamp() where singleton;
 return n;
end$$;
-- Separate transaction: never hold receipt-ledger locks while seeding state rows.
create function private.seed_remembrance_extended_progress_2026()
returns bigint language plpgsql security definer set search_path='' as $$
declare n bigint;started timestamptz:=clock_timestamp();
begin
 if started>=timestamptz '2026-12-31 00:00+00' then raise exception 'chronicle_seed_after_cutoff';end if;
 perform 1 from private.remembrance_2026_extended_meta where singleton for update;
 insert into private.remembrance_2026_extended_progress as p
 select s.account_id,s.revision,s.updated_at,private.remembrance_extended_progress_2026(s.state)
 from public.online_game_states s where s.updated_at<=started and private.remembrance_eligible_receipt_account_2026(s.account_id)
 on conflict(account_id) do update set revision=excluded.revision,observed_at=excluded.observed_at,metrics=excluded.metrics
 where excluded.observed_at>p.observed_at and excluded.revision>=p.revision;
 get diagnostics n=row_count;
 if clock_timestamp()>=timestamptz '2026-12-31 00:00+00' then raise exception 'chronicle_seed_after_cutoff';end if;
 update private.remembrance_2026_extended_meta set progress_seeded_at=clock_timestamp() where singleton;
 return n;
end$$;
revoke all on function private.remembrance_extended_extract_2026(jsonb,timestamptz),private.remembrance_extended_progress_2026(jsonb),private.remembrance_extended_receipt_trigger_2026(),private.remembrance_extended_state_trigger_2026(),private.backfill_remembrance_extended_2026(),private.seed_remembrance_extended_progress_2026() from public,anon,authenticated,service_role;
-- Bounded install, never run history scans while holding these locks.
lock table public.online_game_states,public.server_action_receipts in share row exclusive mode;
do $$begin
 if clock_timestamp()>=timestamptz '2026-12-31 00:00+00' then raise exception 'chronicle_install_after_cutoff';end if;
end$$;
insert into private.remembrance_2026_extended_meta(singleton) values(true);
create trigger remembrance_extended_state_2026 after insert or update of state,revision on public.online_game_states
 for each row execute function private.remembrance_extended_state_trigger_2026();
create trigger remembrance_extended_receipt_2026 after insert on public.server_action_receipts
 for each row when(new.action='online_game_v1') execute function private.remembrance_extended_receipt_trigger_2026();
commit;
