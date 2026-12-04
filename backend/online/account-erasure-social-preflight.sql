-- Internal read-only preflight QUERY, not a migration or public RPC.
-- $1 must be an account ID derived from an authorized server-side erasure job.
-- A successful query does NOT establish that an account is safe to delete.
with actor as (select $1::uuid as id),
owned_characters as (
 select c.id from public.characters c join actor a on c.account_id=a.id
),
owned_parties as (
 select p.id from public.parties p cross join actor a
 where p.leader_account_id=a.id or p.leader_character_id in (select id from owned_characters)
),
related_parties as (
 select id from owned_parties union
 select m.party_id from public.party_members m cross join actor a
 where m.account_id=a.id or m.character_id in (select id from owned_characters)
),
hosted_runs as (
 select r.id from public.expedition_runs r join actor a on r.created_by=a.id
),
related_runs as (
 select id from hosted_runs union
 select r.id from public.expedition_runs r join actor a on r.controller_account_id=a.id union
 select m.run_id from public.expedition_run_members m cross join actor a
 where m.account_id=a.id or m.source_account_id=a.id or m.active_participant_account_id=a.id
 or m.character_id in (select id from owned_characters) union
 select m.run_id from public.coop_run_access_memberships m join actor a on m.account_id=a.id union
 select e.run_id from public.coop_reward_entitlements e cross join actor a
 where e.recipient_account_id=a.id or e.character_id in (select id from owned_characters) union
 select s.run_id from public.live_dungeon_account_slots s cross join actor a
 where s.run_id is not null and (s.account_id=a.id or s.character_id in (select id from owned_characters))
)
select pg_catalog.jsonb_build_object(
 'accountExists',exists(select 1 from auth.users u join actor a on u.id=a.id),
 'ownedParties',(select count(*) from owned_parties),
 'relatedParties',(select count(*) from related_parties),
 'activePartyMemberships',(select count(*) from public.party_members m cross join actor a
  where m.left_at is null and (m.account_id=a.id or m.character_id in (select id from owned_characters))),
 'otherMembersInOwnedParties',(select count(*) from public.party_members m cross join actor a
  where m.party_id in (select id from owned_parties) and m.account_id<>a.id and m.left_at is null),
 'ownedPartyActiveContracts',(select count(*) from public.party_contract_instances_v16 i where i.party_id in (select id from owned_parties) and i.status='active'),
 'otherPartyRewardReceiptsAtRisk',(select count(*) from public.party_contract_reward_entitlements_v16 e
  join public.party_contract_instances_v16 i on i.id=e.instance_id cross join actor a
  where i.party_id in (select id from owned_parties) and e.account_id<>a.id),
 'otherPartyUnclaimedRewardsAtRisk',(select count(*) from public.party_contract_reward_entitlements_v16 e
  join public.party_contract_instances_v16 i on i.id=e.instance_id cross join actor a
  where i.party_id in (select id from owned_parties) and e.account_id<>a.id and e.claimed_at is null),
 'ownUnclaimedPartyRewards',(select count(*) from public.party_contract_reward_entitlements_v16 e join actor a on e.account_id=a.id where e.claimed_at is null),
 'hostedRuns',(select count(*) from hosted_runs),
 'relatedRuns',(select count(*) from related_runs),
 'activeRelatedRuns',(select count(*) from public.expedition_runs r where r.id in (select id from related_runs) and r.status='active'),
 'relatedRunStatuses',coalesce((select pg_catalog.jsonb_object_agg(status,n) from (
  select r.status,count(*) n from public.expedition_runs r where r.id in (select id from related_runs) group by r.status
 ) counts),'{}'::jsonb),
 'otherDungeonRewardReceiptsAtRisk',(select count(*) from public.coop_reward_entitlements e cross join actor a
  where e.run_id in (select id from hosted_runs) and e.recipient_account_id<>a.id),
 'otherDungeonUnclaimedRewardsAtRisk',(select count(*) from public.coop_reward_entitlements e cross join actor a
  where e.run_id in (select id from hosted_runs) and e.recipient_account_id<>a.id and e.claimed_at is null),
 'ownUnclaimedDungeonRewards',(select count(*) from public.coop_reward_entitlements e join actor a on e.recipient_account_id=a.id where e.claimed_at is null),
 'liveQueueTickets',(select count(*) from public.matchmaking_tickets t cross join actor a
  where (t.account_id=a.id or t.character_id in (select id from owned_characters)) and t.mode='live'
  and (t.status in ('reserved','matched') or (t.status='queued' and t.heartbeat_expires_at>pg_catalog.statement_timestamp()))),
 'readyCheckStatuses',coalesce((select pg_catalog.jsonb_object_agg(status,n) from (
  select c.status,count(*) n from public.coop_ready_checks c
  where c.party_id in (select id from related_parties) or c.run_id in (select id from related_runs) group by c.status
 ) counts),'{}'::jsonb),
 'liveSlots',(select count(*) from public.live_dungeon_account_slots s cross join actor a
  where s.account_id=a.id or s.character_id in (select id from owned_characters))
);
