-- DISPOSABLE QA ONLY. Not a Supabase migration or a live grant endpoint.
-- All evidence is synthetic; a production adapter must derive time and outcome
-- from trusted server reservations/replay, and atomically deliver entitlements.
begin;
do $$ begin
 if current_database() <> 'weekly_zone_boss_review' then raise exception 'wrong_disposable_database'; end if;
end $$;
create schema weekly_boss_qa;
create role weekly_boss_qa_service nologin;
create role weekly_boss_qa_client nologin;
revoke all on schema weekly_boss_qa from public;
grant usage on schema weekly_boss_qa to weekly_boss_qa_service,weekly_boss_qa_client;
create table weekly_boss_qa.owners(
 character_id text primary key, account_id text not null,
 unique(account_id,character_id)
);
create table weekly_boss_qa.unlocked(
 account_id text not null, character_id text not null, boss_id text not null
 check(boss_id in ('FALLEN_KNIGHT','BOSS_002','BOSS_003')),
 primary key(account_id,character_id,boss_id),
 foreign key(account_id,character_id) references weekly_boss_qa.owners(account_id,character_id)
);
create table weekly_boss_qa.reservations(
 receipt_id text primary key,
 account_id text not null, character_id text not null, boss_id text not null,
 started_at timestamptz not null, week_start timestamptz not null,
 foreign key(account_id,character_id,boss_id) references weekly_boss_qa.unlocked,
 check(week_start = date_trunc('week',started_at at time zone 'UTC') at time zone 'UTC')
);
create table weekly_boss_qa.terminal_fixture(
 receipt_id text primary key references weekly_boss_qa.reservations,
 completed_at timestamptz not null,
 victory boolean not null, gem_hit boolean not null default false, equipment_hit boolean not null default false,
 check(victory or (not gem_hit and not equipment_hit))
);
create table weekly_boss_qa.pity(
 account_id text not null,boss_id text not null,
 gem_misses integer not null check(gem_misses between 0 and 11),
 equipment_misses integer not null check(equipment_misses between 0 and 14),
 primary key(account_id,boss_id)
);
create table weekly_boss_qa.settlements(
 receipt_id text primary key references weekly_boss_qa.reservations,
 victory boolean not null, ordinary_reward_eligible boolean not null,
 gem_preview boolean not null,equipment_preview boolean not null,
 gem_misses_after integer, equipment_misses_after integer,
 check(ordinary_reward_eligible= victory),
 check(victory or (not gem_preview and not equipment_preview))
);
create index reservations_scope on weekly_boss_qa.reservations(account_id,character_id,boss_id,week_start);
-- Serialize both character quotas and account/boss pity. Deliberately conservative
-- account lock order; the future real save adapter must use its canonical lock.
create function weekly_boss_qa.reserve(p_account text,p_character text,p_boss text,p_receipt text,p_now timestamptz)
returns weekly_boss_qa.reservations language plpgsql security definer set search_path='' as $$
declare r weekly_boss_qa.reservations%rowtype; w timestamptz; wins integer; last_start timestamptz;
begin
 if p_now is null or not isfinite(p_now) or coalesce(p_receipt,'')='' or coalesce(p_account,'')='' or coalesce(p_character,'')='' then raise exception 'invalid_reservation'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('weekly-boss-qa:'||p_account,0));
 if not exists(select 1 from weekly_boss_qa.owners where account_id=p_account and character_id=p_character) then raise exception 'character_not_owned'; end if;
 if not exists(select 1 from weekly_boss_qa.unlocked where account_id=p_account and character_id=p_character and boss_id=p_boss) then raise exception 'boss_not_unlocked'; end if;
 select * into r from weekly_boss_qa.reservations where receipt_id=p_receipt;
 if found then
  if (r.account_id,r.character_id,r.boss_id) is distinct from (p_account,p_character,p_boss) then raise exception 'receipt_scope_conflict'; end if;
  return r;
 end if;
 -- A character cannot have two unresolved encounters even across bosses.
 if exists(select 1 from weekly_boss_qa.reservations x left join weekly_boss_qa.settlements s using(receipt_id)
   where x.account_id=p_account and x.character_id=p_character and s.receipt_id is null) then raise exception 'character_boss_pending'; end if;
 w:=date_trunc('week',p_now at time zone 'UTC') at time zone 'UTC';
 select count(*) into wins from weekly_boss_qa.reservations x join weekly_boss_qa.settlements s using(receipt_id)
 where x.account_id=p_account and x.character_id=p_character and x.boss_id=p_boss and x.week_start=w and s.victory;
 if wins>=3 then raise exception 'weekly_boss_cap'; end if;
 select max(started_at) into last_start from weekly_boss_qa.reservations
 where account_id=p_account and character_id=p_character and boss_id=p_boss;
 if last_start is not null and (p_now<last_start or (p_boss<>'FALLEN_KNIGHT' and p_now<last_start+interval '5 minutes')) then raise exception 'boss_cooldown'; end if;
 insert into weekly_boss_qa.reservations values(p_receipt,p_account,p_character,p_boss,p_now,w) returning * into r;
 return r;
end $$;
create function weekly_boss_qa.settle(p_account text,p_character text,p_receipt text)
returns weekly_boss_qa.settlements language plpgsql security definer set search_path='' as $$
declare r weekly_boss_qa.reservations%rowtype; t weekly_boss_qa.terminal_fixture%rowtype;
 s weekly_boss_qa.settlements%rowtype; p weekly_boss_qa.pity%rowtype; wins integer; g boolean; e boolean;
begin
 if coalesce(p_account,'')='' or coalesce(p_character,'')='' or coalesce(p_receipt,'')='' then raise exception 'invalid_settlement'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('weekly-boss-qa:'||p_account,0));
 select * into r from weekly_boss_qa.reservations where receipt_id=p_receipt;
 if not found or (r.account_id,r.character_id) is distinct from (p_account,p_character) then raise exception 'receipt_scope_conflict'; end if;
 select * into s from weekly_boss_qa.settlements where receipt_id=p_receipt;
 if found then return s; end if;
 select * into t from weekly_boss_qa.terminal_fixture where receipt_id=p_receipt;
 if not found or not isfinite(t.completed_at) or t.completed_at<r.started_at then raise exception 'unverified_terminal'; end if;
 if not t.victory then
  insert into weekly_boss_qa.settlements values(p_receipt,false,false,false,false,null,null) returning * into s;
  return s;
 end if;
 -- Count the reservation's original UTC week, even if settlement crosses reset.
 select count(*) into wins from weekly_boss_qa.reservations x join weekly_boss_qa.settlements y using(receipt_id)
 where x.account_id=r.account_id and x.character_id=r.character_id and x.boss_id=r.boss_id and x.week_start=r.week_start and y.victory;
 if wins>=3 then raise exception 'weekly_boss_cap'; end if;
 insert into weekly_boss_qa.pity values(r.account_id,r.boss_id,0,0) on conflict do nothing;
 select * into p from weekly_boss_qa.pity where account_id=r.account_id and boss_id=r.boss_id for update;
 g:=t.gem_hit or p.gem_misses=11; e:=t.equipment_hit or p.equipment_misses=14;
 update weekly_boss_qa.pity set gem_misses=case when g then 0 else p.gem_misses+1 end,
 equipment_misses=case when e then 0 else p.equipment_misses+1 end
 where account_id=r.account_id and boss_id=r.boss_id returning * into p;
 insert into weekly_boss_qa.settlements values(p_receipt,true,true,g,e,p.gem_misses,p.equipment_misses) returning * into s;
 return s;
end $$;
revoke all on all tables in schema weekly_boss_qa from public,weekly_boss_qa_service,weekly_boss_qa_client;
revoke all on all functions in schema weekly_boss_qa from public,weekly_boss_qa_client;
grant execute on function weekly_boss_qa.reserve(text,text,text,text,timestamptz),weekly_boss_qa.settle(text,text,text) to weekly_boss_qa_service;
commit;
