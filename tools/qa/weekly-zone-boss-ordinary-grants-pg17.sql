-- DISPOSABLE QA only, after weekly-zone-boss-pg17-review.sql.
-- No production schema, real currency, XP projection or inventory writes.
begin;
do $$ begin
 if current_database() <> 'weekly_zone_boss_review' then raise exception 'wrong_disposable_database'; end if;
end $$;
create table weekly_boss_qa.ordinary_policy(
 boss_id text primary key, gold_qty bigint not null check(gold_qty>0),
 xp_qty bigint not null check(xp_qty>0), material_a text not null, material_b text not null,
 check(material_a<>material_b)
);
-- Gold/XP are deliberately synthetic test quantities, NOT balance proposals.
-- Two material units total: one of each pinned ordinary material.
insert into weekly_boss_qa.ordinary_policy values
 ('FALLEN_KNIGHT',100,200,'WOLF_PELT','IRONWOOD_FANG'),
 ('BOSS_002',100,200,'EQ2_GLASSBOUND_PLATE','EQ2_MIRAGE_ESSENCE'),
 ('BOSS_003',100,200,'EQ2_FROSTCLOTH','EQ2_RIMEWOLF_HIDE');
create table weekly_boss_qa.grant_sources(
 receipt_id text not null references weekly_boss_qa.settlements,
 grant_index integer not null check(grant_index between 0 and 3),
 account_id text not null,character_id text not null,
 kind text not null check(kind in ('gold','skill_xp','material')),
 resource_id text not null,amount bigint not null check(amount between 1 and 9007199254740991),
 primary key(receipt_id,grant_index),
 unique(receipt_id,kind,resource_id),
 foreign key(account_id,character_id) references weekly_boss_qa.owners(account_id,character_id)
);
create table weekly_boss_qa.grant_balances(
 account_id text not null,character_id text not null,kind text not null,resource_id text not null,
 amount bigint not null check(amount between 0 and 9007199254740991),
 primary key(account_id,character_id,kind,resource_id),
 foreign key(account_id,character_id) references weekly_boss_qa.owners(account_id,character_id)
);
create table weekly_boss_qa.grant_receipts(
 receipt_id text primary key references weekly_boss_qa.settlements,
 account_id text not null,character_id text not null,grant_count integer not null check(grant_count in (0,4)),
 victory boolean not null,gem_preview boolean not null,equipment_preview boolean not null,
 check((victory and grant_count=4) or (not victory and grant_count=0)),
 foreign key(account_id,character_id) references weekly_boss_qa.owners(account_id,character_id)
);
create function weekly_boss_qa.settle_with_ordinary_grants(p_account text,p_character text,p_receipt text)
returns weekly_boss_qa.grant_receipts language plpgsql security definer set search_path='' as $$
declare r weekly_boss_qa.reservations%rowtype; s weekly_boss_qa.settlements%rowtype;
 result weekly_boss_qa.grant_receipts%rowtype; policy weekly_boss_qa.ordinary_policy%rowtype; g record;
begin
 if coalesce(p_account,'')='' or coalesce(p_character,'')='' or coalesce(p_receipt,'')='' then raise exception 'invalid_settlement'; end if;
 -- Same lock as base cadence/pity settlement; reentrant for this transaction.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('weekly-boss-qa:'||p_account,0));
 select * into r from weekly_boss_qa.reservations where receipt_id=p_receipt;
 if not found or (r.account_id,r.character_id) is distinct from (p_account,p_character) then raise exception 'receipt_scope_conflict'; end if;
 select * into result from weekly_boss_qa.grant_receipts where receipt_id=p_receipt;
 if found then
  if (result.account_id,result.character_id) is distinct from (p_account,p_character)
    or (select count(*) from weekly_boss_qa.grant_sources where receipt_id=p_receipt)<>result.grant_count then raise exception 'grant_receipt_conflict'; end if;
  return result;
 end if;
 -- Never retroactively pay an old cadence-only receipt without migration proof.
 if exists(select 1 from weekly_boss_qa.settlements where receipt_id=p_receipt) then raise exception 'legacy_settlement_requires_reconciliation'; end if;
 select * into policy from weekly_boss_qa.ordinary_policy where boss_id=r.boss_id;
 if not found then raise exception 'ordinary_policy_missing'; end if;
 select * into s from weekly_boss_qa.settle(p_account,p_character,p_receipt);
 if s.victory then
  for g in select * from (values (0,'gold','gold',policy.gold_qty),
     (1,'skill_xp','class_combat',policy.xp_qty),
     (2,'material',policy.material_a,1::bigint),
     (3,'material',policy.material_b,1::bigint)) as v(idx,kind,resource_id,amount)
  loop
   insert into weekly_boss_qa.grant_sources values(p_receipt,g.idx,p_account,p_character,g.kind,g.resource_id,g.amount);
   insert into weekly_boss_qa.grant_balances values(p_account,p_character,g.kind,g.resource_id,g.amount)
    on conflict(account_id,character_id,kind,resource_id) do update set amount=weekly_boss_qa.grant_balances.amount+excluded.amount;
  end loop;
 end if;
 insert into weekly_boss_qa.grant_receipts values(p_receipt,p_account,p_character,case when s.victory then 4 else 0 end,s.victory,s.gem_preview,s.equipment_preview)
 returning * into result;
 return result;
end $$;
revoke all on all tables in schema weekly_boss_qa from public,weekly_boss_qa_service,weekly_boss_qa_client;
revoke all on function weekly_boss_qa.settle_with_ordinary_grants(text,text,text) from public,weekly_boss_qa_client;
-- The service must not bypass ordinary delivery once this layer is installed.
revoke execute on function weekly_boss_qa.settle(text,text,text) from weekly_boss_qa_service;
grant execute on function weekly_boss_qa.settle_with_ordinary_grants(text,text,text) to weekly_boss_qa_service;
commit;
