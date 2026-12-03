-- DISPOSABLE TEST ONLY. No actual public or private production table names.
begin;
create schema eq2_migration_qa;
revoke all on schema eq2_migration_qa from public;
create table eq2_migration_qa.accounts(id uuid primary key);
create table eq2_migration_qa.characters(id uuid primary key,account_id uuid not null references eq2_migration_qa.accounts(id),unique(id,account_id));
create table eq2_migration_qa.online_game_states(
 account_id uuid primary key references eq2_migration_qa.accounts(id),
 character_id uuid,revision bigint not null check(revision>=0),
 state jsonb not null check(jsonb_typeof(state)='object'),
 foreign key(character_id,account_id) references eq2_migration_qa.characters(id,account_id)
);
create table eq2_migration_qa.career_sidecars(
 character_id uuid primary key,account_id uuid not null,source_revision bigint not null check(source_revision>=0),
 projection jsonb not null check(jsonb_typeof(projection)='object'),
 foreign key(character_id,account_id) references eq2_migration_qa.characters(id,account_id)
);
create table eq2_migration_qa.receipts(
 account_id uuid primary key references eq2_migration_qa.accounts(id),
 request_id text not null,source_revision bigint not null check(source_revision>=0),
 receipt jsonb not null check(jsonb_typeof(receipt)='object')
);
alter table eq2_migration_qa.accounts enable row level security;
alter table eq2_migration_qa.characters enable row level security;
alter table eq2_migration_qa.online_game_states enable row level security;
alter table eq2_migration_qa.career_sidecars enable row level security;
alter table eq2_migration_qa.receipts enable row level security;
revoke all on all tables in schema eq2_migration_qa from public;
commit;
