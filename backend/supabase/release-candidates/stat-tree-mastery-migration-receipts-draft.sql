-- REVIEW ONLY. Not an ordered migration; never apply to production as-is.
-- Install only on an isolated rehearsal database after cutover verification.
-- No RPC, grants to API roles, backfill, or flag activation.
begin;
create table private.stat_tree_mastery_migration_receipts_draft (
 character_id uuid not null,
 account_id uuid not null,
 request_id text not null check(request_id ~ '^[A-Za-z0-9_:-]{1,128}$'),
 operation text not null check(operation in ('migrate','rollback')),
 source_request_id text,
 before_revision bigint not null check(before_revision between 1 and 9007199254740989),
 after_revision bigint not null check(after_revision=before_revision+1),
 before_state jsonb not null,
 after_state jsonb not null,
 created_at timestamptz not null default now(),
 primary key(character_id,account_id,request_id),
 unique(character_id,account_id,after_revision),
 foreign key(character_id,account_id) references private.combat_v2_choice_loadouts_review_v1(character_id,account_id) on delete cascade,
 foreign key(character_id,account_id,source_request_id) references private.stat_tree_mastery_migration_receipts_draft(character_id,account_id,request_id),
 check((operation='migrate' and source_request_id is null) or (operation='rollback' and source_request_id is not null and source_request_id<>request_id)),
 check((jsonb_typeof(before_state)='object' and jsonb_typeof(after_state)='object' and
   octet_length(before_state::text)<=65536 and octet_length(after_state::text)<=65536 and
   before_state->>'schema'='choice-loadout-review-v1' and after_state->>'schema'='choice-loadout-review-v1' and
   before_state->>'accountId'=account_id::text and after_state->>'accountId'=account_id::text and
   before_state#>>'{builds,characterId}'=character_id::text and after_state#>>'{builds,characterId}'=character_id::text and
   before_state#>>'{builds,revision}'=before_revision::text and after_state#>>'{builds,revision}'=after_revision::text and
   before_state->>'classId'=after_state->>'classId' and
   case when operation='migrate' then before_state->>'policyVersion'='stat-constellation-v2-20261209' and after_state->>'policyVersion'='stat-constellation-v2-20261215-mastery'
   else before_state->>'policyVersion'='stat-constellation-v2-20261215-mastery' and after_state->>'policyVersion'='stat-constellation-v2-20261209' end) is true)
);
create unique index stat_tree_mastery_one_rollback_draft
 on private.stat_tree_mastery_migration_receipts_draft(character_id,account_id,source_request_id)
 where operation='rollback';
alter table private.stat_tree_mastery_migration_receipts_draft enable row level security;
revoke all on private.stat_tree_mastery_migration_receipts_draft from public,anon,authenticated,service_role;
commit;
