-- Claim all in the Rewards Inbox for players whose character helps in many dungeon runs.
--
-- Every reward was claimed on its own, and each one rewrote the whole game save. An
-- account with about a thousand assistance rewards ran into the 8 second limit, which
-- undid everything, so Claim all could never succeed for it. Assistance Marks are now
-- claimed in one step without touching the save; other rewards go 40 at a time, which
-- the app already repeats until the inbox is empty.
-- Assistance over the allowance (5 a day, 25 a week) is worth 0 Marks and is no longer
-- listed. The entitlements themselves stay as they are.

set local lock_timeout='5s';
create index if not exists coop_reward_entitlements_recipient_v1
 on public.coop_reward_entitlements(recipient_account_id,period_week_key);

create or replace FUNCTION private.reward_inbox_sync_v1(uid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 -- One inbox row per account/definition/season/reward scope, even when
 -- multiple party instances produced entitlements for that same scope.
 -- Prefer evidence of a completed claim; otherwise choose the earliest
 -- entitlement deterministically. Never sum awards across duplicate scopes.
 with party_rows as (
  select r.id as source_id,i.definition_id,i.season_key,r.reward_key,
    r.reward_json,r.created_at,
    coalesce(r.claimed_at,(select min(a.created_at) from public.server_action_receipts a
      where a.account_id=uid and a.action='party_contract_reward'
        and a.idempotency_key=i.definition_id||':'||i.season_key||':'||r.reward_key)) as claimed_at
  from public.party_contract_reward_entitlements_v16 r
  join public.party_contract_instances_v16 i on i.id=r.instance_id
  where r.account_id=uid
 ), canonical as (
  select distinct on (definition_id,season_key,reward_key) *
  from party_rows
  order by definition_id,season_key,reward_key,(claimed_at is null),
    claimed_at asc nulls last,created_at asc,source_id asc
 )
 insert into private.reward_inbox_v1(account_id,source_key,source_kind,source_id,title,body,attachments,created_at,claimed_at)
 select uid,'party:'||definition_id||':'||season_key||':'||reward_key,'party',source_id,
  case when reward_key like 'tier:%' then initcap(substr(reward_key,6))||' party reward' else 'Party contract reward' end,
  'Earned together. Your reward remains available after the weekly reset.',
  jsonb_build_array(jsonb_build_object('kind','gold','resourceId','gold','name','Gold','quantity',coalesce((reward_json->>'gold')::integer,0))),created_at,claimed_at
 from canonical
 on conflict(account_id,source_key) do update set claimed_at=excluded.claimed_at
 where private.reward_inbox_v1.claimed_at is null and excluded.claimed_at is not null;
 insert into private.reward_inbox_v1(account_id,source_key,source_kind,source_id,title,body,attachments,claimed_at)
 select uid,'guild:'||p.id,'guild',p.id,'Guild weekly reward','Your personal contribution qualified for this completed guild project.',
  '[{"kind":"gold","resourceId":"gold","name":"Gold","quantity":500}]',r.claimed_at
 from public.guild_project_instances p join public.guild_project_member_progress m on m.project_instance_id=p.id and m.account_id=uid
 left join public.guild_project_reward_claims r on r.project_instance_id=p.id and r.account_id=uid and r.reward_key='completion'
 where p.template_id='guild_weekly_shared_effort' and p.status='completed' and m.raw_points>=p.personal_reward_threshold
 on conflict(account_id,source_key) do update set claimed_at=excluded.claimed_at where private.reward_inbox_v1.claimed_at is null and excluded.claimed_at is not null;
 insert into private.reward_inbox_v1(account_id,source_key,source_kind,source_id,title,body,attachments,created_at,claimed_at)
 select uid,'dungeon:'||e.id,'dungeon',e.id,'Dungeon reward','Reward charges and bonuses are calculated when claimed.',
  jsonb_build_array(jsonb_build_object('kind','marks','resourceId','expedition_marks','name','Expedition Marks','quantity',coalesce((e.reward_json->>'marks')::integer,(e.reward_json->>'enhanced_marks')::integer,0))),e.period_date_key::timestamptz,e.claimed_at
 from public.coop_reward_entitlements e where e.recipient_account_id=uid
  -- Help beyond the daily and weekly allowance pays nothing, so it is not listed.
  and (e.claimed_at is not null or e.entitlement_kind<>'echo_assistance'
   or coalesce((e.reward_json->>'enhanced_marks')::integer,(e.reward_json->>'marks')::integer,0)>0)
 on conflict(account_id,source_key) do update set claimed_at=excluded.claimed_at where private.reward_inbox_v1.claimed_at is null and excluded.claimed_at is not null;
end $function$;

create or replace function public.reward_inbox_claim_all_v1() returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();r record;result jsonb;n integer:=0;blocked integer:=0;helped integer;marks bigint;at_time timestamptz;
begin
 if uid is null then raise exception 'AUTH_REQUIRED';end if;
 -- Same lock order as reward_inbox_claim_v1; before the sync, which locks inbox rows.
 perform pg_advisory_xact_lock(hashtextextended('party-reward:'||uid,0));
 perform pg_advisory_xact_lock(hashtextextended('party-account:'||uid,0));
 perform private.reward_inbox_sync_v1(uid);
 perform 1 from public.online_game_states where account_id=uid and character_id is not null for update;
 if not found then raise exception 'Sync a character before claiming rewards.';end if;
 at_time:=clock_timestamp();
 -- Assistance never spends reward charges and has no drops: only Marks, as in claim_coop_reward.
 with open as materialized (
  select i.id as mail_id,e.id as entitlement_id,e.run_id,
   greatest(0,coalesce((e.reward_json->>'enhanced_marks')::integer,(e.reward_json->>'marks')::integer,0)) as marks
  from private.reward_inbox_v1 i join public.coop_reward_entitlements e on e.id=i.source_id
  where i.account_id=uid and i.source_kind='dungeon' and i.claimed_at is null
   and e.recipient_account_id=uid and e.entitlement_kind='echo_assistance' and e.claimed_at is null
  for update of i,e
 ), paid as (
  update public.coop_reward_entitlements e set claimed_at=at_time,claim_request_id='inbox:'||o.mail_id,
   reward_json=e.reward_json||jsonb_build_object('marks',o.marks,'enhanced_reward',false,'live_fellowship_bonus',0,
    'live_fellowship_applied',false,'failure_consolation_applied',false)
  from open o where e.id=o.entitlement_id returning o.mail_id,o.entitlement_id,o.run_id,o.marks
 ), ledger as (
  insert into public.expedition_currency_ledger(account_id,run_id,currency,amount,reason,idempotency_key)
  select uid,run_id,'expedition_mark',p.marks,'coop_echo_assistance','coop-entitlement:'||entitlement_id from paid p
 ), read_mail as (
  update private.reward_inbox_v1 i set claimed_at=at_time from paid p where i.id=p.mail_id
 )
 select count(*),coalesce(sum(p.marks),0) into helped,marks from paid p;
 if helped>0 then
  insert into public.expedition_wallets(account_id) values(uid) on conflict do nothing;
  update public.expedition_wallets set expedition_marks=expedition_marks+marks,updated_at=at_time where account_id=uid;
 end if;
 for r in select id from private.reward_inbox_v1 where account_id=uid and claimed_at is null order by created_at,id loop
  exit when n>=40;
  result:=public.reward_inbox_claim_v1(r.id);
  if coalesce((result->>'blocked')::boolean,false) then blocked:=blocked+1;else n:=n+1;end if;
 end loop;
 return jsonb_build_object('claimed',helped+n,'blocked',blocked);
end $$;
revoke all on function private.reward_inbox_sync_v1(uuid),public.reward_inbox_claim_all_v1() from public,anon,authenticated;
grant execute on function public.reward_inbox_claim_all_v1() to authenticated;
grant execute on function private.reward_inbox_sync_v1(uuid) to service_role;

-- Entries without any value that are already listed. Only the listing goes.
delete from private.reward_inbox_v1 i using public.coop_reward_entitlements e
where i.source_kind='dungeon' and i.claimed_at is null and e.id=i.source_id and e.claimed_at is null
 and e.entitlement_kind='echo_assistance'
 and coalesce((e.reward_json->>'enhanced_marks')::integer,(e.reward_json->>'marks')::integer,0)<=0;
