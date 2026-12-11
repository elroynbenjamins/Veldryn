-- Review only. Requires remembrance-2026-skill-projection-candidate.sql.
-- Keep last cutoff-bounded observation separately from the deployed collection capture.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
do $$begin
 if clock_timestamp()>=timestamptz '2026-12-31 00:00+00' then raise exception 'chronicle_install_after_cutoff';end if;
 if exists(select 1 from private.remembrance_chronicle_snapshots where season_year=2026) then raise exception 'chronicle_already_frozen';end if;
end$$;
create table private.remembrance_2026_skill_observations(
 account_id uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null,observed_at timestamptz not null check(observed_at<timestamptz '2026-12-31 00:00+00'),
 metrics jsonb not null check(jsonb_typeof(metrics)='object')
);
create table private.remembrance_2026_skill_capture(
 singleton boolean primary key default true check(singleton),installed_at timestamptz not null default clock_timestamp(),seeded_at timestamptz
);
create table private.remembrance_2026_skill_errors(day date primary key,failures bigint not null check(failures>0));
alter table private.remembrance_2026_skill_observations enable row level security;
alter table private.remembrance_2026_skill_capture enable row level security;
alter table private.remembrance_2026_skill_errors enable row level security;
revoke all on private.remembrance_2026_skill_observations,private.remembrance_2026_skill_capture,private.remembrance_2026_skill_errors from public,anon,authenticated,service_role;

-- Verify the account-wide Exploration mirror against its canonical owner row.
-- If stale/missing, omit rather than count legacy mirrors or use post-cutoff XP.
create function private.chronicle_verified_skill_projection_2026(p_account uuid,p_state jsonb)
returns jsonb language plpgsql stable set search_path='' as $$
declare canonical_xp bigint;
begin
 select xp into canonical_xp from public.account_exploration_v1 where account_id=p_account;
 if found then
  if p_state#>>'{account,explorationProgress,accountId}' is distinct from p_account::text
   or p_state#>>'{account,explorationProgress,xp}' is distinct from canonical_xp::text then return '{}'::jsonb;end if;
 elsif jsonb_typeof(p_state#>'{account,explorationProgress}')='object' then return '{}'::jsonb;
 end if;
 return private.chronicle_skill_projection_2026(p_state);
end$$;
create function private.chronicle_capture_skill_2026()
returns trigger language plpgsql security definer set search_path='' as $$
declare observed timestamptz:=clock_timestamp();
begin
 if observed>=timestamptz '2026-12-31 00:00+00' or not private.remembrance_eligible_receipt_account_2026(new.account_id) then return new;end if;
 insert into private.remembrance_2026_skill_observations as p
 values(new.account_id,new.revision,observed,private.chronicle_verified_skill_projection_2026(new.account_id,new.state))
 on conflict(account_id) do update set revision=excluded.revision,observed_at=excluded.observed_at,metrics=excluded.metrics
 where excluded.observed_at>=p.observed_at;
 return new;
exception when others then
 begin
  insert into private.remembrance_2026_skill_errors as e values((clock_timestamp() at time zone 'UTC')::date,1)
  on conflict(day) do update set failures=e.failures+1;
 exception when others then raise warning 'Chronicle skill diagnostics failed: %',sqlstate;end;
 return new;
end$$;
create function private.chronicle_seed_skill_2026()
returns bigint language plpgsql security definer set search_path='' as $$
declare t timestamptz:=clock_timestamp();n bigint;
begin
 if t>=timestamptz '2026-12-31 00:00+00' then raise exception 'chronicle_seed_after_cutoff';end if;
 perform 1 from private.remembrance_2026_skill_capture where singleton for update;
 insert into private.remembrance_2026_skill_observations as p
 select s.account_id,s.revision,s.updated_at,private.chronicle_verified_skill_projection_2026(s.account_id,s.state)
 from public.online_game_states s where s.updated_at<=t and private.remembrance_eligible_receipt_account_2026(s.account_id)
 on conflict(account_id) do update set revision=excluded.revision,observed_at=excluded.observed_at,metrics=excluded.metrics
 where excluded.observed_at>p.observed_at and excluded.revision>=p.revision;
 get diagnostics n=row_count;
 if clock_timestamp()>=timestamptz '2026-12-31 00:00+00' then raise exception 'chronicle_seed_after_cutoff';end if;
 update private.remembrance_2026_skill_capture set seeded_at=clock_timestamp() where singleton;
 return n;
end$$;
revoke all on function private.chronicle_verified_skill_projection_2026(uuid,jsonb),private.chronicle_capture_skill_2026(),private.chronicle_seed_skill_2026() from public,anon,authenticated,service_role;
lock table public.online_game_states in share row exclusive mode;
do $$begin if clock_timestamp()>=timestamptz '2026-12-31 00:00+00' then raise exception 'chronicle_install_after_cutoff';end if;end$$;
insert into private.remembrance_2026_skill_capture(singleton) values(true);
create trigger remembrance_skill_observation_2026 after insert or update of state,revision on public.online_game_states
 for each row execute function private.chronicle_capture_skill_2026();
commit;
