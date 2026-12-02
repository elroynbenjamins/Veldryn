-- REVIEW ONLY: separate per-character V2 skill banks, never apply to live.
-- Backfill must use locked, complete roster migration evidence; no default zero.
-- Companion to character_career_progress_v2 (overall XP), not a duplicate bank.
create table private.character_skill_banks_v2 (
 character_id uuid primary key references public.characters(id) on delete cascade,
 mastery jsonb not null check(jsonb_typeof(mastery)='object'),
 profession_xp jsonb not null check(jsonb_typeof(profession_xp)='object'),
 activated_at timestamptz not null,
 migration_game_revision bigint not null check(migration_game_revision>=0),
 bank_revision bigint not null default 0 check(bank_revision>=0),
 updated_at timestamptz not null default now()
);
alter table private.character_skill_banks_v2 enable row level security;
revoke all on private.character_skill_banks_v2 from public,anon,authenticated;
-- No RPC, grants, backfill, triggers or public access. A privileged pinned
-- server transaction must verify ownership, cutover, source and readback.

-- Account-wide first-write audit. Exact original skill balances, not entire
-- player save or personal data. Deletion follows the account lifecycle.
create table private.character_skill_bank_backfills_v2 (
 account_id uuid primary key references auth.users(id) on delete cascade,
 source_revision bigint not null check(source_revision>=0),
 receipt_digest text not null check(receipt_digest ~ '^[0-9a-f]{64}$'),
 receipt jsonb not null check(jsonb_typeof(receipt)='object'),
 activated_at timestamptz not null
);
alter table private.character_skill_bank_backfills_v2 enable row level security;
revoke all on private.character_skill_bank_backfills_v2 from public,anon,authenticated;
