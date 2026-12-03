-- DISPOSABLE CI PROTOTYPE ONLY. NOT A MIGRATION. No real Auth or gameplay tables.
-- The approval table represents a future trusted worker's authorization, not player intake.
create schema erasure_fixture;
revoke all on schema erasure_fixture from public;
create table erasure_fixture.accounts(id uuid primary key);
create table erasure_fixture.guilds(
 id uuid primary key, owner_account_id uuid not null references erasure_fixture.accounts(id),
 xp bigint not null, bank_gold bigint not null
);
create table erasure_fixture.members(
 guild_id uuid references erasure_fixture.guilds(id), account_id uuid references erasure_fixture.accounts(id),
 role text not null check(role in ('leader','officer','member')),
 joined_at timestamptz not null,last_active_at timestamptz not null,
 primary key(guild_id,account_id), unique(account_id)
);
create unique index one_leader on erasure_fixture.members(guild_id) where role='leader';
create table erasure_fixture.jobs(
 request_id uuid primary key,account_id uuid not null references erasure_fixture.accounts(id),
 state text not null check(state in ('pending','approved','cancelled')),
 writes_fenced boolean not null default false
);
create unique index one_open_job on erasure_fixture.jobs(account_id) where state in ('pending','approved');
create table erasure_fixture.invitations(
 id uuid primary key,guild_id uuid not null references erasure_fixture.guilds(id),
 inviter uuid not null references erasure_fixture.accounts(id),
 state text not null check(state in ('pending','accepted','cancelled'))
);
create table erasure_fixture.receipts(
 request_id uuid primary key references erasure_fixture.jobs(request_id),
 account_id uuid not null,guild_id uuid,action text not null check(action in ('leave','transfer_then_leave','no_membership')),
 successor uuid
);
-- This deliberately coarse lock is a CI model, NOT a proposed production lock:
-- it serializes all fixture writers including membership inserts and approval changes.
-- Production requires an audited per-account/per-guild lock and write-fence contract.
create function erasure_fixture.depart(p_request uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 j erasure_fixture.jobs%rowtype;
 r erasure_fixture.receipts%rowtype;
 g erasure_fixture.guilds%rowtype;
 m erasure_fixture.members%rowtype;
 nxt uuid;
 n integer;
 t timestamptz:=pg_catalog.transaction_timestamp();
begin
 lock table erasure_fixture.jobs,erasure_fixture.accounts,erasure_fixture.guilds,
  erasure_fixture.members,erasure_fixture.invitations,erasure_fixture.receipts in share row exclusive mode;
 select * into j from erasure_fixture.jobs where request_id=p_request;
 if not found or j.state<>'approved' or not j.writes_fenced then
  raise exception 'ERASURE_APPROVAL_REQUIRED';
 end if;
 select * into r from erasure_fixture.receipts where request_id=p_request;
 if found then
  if r.account_id is distinct from j.account_id then raise exception 'RECEIPT_OWNER_MISMATCH';end if;
  return pg_catalog.to_jsonb(r);
 end if;
 select * into m from erasure_fixture.members where account_id=j.account_id;
 if not found then
  if exists(select 1 from erasure_fixture.guilds where owner_account_id=j.account_id) then
   return pg_catalog.jsonb_build_object('action','review','reason','ownership_mismatch');
  end if;
  insert into erasure_fixture.receipts values(p_request,j.account_id,null,'no_membership',null) returning * into r;
  return pg_catalog.to_jsonb(r);
 end if;
 select * into g from erasure_fixture.guilds where id=m.guild_id;
 if not found or not exists(select 1 from erasure_fixture.members where guild_id=g.id and account_id=g.owner_account_id and role='leader') then
  return pg_catalog.jsonb_build_object('action','review','reason','ownership_mismatch');
 end if;
 if exists(select 1 from erasure_fixture.guilds where owner_account_id=j.account_id and id<>g.id) then
  return pg_catalog.jsonb_build_object('action','review','reason','ownership_mismatch');
 end if;
 if exists(select 1 from erasure_fixture.members where guild_id=g.id and (joined_at>t or last_active_at>t)) then
  return pg_catalog.jsonb_build_object('action','review','reason','invalid_membership');
 end if;
 if m.role='leader' then
  select a.account_id into nxt from erasure_fixture.members a
   join erasure_fixture.accounts u on u.id=a.account_id
   where a.guild_id=g.id and a.account_id<>j.account_id and a.role in ('officer','member')
    and a.last_active_at>t-interval '21 days'
    and not exists(select 1 from erasure_fixture.jobs x where x.account_id=a.account_id and x.state in ('pending','approved'))
   order by case a.role when 'officer' then 0 else 1 end,a.joined_at,a.account_id limit 1;
  if nxt is null then
   select count(*) into n from erasure_fixture.members where guild_id=g.id;
   return pg_catalog.jsonb_build_object('action','review','reason',case when n=1 then 'sole_member' else 'no_active_successor' end);
  end if;
  update erasure_fixture.members set role='officer' where guild_id=g.id and account_id=j.account_id and role='leader';
  if not found then raise exception 'STALE_LEADER';end if;
  update erasure_fixture.members set role='leader' where guild_id=g.id and account_id=nxt and role in ('officer','member');
  if not found then raise exception 'STALE_SUCCESSOR';end if;
  update erasure_fixture.guilds set owner_account_id=nxt where id=g.id and owner_account_id=j.account_id;
  if not found then raise exception 'STALE_OWNER';end if;
 end if;
 delete from erasure_fixture.members where guild_id=g.id and account_id=j.account_id;
 if not found then raise exception 'STALE_MEMBER';end if;
 update erasure_fixture.invitations set state='cancelled' where guild_id=g.id and inviter=j.account_id and state='pending';
 insert into erasure_fixture.receipts values(p_request,j.account_id,g.id,
  case when nxt is null then 'leave' else 'transfer_then_leave' end,nxt) returning * into r;
 return pg_catalog.to_jsonb(r);
end $$;
revoke all on function erasure_fixture.depart(uuid) from public;
