-- REVIEW ONLY. DO NOT EXECUTE AGAINST STAGING OR PRODUCTION.
-- Gold writer is unmounted and intentionally fails until the schema is reviewed.
-- Requires explicit approval of a solo reward policy, active-character handling,
-- shared account lock ordering, all other reward writers, and Inbox client support.
-- The new source is an already-paid historical record, never a claim entitlement.
/*
create table private.combat_v2_canonical_gold_sources_review_v1(
 grant_source_id text primary key,
 account_id uuid not null references auth.users(id),
 character_id uuid not null references public.characters(id),
 amount bigint not null check(amount > 0),
 created_at timestamptz not null default now()
);
alter table private.combat_v2_canonical_gold_sources_review_v1 enable row level security;
revoke all on private.combat_v2_canonical_gold_sources_review_v1 from public,anon,authenticated;
alter table private.reward_inbox_v1 drop constraint reward_inbox_v1_source_kind_check;
alter table private.reward_inbox_v1 add constraint reward_inbox_v1_source_kind_check
 check(source_kind in ('party','guild','dungeon','gift','combat_v2_solo'));
alter table private.reward_inbox_v1 add constraint reward_inbox_v1_solo_already_paid_check
 check(source_kind <> 'combat_v2_solo' or claimed_at is not null);
-- Ensure all claim/sync/UI implementations explicitly recognize the history-only source.
-- No service grants, public RPC, or activation in this proposal.
*/
