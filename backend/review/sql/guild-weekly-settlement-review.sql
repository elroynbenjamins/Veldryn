-- PRIVATE, NONPAYING, disposable PostgreSQL rehearsal.
-- Never place this file in migrations or apply it to a hosted game database.
begin;
do $$ begin
 if current_database() <> 'veldryn_guild_review' then
  raise exception 'DISPOSABLE_REVIEW_DATABASE_REQUIRED';
 end if;
end $$;
create schema guild_weekly_review;
revoke all on schema guild_weekly_review from public;
set local search_path = guild_weekly_review, pg_catalog;
create table account_week (
 account_id text not null, week_key text not null,
 primary key(account_id,week_key)
);
create table boss (
 encounter_id text primary key, guild_id text not null, week_key text not null,
 max_hp bigint not null check(max_hp>0), remaining_hp bigint not null,
 open boolean not null default true,
 check(remaining_hp between 0 and max_hp),
 unique(encounter_id,guild_id,week_key)
);
create table eligible (
 encounter_id text not null references boss, account_id text not null,
 primary key(encounter_id,account_id)
);
-- A frozen legacy export; no writes to the original live ledger.
-- source identity must be canonical, not invented from a count.
create table legacy_attempt (
 source_id text primary key,
 account_id text not null, week_key text not null,
 pending boolean not null,
 foreign key(account_id,week_key) references account_week
);
create table attempt (
 account_id text not null, week_key text not null, request_id text not null,
 encounter_id text not null, guild_id text not null,
 serial bigint generated always as identity unique,
 combat_digest text not null check(combat_digest ~ '^[0-9a-f]{64}$'),
 state text not null default 'reserved' check(state in ('reserved','settled','voided')),
 result_digest text check(result_digest ~ '^[0-9a-f]{64}$'),
 credited_damage bigint,
 primary key(account_id,week_key,request_id),
 unique(account_id,week_key,combat_digest),
 foreign key(account_id,week_key) references account_week,
 foreign key(encounter_id,guild_id,week_key) references boss(encounter_id,guild_id,week_key),
 check((state='reserved' and result_digest is null and credited_damage is null)
 or (state='settled' and result_digest is not null and credited_damage>=0 and credited_damage is not null)
 or (state='voided' and result_digest is not null and credited_damage=0 and credited_damage is not null))
);
create unique index only_one_pending on attempt(account_id,week_key) where state='reserved';
-- Protect reservation identity and terminal receipt against accidental
-- privileged updates. Only reserved -> settled/voided may change state.
create function preserve_attempt_identity() returns trigger language plpgsql
set search_path=guild_weekly_review,pg_catalog as $$
begin
 if tg_op='DELETE' then raise exception 'IMMUTABLE_ATTEMPT'; end if;
 if old.state<>'reserved' or new.state not in ('settled','voided')
 or (new.account_id,new.week_key,new.request_id,new.encounter_id,new.guild_id,new.serial,new.combat_digest)
 is distinct from (old.account_id,old.week_key,old.request_id,old.encounter_id,old.guild_id,old.serial,old.combat_digest)
 then raise exception 'IMMUTABLE_ATTEMPT'; end if;
 return new;
end $$;
create trigger preserve_attempt before update or delete on attempt
for each row execute function preserve_attempt_identity();
-- Durable review evidence, populated only by the disposable test operator.
-- This table is NOT an ownership verifier, signature, or production payout certificate.
create table outcome (
 account_id text not null, week_key text not null, request_id text not null,
 combat_digest text not null check(combat_digest ~ '^[0-9a-f]{64}$'),
 result_digest text not null check(result_digest ~ '^[0-9a-f]{64}$'),
 boss_max_hp bigint not null check(boss_max_hp>0),
 boss_final_hp numeric not null check(boss_final_hp>=0 and boss_final_hp<=boss_max_hp),
 primary key(account_id,week_key,request_id),
 foreign key(account_id,week_key,request_id) references attempt
);
-- Freeze inserted evidence; retry reads the same durable row.
create function immutable_review_row() returns trigger language plpgsql
set search_path=guild_weekly_review,pg_catalog as $$
begin raise exception 'IMMUTABLE_REVIEW_ROW'; end $$;
create trigger immutable_outcome before update or delete on outcome
for each row execute function immutable_review_row();
create trigger immutable_legacy before update or delete on legacy_attempt
for each row execute function immutable_review_row();
-- Service-side rehearsal writer. The caller must independently verify a
-- frozen engine result before calling. No raw inserts are granted to clients.
create function record_verified_review_outcome(p_account text,p_week text,p_request text,p_combat text,p_result text,p_max bigint,p_final numeric)
returns outcome language plpgsql set search_path=guild_weekly_review,pg_catalog as $$
declare a attempt; b boss; o outcome;
begin
 perform 1 from account_week where account_id=p_account and week_key=p_week for update;
 if not found then raise exception 'UNKNOWN_ATTEMPT'; end if;
 select * into a from attempt where account_id=p_account and week_key=p_week and request_id=p_request for update;
 if not found or p_combat is distinct from a.combat_digest then raise exception 'OUTCOME_SCOPE'; end if;
 select * into b from boss where encounter_id=a.encounter_id and guild_id=a.guild_id and week_key=p_week for update;
 if not found or p_max is distinct from b.max_hp or p_result is null or p_result !~ '^[0-9a-f]{64}$' or p_final is null or p_final<0 or p_final>p_max then raise exception 'OUTCOME_INVALID'; end if;
 select * into o from outcome where account_id=p_account and week_key=p_week and request_id=p_request;
 if found then
  if o.combat_digest is distinct from p_combat or o.result_digest is distinct from p_result or o.boss_max_hp is distinct from p_max or o.boss_final_hp is distinct from p_final then raise exception 'OUTCOME_CONFLICT'; end if;
  return o;
 end if;
 if a.state<>'reserved' then raise exception 'ATTEMPT_NOT_PENDING'; end if;
 insert into outcome values(p_account,p_week,p_request,p_combat,p_result,p_max,p_final) returning * into o;
 return o;
end $$;
create table contribution (
 encounter_id text not null references boss, account_id text not null,
 credited_damage bigint not null check(credited_damage>=0),
 primary key(encounter_id,account_id)
);
create function used(p_account text,p_week text) returns bigint
language sql stable set search_path=guild_weekly_review,pg_catalog as $$
 select (select count(*) from legacy_attempt where account_id=p_account and week_key=p_week)
 + (select count(*) from attempt where account_id=p_account and week_key=p_week and state<>'voided')
$$;
-- All operations lock account/week first, then boss. Any future legacy import
-- must be offline or take the same account lock. No public API is granted.
create function reserve(p_account text,p_week text,p_request text,p_encounter text,p_digest text)
returns attempt language plpgsql set search_path=guild_weekly_review,pg_catalog as $$
declare a attempt; b boss;
begin
 if p_account is null or p_week is null or p_request is null or p_encounter is null or p_digest is null
 or p_account !~ '^[A-Za-z0-9:_-]{1,128}$' or p_week !~ '^[A-Za-z0-9:_-]{1,128}$'
 or p_request !~ '^[A-Za-z0-9:_-]{1,128}$' or p_digest !~ '^[0-9a-f]{64}$' then raise exception 'INVALID_REQUEST'; end if;
 insert into account_week values(p_account,p_week) on conflict do nothing;
 perform 1 from account_week where account_id=p_account and week_key=p_week for update;
 select * into a from attempt where account_id=p_account and week_key=p_week and request_id=p_request;
 if found then
  if a.combat_digest<>p_digest or a.encounter_id<>p_encounter then raise exception 'REQUEST_CONFLICT'; end if;
  return a;
 end if;
 select * into b from boss where encounter_id=p_encounter and week_key=p_week for update;
 if not found or not b.open or b.remaining_hp=0 then raise exception 'UNAVAILABLE'; end if;
 if not exists(select 1 from eligible where encounter_id=b.encounter_id and account_id=p_account) then raise exception 'INELIGIBLE'; end if;
 if exists(select 1 from legacy_attempt where account_id=p_account and week_key=p_week and pending)
 or exists(select 1 from attempt where account_id=p_account and week_key=p_week and state='reserved') then raise exception 'IN_PROGRESS'; end if;
 if exists(select 1 from attempt where account_id=p_account and week_key=p_week and combat_digest=p_digest) then raise exception 'COMBAT_ALREADY_RESERVED'; end if;
 if used(p_account,p_week)>=3 then raise exception 'CAP'; end if;
 insert into attempt(account_id,week_key,request_id,encounter_id,guild_id,combat_digest)
 values(p_account,p_week,p_request,b.encounter_id,b.guild_id,p_digest) returning * into a;
 return a;
end $$;
create function settle(p_account text,p_week text,p_request text)
returns attempt language plpgsql set search_path=guild_weekly_review,pg_catalog as $$
declare a attempt; b boss; o outcome; credit bigint;
begin
 perform 1 from account_week where account_id=p_account and week_key=p_week for update;
 if not found then raise exception 'UNKNOWN_ATTEMPT'; end if;
 select * into a from attempt where account_id=p_account and week_key=p_week and request_id=p_request for update;
 if not found then raise exception 'UNKNOWN_ATTEMPT'; end if;
 if a.state<>'reserved' then return a; end if;
 select * into b from boss where encounter_id=a.encounter_id and guild_id=a.guild_id and week_key=p_week for update;
 if not found then raise exception 'UNKNOWN_BOSS'; end if;
 select * into o from outcome where account_id=p_account and week_key=p_week and request_id=p_request for share;
 if not found or o.combat_digest<>a.combat_digest or o.boss_max_hp<>b.max_hp then raise exception 'UNVERIFIED_OUTCOME'; end if;
 credit:=least(b.remaining_hp,floor(o.boss_max_hp-o.boss_final_hp)::bigint);
 update attempt set state=case when b.remaining_hp=0 then 'voided' else 'settled' end,
 result_digest=o.result_digest,credited_damage=credit
 where account_id=p_account and week_key=p_week and request_id=p_request returning * into a;
 update boss set remaining_hp=remaining_hp-credit where encounter_id=b.encounter_id;
 if credit>0 then
  insert into contribution values(b.encounter_id,p_account,credit)
  on conflict(encounter_id,account_id) do update set credited_damage=contribution.credited_damage+excluded.credited_damage;
 end if;
 return a;
end $$;
-- Explicit account/guild/encounter scope on the service-side receipt reader.
-- The surrounding privileged caller must derive account from authentication.
create function read_scoped_receipt(p_account text,p_week text,p_guild text,p_encounter text,p_request text)
returns attempt language plpgsql stable set search_path=guild_weekly_review,pg_catalog as $$
declare a attempt;
begin
 select * into a from attempt where account_id=p_account and week_key=p_week and guild_id=p_guild and encounter_id=p_encounter and request_id=p_request;
 if not found then return null; end if;
 return a;
end $$;
revoke all on all tables in schema guild_weekly_review from public;
revoke all on all sequences in schema guild_weekly_review from public;
revoke all on all functions in schema guild_weekly_review from public;
commit;
