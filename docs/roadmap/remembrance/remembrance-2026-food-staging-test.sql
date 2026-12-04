-- Hosted staging rollback-only test. The installation body is deliberately identical to the candidate.
begin;
insert into auth.users(id,created_at,raw_app_meta_data) values ('c1c10000-0000-4000-8000-000000000001','2026-11-20 00:00+00','{}'),('c1c10000-0000-4000-8000-000000000002','2026-11-20 00:00+00','{"admin_qa":true}');
insert into public.server_action_receipts(account_id,action,idempotency_key,response,created_at) values
 ('c1c10000-0000-4000-8000-000000000001','online_game_v1','food-old','{"result":{"activity":{"kind":"combat"},"reward":{"foodConsumed":7,"kills":1}}}','2026-11-25 00:00+00');
-- CANDIDATE. Extend the existing private Chronicle capture without rewriting
-- its immutable receipts or adding an expensive historical scan under a lock.

set local lock_timeout='2s';
set local statement_timeout='30s';
do $$begin
 if clock_timestamp()>=timestamptz '2026-12-31 00:00:00+00' then raise exception 'food_install_after_cutoff';end if;
 if not exists(select 1 from private.remembrance_2026_capture where singleton and backfilled_at is not null) then raise exception 'base_capture_incomplete';end if;
 if exists(select 1 from private.remembrance_chronicle_snapshots where season_year=2026) then raise exception 'chronicle_already_frozen';end if;
end $$;
create table private.remembrance_2026_food_capture(
 singleton boolean primary key default true check(singleton),
 installed_at timestamptz not null,tracked_since timestamptz not null,
 backfilled_at timestamptz,check(tracked_since<timestamptz '2026-12-31 00:00:00+00')
);
create table private.remembrance_2026_food_receipts(
 account_id uuid not null references auth.users(id) on delete cascade,
 action text not null,receipt_id text not null,settled_at timestamptz not null,
 portions bigint not null check(portions>0),primary key(account_id,action,receipt_id),
 check(settled_at>=timestamptz '2026-01-01 00:00:00+00' and settled_at<timestamptz '2026-12-31 00:00:00+00')
);
alter table private.remembrance_2026_food_capture enable row level security;
alter table private.remembrance_2026_food_receipts enable row level security;
revoke all on private.remembrance_2026_food_capture,private.remembrance_2026_food_receipts from public,anon,authenticated,service_role;

-- Read only settled combat food counts. Nested activityResults take precedence
-- over their aggregate parent; missing fields are unknown, not zero.
create function private.remembrance_extract_food_2026(p_response jsonb)
returns bigint language sql immutable set search_path='' as $$
 select sum(case when jsonb_typeof(s.segment#>'{reward,foodConsumed}')='number'
 and s.segment#>>'{reward,foodConsumed}' ~ '^[0-9]{1,12}$'
 then (s.segment#>>'{reward,foodConsumed}')::bigint end)::bigint
 from jsonb_array_elements(case when jsonb_typeof(p_response#>'{result,reward,activityResults}')='array'
  and jsonb_array_length(case when jsonb_typeof(p_response#>'{result,reward,activityResults}')='array' then p_response#>'{result,reward,activityResults}' else '[]'::jsonb end)>0
  then p_response#>'{result,reward,activityResults}'
  else jsonb_build_array(jsonb_build_object('activity',p_response#>'{result,activity}','reward',p_response#>'{result,reward}')) end) s(segment)
 where s.segment#>>'{activity,kind}'='combat';
$$;
create function private.remembrance_capture_food_2026()
returns trigger language plpgsql security definer set search_path='' as $$
declare n bigint;
begin
 if new.action<>'online_game_v1'
 or new.created_at<timestamptz '2026-01-01 00:00:00+00'
 or new.created_at>=timestamptz '2026-12-31 00:00:00+00'
 or clock_timestamp()>=timestamptz '2026-12-31 00:00:00+00'
 or not private.remembrance_eligible_receipt_account_2026(new.account_id) then return new;end if;
 n:=private.remembrance_extract_food_2026(new.response);
 if n>0 then
  insert into private.remembrance_2026_food_receipts(account_id,action,receipt_id,settled_at,portions)
  values(new.account_id,new.action,new.idempotency_key,new.created_at,n)
  on conflict(account_id,action,receipt_id) do nothing;
 end if;
 return new;
end $$;
create function private.backfill_remembrance_food_2026()
returns bigint language plpgsql security definer set search_path='' as $$
declare installed timestamptz;observed timestamptz;inserted bigint;
begin
 if clock_timestamp()>=timestamptz '2026-12-31 00:00:00+00' then raise exception 'food_backfill_after_cutoff';end if;
 select installed_at into installed from private.remembrance_2026_food_capture where singleton for update;
 if not found then raise exception 'food_capture_not_installed';end if;
 with retained as materialized (
  select r.account_id,r.action,r.idempotency_key,r.created_at,private.remembrance_extract_food_2026(r.response) portions
  from public.server_action_receipts r where r.action='online_game_v1' and r.created_at>=timestamptz '2026-01-01 00:00:00+00'
   and r.created_at<timestamptz '2026-12-31 00:00:00+00' and private.remembrance_eligible_receipt_account_2026(r.account_id)
 ), added as (
  insert into private.remembrance_2026_food_receipts(account_id,action,receipt_id,settled_at,portions)
  select account_id,action,idempotency_key,created_at,portions from retained where portions>0
  on conflict(account_id,action,receipt_id) do nothing returning 1
 )
 select coalesce((select min(created_at) from retained where portions is not null),installed),(select count(*) from added) into observed,inserted;
 if clock_timestamp()>=timestamptz '2026-12-31 00:00:00+00' then raise exception 'food_backfill_after_cutoff';end if;
 update private.remembrance_2026_food_capture set tracked_since=least(tracked_since,observed),backfilled_at=clock_timestamp() where singleton;
 return inserted;
end $$;
-- Brief install lock only. Backfill is a separate transaction.
lock table public.server_action_receipts in share row exclusive mode;
insert into private.remembrance_2026_food_capture(singleton,installed_at,tracked_since)
select true,installed,installed from (select clock_timestamp() installed) t;
create trigger remembrance_capture_food_2026 after insert on public.server_action_receipts
for each row execute function private.remembrance_capture_food_2026();
create or replace function private.finalize_remembrance_chronicle_2026()
returns bigint language plpgsql security definer set search_path='' as $$
declare cutoff constant timestamptz:=timestamptz '2026-12-31 00:00:00+00'; captured timestamptz; inserted bigint; completed timestamptz;food_completed timestamptz;
begin
 if clock_timestamp()<cutoff then raise exception 'chronicle_before_cutoff';end if;
 select backfilled_at into completed from private.remembrance_2026_capture where singleton for update;
 if completed is null then raise exception 'chronicle_backfill_incomplete';end if;
 select backfilled_at into food_completed from private.remembrance_2026_food_capture where singleton for update;
 if food_completed is null then raise exception 'chronicle_food_backfill_incomplete';end if;
 lock table public.server_action_receipts in share row exclusive mode;
 captured:=clock_timestamp();
 with totals as (
  select account_id,sum(monsters)::bigint monsters,sum(ore)::bigint ore,sum(wood)::bigint wood,sum(fish)::bigint fish,sum(herbs)::bigint herbs
  from private.remembrance_2026_receipt_totals where settled_at<cutoff group by account_id
 ), food_totals as (
  select account_id,sum(portions)::bigint portions from private.remembrance_2026_food_receipts where settled_at<cutoff group by account_id
 ), eligible as (
  select u.id,u.created_at,greatest(u.created_at,c.tracked_since,timestamptz '2026-01-01 00:00:00+00') tracked,
    t.monsters,t.ore,t.wood,t.fish,t.herbs,f.portions,greatest(u.created_at,fc.tracked_since,timestamptz '2026-01-01 00:00:00+00') food_tracked
  from auth.users u cross join private.remembrance_2026_capture c
  cross join private.remembrance_2026_food_capture fc
  left join totals t on t.account_id=u.id left join food_totals f on f.account_id=u.id where u.created_at<cutoff
   and private.remembrance_eligible_receipt_account_2026(u.id)
 )
 insert into private.remembrance_chronicle_snapshots(account_id,season_year,cutoff_at,account_created_at,captured_at,metrics)
 select e.id,2026,cutoff,e.created_at,captured,coalesce((
  select jsonb_agg(jsonb_build_object('key',m.key,'value',m.value,'coverage','partial','trackedSinceMs',floor(extract(epoch from m.tracked)*1000)::bigint) order by m.key)
  from (values('monstersDefeated',e.monsters,e.tracked),('foodEaten',e.portions,e.food_tracked),('oreMined',e.ore,e.tracked),('woodCollected',e.wood,e.tracked),('fishCaught',e.fish,e.tracked),('herbsGathered',e.herbs,e.tracked)) m(key,value,tracked)
  where m.value>0 and m.tracked<cutoff
 ),'[]'::jsonb)
 from eligible e
 on conflict(account_id,season_year) do nothing;
 get diagnostics inserted=row_count;return inserted;
end $$;

revoke all on function private.remembrance_extract_food_2026(jsonb),private.remembrance_capture_food_2026(),private.backfill_remembrance_food_2026(),private.finalize_remembrance_chronicle_2026() from public,anon,authenticated,service_role;

insert into public.server_action_receipts(account_id,action,idempotency_key,response,created_at) values
 ('c1c10000-0000-4000-8000-000000000001','online_game_v1','food-live','{"result":{"activity":{"kind":"combat"},"reward":{"foodConsumed":999,"activityResults":[{"activity":{"kind":"combat"},"reward":{"foodConsumed":3,"kills":1}},{"activity":{"kind":"combat"},"reward":{"foodConsumed":5}},{"activity":{"kind":"mining"},"reward":{"foodConsumed":1000}}]}}}',clock_timestamp()),
 ('c1c10000-0000-4000-8000-000000000002','online_game_v1','food-qa','{"result":{"activity":{"kind":"combat"},"reward":{"foodConsumed":1000}}}',clock_timestamp()),
 ('c1c10000-0000-4000-8000-000000000001','online_game_v1','food-unknown','{"result":{"activity":{"kind":"combat"},"reward":{"foodConsumed":"4"}}}',clock_timestamp());
do $$declare a constant uuid:='c1c10000-0000-4000-8000-000000000001';begin
 if (select coalesce(sum(portions),0) from private.remembrance_2026_food_receipts where account_id=a)<>8 then raise exception 'live/nested capture wrong';end if;
 if private.backfill_remembrance_food_2026()<>1 then raise exception 'backfill not one';end if;
 if private.backfill_remembrance_food_2026()<>0 then raise exception 'duplicate backfill';end if;
 if (select sum(portions) from private.remembrance_2026_food_receipts where account_id=a)<>15 then raise exception 'food total wrong';end if;
 if exists(select 1 from private.remembrance_2026_food_receipts where account_id='c1c10000-0000-4000-8000-000000000002') then raise exception 'qa leak';end if;
 if has_table_privilege('authenticated','private.remembrance_2026_food_receipts','SELECT') or has_function_privilege('service_role','private.backfill_remembrance_food_2026()','EXECUTE') then raise exception 'private permission leak';end if;
 if private.remembrance_extract_food_2026('{"result":{"activity":{"kind":"combat"},"reward":{}}}') is not null then raise exception 'missing field treated as zero';end if;
end $$;
do $$declare d text;begin
 d:=pg_get_functiondef('private.finalize_remembrance_chronicle_2026()'::regprocedure);
 execute replace(d,'clock_timestamp()','(timestamptz ''2026-12-31 00:00:05+00'')');
end $$;
select private.finalize_remembrance_chronicle_2026();
do $$begin
 if not exists(select 1 from private.remembrance_chronicle_snapshots where account_id='c1c10000-0000-4000-8000-000000000001' and metrics @> '[{"key":"foodEaten","value":15,"coverage":"partial"}]') then raise exception 'food snapshot missing';end if;
 if private.finalize_remembrance_chronicle_2026()<>0 then raise exception 'repeat finalization';end if;
end $$;
rollback;