-- DISPOSABLE QA ONLY: immutable choice combat inputs and one outcome per
-- reservation. No player wallet, XP, inventory, Inbox or public RPC writes.
-- Deliberately separate from the deployed loadout storage migration.
create table private.combat_v2_choice_encounters_review_v1 (
 reservation_id text primary key check(reservation_id ~ '^[A-Za-z0-9_:-]{1,128}$'),
 account_id uuid not null,
 character_id uuid not null,
 request_digest text not null check(request_digest ~ '^[0-9a-f]{64}$'),
 snapshot_digest text not null check(snapshot_digest ~ '^[0-9a-f]{64}$'),
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=262144),
 foreign key(character_id,account_id) references private.combat_v2_choice_loadouts_review_v1(character_id,account_id) on delete cascade,
 unique(reservation_id,account_id,character_id,snapshot_digest),
 check((payload->>'digest'=snapshot_digest and payload->>'requestDigest'=request_digest
  and payload#>>'{source,reservationId}'=reservation_id and payload#>>'{source,accountId}'=account_id::text
  and payload#>>'{source,characterId}'=character_id::text and payload->>'schema'='choice-encounter-review-v1') is true)
);
create table private.combat_v2_choice_outcomes_review_v1 (
 reservation_id text primary key,
 account_id uuid not null,
 character_id uuid not null,
 snapshot_digest text not null,
 outcome_digest text not null check(outcome_digest ~ '^[0-9a-f]{64}$'),
 receipt jsonb not null check(jsonb_typeof(receipt)='object' and octet_length(receipt::text)<=65536),
 foreign key(reservation_id,account_id,character_id,snapshot_digest) references private.combat_v2_choice_encounters_review_v1(reservation_id,account_id,character_id,snapshot_digest) on delete cascade,
 check((receipt->>'reservationId'=reservation_id and receipt->>'accountId'=account_id::text and receipt->>'characterId'=character_id::text
  and receipt->>'snapshotDigest'=snapshot_digest and receipt->>'digest'=outcome_digest and receipt->>'rewardStatus'='not_granted') is true)
);
alter table private.combat_v2_choice_encounters_review_v1 enable row level security;
alter table private.combat_v2_choice_outcomes_review_v1 enable row level security;
revoke all on private.combat_v2_choice_encounters_review_v1,private.combat_v2_choice_outcomes_review_v1 from public,anon,authenticated,service_role;

-- Review-only reward credit ledger. Outcome stays immutable; credit state
-- is a separate receipt. Do not mount or apply to production as-is.
alter table private.combat_v2_choice_outcomes_review_v1 add unique(reservation_id,account_id,character_id,snapshot_digest,outcome_digest);
create table private.combat_v2_choice_rewards_review_v1 (
 reservation_id text primary key,account_id uuid not null,character_id uuid not null,
 snapshot_digest text not null,outcome_digest text not null,
 receipt_digest text not null check(receipt_digest ~ '^[0-9a-f]{64}$'),
 receipt jsonb not null check(jsonb_typeof(receipt)='object' and octet_length(receipt::text)<=65536),
 foreign key(reservation_id,account_id,character_id,snapshot_digest,outcome_digest)
 references private.combat_v2_choice_outcomes_review_v1(reservation_id,account_id,character_id,snapshot_digest,outcome_digest) on delete cascade,
 check((receipt->>'reservationId'=reservation_id and receipt->>'accountId'=account_id::text and receipt->>'characterId'=character_id::text and receipt->>'snapshotDigest'=snapshot_digest and receipt->>'outcomeDigest'=outcome_digest and receipt->>'digest'=receipt_digest) is true)
);
alter table private.combat_v2_choice_rewards_review_v1 enable row level security;
revoke all on private.combat_v2_choice_rewards_review_v1 from public,anon,authenticated,service_role;
