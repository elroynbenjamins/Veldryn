-- DISPOSABLE QA ONLY. Not an automatically applied Supabase migration.
-- Matches the existing private build-storage FK and character/account lock order.
-- No public RPC, no player grants, no changes to existing rows.
create schema if not exists private;
create table private.combat_v2_choice_allocations_v1 (
 character_id uuid primary key references public.characters(id) on delete cascade,
 account_id uuid not null,
 class_id text not null,
 policy_version text not null,
 revision bigint not null check (revision between 1 and 9007199254740991),
 selected_node_ids jsonb not null check (jsonb_typeof(selected_node_ids)='array' and jsonb_array_length(selected_node_ids)<=99),
 updated_at timestamptz not null default now(),
 unique(character_id,account_id)
);
create table private.combat_v2_choice_receipts_v1 (
 character_id uuid not null,
 account_id uuid not null,
 request_id text not null check (length(request_id) between 1 and 128),
 revision bigint not null check (revision between 1 and 9007199254740991),
 fingerprint text not null check (length(fingerprint)<=1024),
 receipt jsonb not null check (jsonb_typeof(receipt)='object' and octet_length(receipt::text)<=65536),
 created_at timestamptz not null default now(),
 primary key(character_id,account_id,request_id),
 foreign key(character_id,account_id) references private.combat_v2_choice_allocations_v1(character_id,account_id) on delete cascade
);
alter table private.combat_v2_choice_allocations_v1 enable row level security;
alter table private.combat_v2_choice_receipts_v1 enable row level security;
revoke all on private.combat_v2_choice_allocations_v1,private.combat_v2_choice_receipts_v1 from public,anon,authenticated;
-- No policy or public API. Only a pinned trusted server transaction may access
-- these tables; production role grants, migration and rollback require review.
