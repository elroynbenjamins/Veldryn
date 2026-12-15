-- REVIEW ONLY, outside ordered migrations. Do not apply to a live database.
-- A future migration must add real run/receipt foreign keys and deletion
-- semantics once the canonical settlement store is selected. No reward writes.
begin;
create table private.stat_tree_mastery_room_checkpoints_draft (
 run_id text not null check(length(run_id) between 1 and 160),
 room_index integer not null check(room_index between 0 and 99),
 receipt_id text not null check(length(receipt_id) between 1 and 160),
 previous_receipt_id text,
 previous_room_index integer generated always as (case when room_index>0 then room_index-1 else null end) stored,
 build_digest text not null check(build_digest ~ '^[0-9a-f]{64}$'),
 payload jsonb not null,
 payload_digest text not null check(payload_digest ~ '^[0-9a-f]{64}$'),
 created_at timestamptz not null default now(),
 primary key(run_id,room_index),
 unique(run_id,receipt_id),
 unique(run_id,room_index,receipt_id,build_digest),
 foreign key(run_id,previous_room_index,previous_receipt_id,build_digest)
 references private.stat_tree_mastery_room_checkpoints_draft(run_id,room_index,receipt_id,build_digest),
 check((room_index=0 and previous_receipt_id is null) or (room_index>0 and previous_receipt_id is not null and previous_receipt_id<>receipt_id)),
 check((jsonb_typeof(payload)='object' and octet_length(payload::text)<=262144 and
  payload->>'schema'='mastery-room-checkpoint-v1' and payload->>'runId'=run_id and
  payload->>'completedRoom'=room_index::text and payload->>'receiptId'=receipt_id and
  (payload->>'previousReceiptId') is not distinct from previous_receipt_id and
  payload->>'buildDigest'=build_digest) is true)
);
alter table private.stat_tree_mastery_room_checkpoints_draft enable row level security;
revoke all on private.stat_tree_mastery_room_checkpoints_draft from public,anon,authenticated,service_role;
commit;
