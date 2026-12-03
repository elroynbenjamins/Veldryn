do $$
declare r jsonb; k text; v jsonb;
expected jsonb:='{"accountExists":true,"ownedParties":1,"relatedParties":2,"activePartyMemberships":1,"otherMembersInOwnedParties":1,"ownedPartyActiveContracts":1,"otherPartyRewardReceiptsAtRisk":2,"otherPartyUnclaimedRewardsAtRisk":1,"ownUnclaimedPartyRewards":1,"hostedRuns":1,"relatedRuns":4,"activeRelatedRuns":2,"relatedRunStatuses":{"active":2,"completed":2},"otherDungeonRewardReceiptsAtRisk":2,"otherDungeonUnclaimedRewardsAtRisk":1,"ownUnclaimedDungeonRewards":1,"liveQueueTickets":2,"readyCheckStatuses":{"pending":1,"completed":1},"liveSlots":1}';
begin
 r:=pg_temp.social_preflight(pg_temp.uid(1));
 if r is distinct from expected then raise exception 'preflight mismatch: % expected %',r,expected;end if;
 r:=pg_temp.social_preflight(pg_temp.uid(4));
 if r->>'accountExists'<>'true' then raise exception 'unused account';end if;
 for k,v in select key,value from jsonb_each(r) where jsonb_typeof(value)='number' loop
  if v<>'0'::jsonb then raise exception 'unrelated count %: %',k,v;end if;
 end loop;
 r:=pg_temp.social_preflight(pg_temp.uid(99));
 if r->>'accountExists'<>'false' then raise exception 'missing account must not imply readiness';end if;
 if (select count(*) from public.coop_reward_entitlements)<>4 or (select count(*) from public.party_contract_reward_entitlements_v16)<>4 then raise exception 'preflight mutated rewards';end if;
end $$;
-- Demonstrate the hosted-run cascade in disposable data only, then roll it back.
begin;
delete from public.expedition_runs where id=pg_temp.uid(201);
do $$ begin
 if exists(select 1 from public.coop_reward_entitlements where run_id=pg_temp.uid(201)) then raise exception 'cascade reproduction failed';end if;
end $$;
rollback;
do $$ begin
 if (select count(*) from public.coop_reward_entitlements where run_id=pg_temp.uid(201))<>2 then raise exception 'rollback failed';end if;
end $$;
select 'PASS account-level shared party/run preflight, cross-character and cascade coverage';
