-- STAGING CANDIDATE ONLY. Not in the automatic migration directory.
-- Requires disposable Postgres validation, receipt retention audit, QA filtering,
-- lock/load benchmark and approved deployment before promotion.
-- Counts verified online settlement outputs, NOT all in-game activity.
begin;
-- Abort rather than hold up gameplay if the short trigger-install lock cannot be acquired.
set local lock_timeout = '2s';
set local statement_timeout = '30s';

create table private.remembrance_2026_capture (
 singleton boolean primary key default true check(singleton),
 tracked_since timestamptz not null,
 installed_at timestamptz not null default clock_timestamp(),
 backfilled_at timestamptz,
 check(tracked_since < timestamptz '2026-12-31 00:00:00+00')
);
create table private.remembrance_2026_receipt_totals (
 account_id uuid not null references auth.users(id) on delete cascade,
 action text not null,
 receipt_id text not null,
 settled_at timestamptz not null,
 monsters bigint not null check(monsters>=0),
 ore bigint not null check(ore>=0),
 wood bigint not null check(wood>=0),
 fish bigint not null check(fish>=0),
 herbs bigint not null check(herbs>=0),
 primary key(account_id,action,receipt_id),
 check(settled_at>=timestamptz '2026-01-01 00:00:00+00' and settled_at<timestamptz '2026-12-31 00:00:00+00')
);
create index remembrance_2026_receipt_account_time on private.remembrance_2026_receipt_totals(account_id,settled_at);

create table private.remembrance_chronicle_snapshots (
 account_id uuid not null references auth.users(id) on delete cascade,
 season_year integer not null check(season_year=2026),
 cutoff_at timestamptz not null check(cutoff_at=timestamptz '2026-12-31 00:00:00+00'),
 account_created_at timestamptz not null check(account_created_at<cutoff_at),
 captured_at timestamptz not null check(captured_at>=cutoff_at),
 metrics jsonb not null check(jsonb_typeof(metrics)='array'),
 primary key(account_id,season_year)
);
alter table private.remembrance_2026_capture enable row level security;
alter table private.remembrance_2026_receipt_totals enable row level security;
alter table private.remembrance_chronicle_snapshots enable row level security;
revoke all on private.remembrance_2026_capture, private.remembrance_2026_receipt_totals, private.remembrance_chronicle_snapshots from public,anon,authenticated,service_role;

-- Explicit canonical primary resources from current GATHERING/HERB_NODES.
-- Never use broad suffix filters or count incidental rare loot as fish.
create function private.remembrance_extract_online_2026(p_response jsonb)
returns table(monsters bigint,ore bigint,wood bigint,fish bigint,herbs bigint)
language plpgsql immutable set search_path='' as $$
declare
 result jsonb:=p_response->'result';
 segment jsonb; reward jsonb; kind text; item jsonb; item_id text; raw text; n bigint;
begin
 monsters:=0;ore:=0;wood:=0;fish:=0;herbs:=0;
 if jsonb_typeof(result) is distinct from 'object' then return next;return;end if;
 for segment in select value from jsonb_array_elements(
  case when jsonb_typeof(result#>'{reward,activityResults}')='array'
    and jsonb_array_length(case when jsonb_typeof(result#>'{reward,activityResults}')='array' then result#>'{reward,activityResults}' else '[]'::jsonb end)>0
  then result#>'{reward,activityResults}'
  else jsonb_build_array(jsonb_build_object('activity',result->'activity','reward',result->'reward')) end)
 loop
  -- No fallback to the next queued activity: ambiguous historical segments are omitted.
  kind:=segment#>>'{activity,kind}';reward:=segment->'reward';
  if kind='combat' then
   raw:=reward->>'kills';
   if raw ~ '^[0-9]{1,12}$' then monsters:=monsters+raw::bigint;end if;
  elsif kind in ('mining','woodcutting','fishing','herbalism') then
   for item in select value from jsonb_array_elements(case when jsonb_typeof(reward->'items')='array' then reward->'items' else '[]'::jsonb end)
   loop
    item_id:=item->>'itemId';raw:=item->>'quantity';
    if raw is null or raw !~ '^[0-9]{1,12}$' then continue;end if;
    n:=raw::bigint;
    if kind='mining' and item_id in ('COPPER_ORE','ASTER_IRON_ORE','OATHSTONE_ORE','ECHO_QUARTZ','SUNSTONE_ORE','FROSTIRON','BLACKGLASS_ORE') then ore:=ore+n;
    elsif kind='woodcutting' and item_id in ('GREENWOOD_LOG','IRONWOOD_LOG','CROWNWOOD_LOG','DUNEWOOD','WHITEPINE_LOG','CINDERWOOD_LOG') then wood:=wood+n;
    elsif kind='fishing' and item_id in ('MEADOW_PERCH','SILVERFIN','RIVER_EEL','ROOTSTREAM_TROUT','OATHSCALE_PIKE','CAVE_LOACH','CROWN_CARP','OASIS_CARP','GLASSFIN','ICEFIN','EMBERFIN') then fish:=fish+n;
    elsif kind='herbalism' and item_id in ('DEWLEAF','RIVER_MINT','IRONBLOOM','CAVELICHEN','CROWN_SAGE','OATHBLOSSOM','SUNSCALE','FROSTBLOOM','WINTERMINT','ASHEN_MYRRH') then herbs:=herbs+n;
    end if;
   end loop;
  end if;
 end loop;
 -- Boss victories, co-op and other reward paths intentionally omitted until attribution is audited.
 return next;
end $$;

-- Existing QA roles are excluded conservatively. Historical role changes are not
-- reconstructible from this check; release requires auditing QA receipt provenance.
create function private.remembrance_eligible_receipt_account_2026(p_account uuid)
returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from auth.users u where u.id=p_account
   and coalesce(u.raw_app_meta_data->>'admin_qa','false')<>'true'
   and not (coalesce(u.raw_app_meta_data->'roles','[]'::jsonb) ? 'admin_qa'))
$$;

create function private.remembrance_capture_online_2026()
returns trigger language plpgsql security definer set search_path='' as $$
declare d record;
begin
 if new.action<>'online_game_v1'
   or new.created_at<timestamptz '2026-01-01 00:00:00+00'
   or new.created_at>=timestamptz '2026-12-31 00:00:00+00'
   or clock_timestamp()>=timestamptz '2026-12-31 00:00:00+00'
   or not private.remembrance_eligible_receipt_account_2026(new.account_id)
 then return new;end if;
 select * into d from private.remembrance_extract_online_2026(new.response);
 if d.monsters+d.ore+d.wood+d.fish+d.herbs=0 then return new;end if;
 insert into private.remembrance_2026_receipt_totals(account_id,action,receipt_id,settled_at,monsters,ore,wood,fish,herbs)
 values(new.account_id,new.action,new.idempotency_key,new.created_at,d.monsters,d.ore,d.wood,d.fish,d.herbs)
 on conflict(account_id,action,receipt_id) do nothing;
 return new;
end $$;

-- Phase 2: recover retained history without locking out receipt inserts.
-- Called separately AFTER the phase-1 transaction commits. The same receipt key
-- makes concurrent trigger capture and repeated backfill idempotent.
create function private.backfill_remembrance_2026()
returns bigint language plpgsql security definer set search_path='' as $$
declare installed timestamptz; observed timestamptz; inserted bigint;
begin
 if clock_timestamp()>=timestamptz '2026-12-31 00:00:00+00' then raise exception 'chronicle_backfill_after_cutoff';end if;
 select installed_at into installed from private.remembrance_2026_capture where singleton for update;
 if not found then raise exception 'chronicle_capture_not_installed';end if;
 -- Serialize only with another backfill or finalizer, not with gameplay.
 -- Materialize compact extracted rows, NOT a second copy of full save JSON.
 with retained as materialized (
  select r.account_id,r.action,r.idempotency_key,r.created_at,d.monsters,d.ore,d.wood,d.fish,d.herbs
  from public.server_action_receipts r cross join lateral private.remembrance_extract_online_2026(r.response) d
  where r.action='online_game_v1' and r.created_at>=timestamptz '2026-01-01 00:00:00+00'
   and r.created_at<timestamptz '2026-12-31 00:00:00+00'
   and private.remembrance_eligible_receipt_account_2026(r.account_id)
 ), added as (
  insert into private.remembrance_2026_receipt_totals(account_id,action,receipt_id,settled_at,monsters,ore,wood,fish,herbs)
  select account_id,action,idempotency_key,created_at,monsters,ore,wood,fish,herbs from retained
  where monsters+ore+wood+fish+herbs>0
  on conflict(account_id,action,receipt_id) do nothing returning 1
 )
 select coalesce((select min(created_at) from retained),installed),(select count(*) from added) into observed,inserted;
 -- Do not certify a historical sweep that straddled the reveal cutoff.
 if clock_timestamp()>=timestamptz '2026-12-31 00:00:00+00' then raise exception 'chronicle_backfill_after_cutoff';end if;
 update private.remembrance_2026_capture set tracked_since=least(tracked_since,observed),backfilled_at=clock_timestamp() where singleton;
 return inserted;
end $$;

-- Phase 1: install the live trigger under a short bounded receipt-table lock.
-- No historical receipt scan under this lock. The DDL transaction commits
-- before backfill is invoked; any post-install receipt is captured atomically.
lock table public.server_action_receipts in share row exclusive mode;
do $$ begin
 if clock_timestamp()>=timestamptz '2026-12-31 00:00:00+00' then raise exception 'chronicle_install_after_cutoff';end if;
end $$;
insert into private.remembrance_2026_capture(singleton,tracked_since,installed_at)
select true,installed,installed from (select clock_timestamp() installed) t;
create trigger remembrance_capture_online_2026 after insert on public.server_action_receipts
for each row execute function private.remembrance_capture_online_2026();

-- Immutable materialization from the frozen receipt ledger. Finalize only after
-- cutoff, in a fresh READ COMMITTED transaction. Lock the receipt table to wait
-- for pre-cutoff insert transactions; post-cutoff trigger invocations are ignored.
-- Run via approved scheduler/operator, not a public RPC.
create function private.finalize_remembrance_chronicle_2026()
returns bigint language plpgsql security definer set search_path='' as $$
declare cutoff constant timestamptz:=timestamptz '2026-12-31 00:00:00+00'; captured timestamptz; inserted bigint; completed timestamptz;
begin
 if clock_timestamp()<cutoff then raise exception 'chronicle_before_cutoff';end if;
 select backfilled_at into completed from private.remembrance_2026_capture where singleton for update;
 if completed is null then raise exception 'chronicle_backfill_incomplete';end if;
 lock table public.server_action_receipts in share row exclusive mode;
 captured:=clock_timestamp();
 with totals as (
  select account_id,sum(monsters)::bigint monsters,sum(ore)::bigint ore,sum(wood)::bigint wood,sum(fish)::bigint fish,sum(herbs)::bigint herbs
  from private.remembrance_2026_receipt_totals where settled_at<cutoff group by account_id
 ), eligible as (
  select u.id,u.created_at,greatest(u.created_at,c.tracked_since,timestamptz '2026-01-01 00:00:00+00') tracked,
    t.monsters,t.ore,t.wood,t.fish,t.herbs
  from auth.users u cross join private.remembrance_2026_capture c
  left join totals t on t.account_id=u.id where u.created_at<cutoff
   and private.remembrance_eligible_receipt_account_2026(u.id)
 )
 insert into private.remembrance_chronicle_snapshots(account_id,season_year,cutoff_at,account_created_at,captured_at,metrics)
 select e.id,2026,cutoff,e.created_at,captured,coalesce((
  select jsonb_agg(jsonb_build_object('key',m.key,'value',m.value,'coverage','partial','trackedSinceMs',floor(extract(epoch from e.tracked)*1000)::bigint) order by m.key)
  from (values('monstersDefeated',e.monsters),('oreMined',e.ore),('woodCollected',e.wood),('fishCaught',e.fish),('herbsGathered',e.herbs)) m(key,value)
  where m.value>0 and e.tracked<cutoff
 ),'[]'::jsonb)
 from eligible e
 on conflict(account_id,season_year) do nothing;
 get diagnostics inserted=row_count;return inserted;
end $$;

-- No client grants; writer/reader access is introduced only after staging review.
revoke all on function private.remembrance_extract_online_2026(jsonb),
 private.remembrance_eligible_receipt_account_2026(uuid),private.remembrance_capture_online_2026(),
 private.backfill_remembrance_2026(),private.finalize_remembrance_chronicle_2026() from public,anon,authenticated,service_role;

commit;
