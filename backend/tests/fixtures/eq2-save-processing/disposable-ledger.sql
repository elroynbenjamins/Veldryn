-- DISPOSABLE TEST ONLY. No production table or role changes.
begin;
create schema eq2_save_qa;
revoke all on schema eq2_save_qa from public;
create table eq2_save_qa.accounts(id text primary key);
create table eq2_save_qa.characters(id text primary key,account_id text not null references eq2_save_qa.accounts(id),unique(id,account_id));
create table eq2_save_qa.saves(account_id text primary key references eq2_save_qa.accounts(id),character_id text not null,revision bigint not null check(revision between 0 and 9007199254740991),state jsonb not null check(jsonb_typeof(state)='object'),foreign key(character_id,account_id) references eq2_save_qa.characters(id,account_id));
create table eq2_save_qa.wallets(character_id text primary key references eq2_save_qa.characters(id),gold bigint not null check(gold between 0 and 9007199254740991),smithing_xp bigint not null check(smithing_xp between 0 and 9007199254740991),tailoring_xp bigint not null check(tailoring_xp between 0 and 9007199254740991),overall_xp bigint not null check(overall_xp between 0 and 9007199254740991));
create table eq2_save_qa.jobs(account_id text not null,character_id text not null,request_id text not null,job jsonb not null check(jsonb_typeof(job)='object'),terminal jsonb check(terminal is null or jsonb_typeof(terminal)='object'),primary key(account_id,request_id),foreign key(character_id,account_id) references eq2_save_qa.characters(id,account_id));
create unique index eq2_save_qa_one_active_job on eq2_save_qa.jobs(character_id) where terminal is null;
alter table eq2_save_qa.accounts enable row level security;
alter table eq2_save_qa.characters enable row level security;
alter table eq2_save_qa.saves enable row level security;
alter table eq2_save_qa.wallets enable row level security;
alter table eq2_save_qa.jobs enable row level security;
revoke all on all tables in schema eq2_save_qa from public;
commit;
