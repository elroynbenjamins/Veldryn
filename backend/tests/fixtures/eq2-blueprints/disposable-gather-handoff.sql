-- Disposable QA extension, not a production migration.
begin;
create table eq2_blueprint_qa.gather_ledger (
 account_id text not null,
 character_id text not null,
 state jsonb not null check(jsonb_typeof(state)='object'),
 primary key(account_id,character_id),
 foreign key(character_id,account_id) references eq2_starter_qa.characters(id,account_id)
);
create table eq2_blueprint_qa.gather_handoffs (
 account_id text not null,
 character_id text not null,
 activity_id text not null,
 revision bigint not null check(revision>=0),
 receipt_digest text not null check(length(receipt_digest)=64),
 result jsonb not null check(jsonb_typeof(result)='object'),
 primary key(account_id,activity_id,revision),
 foreign key(character_id,account_id) references eq2_starter_qa.characters(id,account_id),
 foreign key(account_id,activity_id,revision) references eq2_starter_qa.training_gather_receipts(account_id,activity_id,revision)
);
alter table eq2_blueprint_qa.gather_ledger enable row level security;
alter table eq2_blueprint_qa.gather_handoffs enable row level security;
revoke all on all tables in schema eq2_blueprint_qa from public;
commit;
