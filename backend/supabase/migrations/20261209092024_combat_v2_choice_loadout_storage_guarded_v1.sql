-- Additive storage only. No public API, player backfill, or gameplay activation.
create schema if not exists private;
do $$ begin
 if to_regclass('private.combat_v2_choice_allocations_v1') is not null or to_regclass('private.combat_v2_character_builds_v1') is not null then raise exception 'competing choice storage exists; reconcile before migrating'; end if;
end $$;
create table private.combat_v2_choice_loadouts_review_v1 (
 character_id uuid primary key references public.characters(id) on delete cascade,
 account_id uuid not null,
 revision bigint not null check(revision between 1 and 9007199254740990),
 state jsonb not null check(jsonb_typeof(state)='object' and octet_length(state::text)<=65536),
 unique(character_id,account_id),
 check((state->>'accountId'=account_id::text and state#>>'{builds,characterId}'=character_id::text and state#>>'{builds,revision}'=revision::text and state->>'schema'='choice-loadout-review-v1' and jsonb_typeof(state->'trees')='array' and jsonb_array_length(case when jsonb_typeof(state->'trees')='array' then state->'trees' else '[]'::jsonb end)=2) is true)
);
create table private.combat_v2_choice_loadout_receipts_review_v1 (
 character_id uuid not null,account_id uuid not null,
 request_id text not null check(length(request_id) between 1 and 128),
 fingerprint text not null check(fingerprint ~ '^[0-9a-f]{64}$'),
 revision bigint not null check(revision between 1 and 9007199254740990),
 primary key(character_id,account_id,request_id),
 foreign key(character_id,account_id) references private.combat_v2_choice_loadouts_review_v1(character_id,account_id) on delete cascade
);
alter table private.combat_v2_choice_loadouts_review_v1 enable row level security;
alter table private.combat_v2_choice_loadout_receipts_review_v1 enable row level security;
revoke all on private.combat_v2_choice_loadouts_review_v1,private.combat_v2_choice_loadout_receipts_review_v1 from public,anon,authenticated,service_role;
