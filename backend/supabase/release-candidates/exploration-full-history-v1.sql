-- UNAPPLIED hosted storage candidate. No release flag or router change.
-- Persist only immutable quotes, draws, receipts and request bindings; never a duplicate wallet.
create table if not exists private.scouting_full_history_v1 (
 account_id uuid primary key references auth.users(id) on delete cascade,
 payload jsonb not null check(jsonb_typeof(payload)='object' and payload->>'version'='1'
  and jsonb_typeof(payload->'ledger')='object' and jsonb_typeof(payload->'claims')='object'
  and jsonb_typeof(payload->'claimRequests')='array'
  and not ((payload->'ledger') ?| array['wallets','authority','account','characters'])),
 updated_at timestamptz not null default now()
);
alter table private.scouting_full_history_v1 enable row level security;
revoke all on private.scouting_full_history_v1 from public,anon,authenticated,service_role;
grant select,insert,update on private.scouting_full_history_v1 to service_role;
-- Do not allow client access to frozen random seeds, private history or spendable projections.
