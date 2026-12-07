-- Read-only. Lists open online-account deletion requests and how long each has been waiting,
-- against the 30-day promise the app makes. Changes nothing; safe to run on production.
--
-- Run it through tools/check-deletion-requests.mjs, or on its own:
--   backend/node_modules/.bin/supabase db query --project-ref <ref> -f docs/operations/account-deletion-open-requests.sql
--
-- Emits account IDs and dates only: no email, no player record, no request payload.
with open_requests as (
 select account_id,request_id,status,requested_at,
  floor(extract(epoch from (now()-requested_at))/86400)::int as waiting_days
 from private.online_account_deletion_requests_v1
 where status in ('pending_review','reviewing','erasure_blocked')
), judged as (
 select *,30-waiting_days as days_remaining,
  case
   when waiting_days>=30 then 'OVERDUE'
   when waiting_days>=23 then 'ACTION_NEEDED'
   when waiting_days>=7 then 'ELIGIBLE'
   else 'WITHDRAWAL_WINDOW'
  end as verdict
 from open_requests
)
select jsonb_build_object(
 'checkedAt',now(),
 'openCount',(select count(*) from judged),
 'overdue',(select count(*) from judged where verdict='OVERDUE'),
 'actionNeeded',(select count(*) from judged where verdict='ACTION_NEEDED'),
 'eligible',(select count(*) from judged where verdict='ELIGIBLE'),
 'withdrawalWindow',(select count(*) from judged where verdict='WITHDRAWAL_WINDOW'),
 'requests',coalesce((select jsonb_agg(jsonb_build_object(
   'accountId',account_id,'requestId',request_id,'status',status,
   'requestedAt',requested_at,'waitingDays',waiting_days,
   'daysRemaining',days_remaining,'verdict',verdict
  ) order by waiting_days desc) from judged),'[]'::jsonb)
) as deletion_request_report;
