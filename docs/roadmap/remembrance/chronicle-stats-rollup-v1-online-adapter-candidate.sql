-- Review only. Do not attach live trigger until reconciliation and revision-reset policy are approved.
begin;
create table private.chronicle_online_checkpoint_v1(
 account_id uuid primary key references auth.users(id) on delete cascade,
 last_revision bigint not null check(last_revision>=0),last_settled_at timestamptz not null
);
create table private.chronicle_online_capture_errors_v1(
 day date not null,reason text not null,failures bigint not null default 1,primary key(day,reason)
);
alter table private.chronicle_online_checkpoint_v1 enable row level security;
alter table private.chronicle_online_capture_errors_v1 enable row level security;
revoke all on private.chronicle_online_checkpoint_v1,private.chronicle_online_capture_errors_v1 from public,anon,authenticated,service_role;
create function private.chronicle_online_metrics_v1(p_response jsonb,p_settled_at timestamptz)
returns jsonb language sql stable set search_path='' as $$
 with base as (select * from private.remembrance_extract_online_2026(p_response)),
 extended as (select * from private.remembrance_extended_extract_2026(p_response,p_settled_at)),
 vals as (
  select v.key,v.n::numeric n from base b cross join lateral (values
   ('monstersDefeated',b.monsters),('oreMined',b.ore),('woodCollected',b.wood),('fishCaught',b.fish),('herbsGathered',b.herbs)) v(key,n)
  union all select 'foodEaten',private.remembrance_extract_food_2026(p_response)::numeric
  union all select 'craftingActions',crafting_actions::numeric from extended
  union all select 'durationMs.'||d.key,(d.value#>>'{}')::numeric from extended e cross join lateral jsonb_each(e.durations_ms) d
 )
 select coalesce(jsonb_object_agg(key,n),'{}'::jsonb) from vals where n>0;
$$;
-- Authoritative commit increments revision before receipt insert in same transaction.
-- Do not automatically accept revision resets. Recover diagnosed failures separately.
-- This live-only adapter cannot be used for historical replay.
create function private.chronicle_online_capture_v1()
returns trigger language plpgsql security definer set search_path='' as $$
declare rev bigint; actual bigint; previous bigint; data jsonb; outcome text; v_reason text;
begin
 if new.action<>'online_game_v1' or new.created_at<timestamptz '2027-01-01 00:00+00'
 or not private.remembrance_eligible_receipt_account_2026(new.account_id) then return new;end if;
 data:=private.chronicle_online_metrics_v1(new.response,new.created_at);
 if data='{}'::jsonb then return new;end if;
 if jsonb_typeof(new.response#>'{result,version}') is distinct from 'number'
  or new.response#>>'{result,version}' !~ '^[0-9]{1,15}$' then raise exception 'invalid_revision';end if;
 rev:=(new.response#>>'{result,version}')::bigint;
 select revision into actual from public.online_game_states where account_id=new.account_id;
 if actual is distinct from rev then raise exception 'revision_mismatch';end if;
 select last_revision into previous from private.chronicle_online_checkpoint_v1 where account_id=new.account_id for update;
 if previous is not null and rev<=previous then raise exception 'revision_replay_or_reset';end if;
 outcome:=private.chronicle_stats_accept_v1(new.account_id,'online_game_v1',new.idempotency_key,new.created_at,data);
 if outcome<>'accepted' then raise exception 'unaccepted_rollup_receipt';end if;
 insert into private.chronicle_online_checkpoint_v1(account_id,last_revision,last_settled_at)
 values(new.account_id,rev,new.created_at) on conflict(account_id) do update
 set last_revision=excluded.last_revision,last_settled_at=excluded.last_settled_at;
 return new;
exception when others then
 v_reason:=case when sqlerrm in ('invalid_revision','revision_mismatch','revision_replay_or_reset','unaccepted_rollup_receipt') then sqlerrm else sqlstate end;
 begin
  insert into private.chronicle_online_capture_errors_v1 as e(day,reason,failures)
  values((clock_timestamp() at time zone 'UTC')::date,v_reason,1)
  on conflict(day,reason) do update set failures=e.failures+1;
 exception when others then raise warning 'Chronicle diagnostics failed: %',sqlstate;end;
 return new;
end$$;
revoke all on function private.chronicle_online_metrics_v1(jsonb,timestamptz),private.chronicle_online_capture_v1() from public,anon,authenticated,service_role;
-- Activation intentionally omitted: validate all writers, revision resets, reconciliation,
-- current resource catalogue and compaction lock latency before attaching.
commit;
