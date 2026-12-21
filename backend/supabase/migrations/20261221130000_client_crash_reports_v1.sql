-- Client crash reports.
--
-- Why: the mobile app had no crash telemetry. Google Play reports every fatal JavaScript
-- error as a bare com.facebook.react.common.JavascriptException with no message, so a
-- crash cluster could not be traced to a line of code. The client now stores the JS
-- message and stack on the device when an error is fatal (or is caught by the root error
-- boundary) and uploads it here on the next launch.
--
-- Shape:
--   private.client_crash_reports      the reports; no direct client access at all
--   public.report_client_crash_v1     the only write path, callable by anon and signed-in
--                                     clients because a crash can happen before sign-in
--
-- The write path is open to the publishable key, so it defends itself: every text field
-- is truncated, the client-generated id makes a retry idempotent, a signed-in account is
-- limited to 30 reports an hour, and the table as a whole accepts at most 2,000 a day.
-- Read the reports with the service role (SQL editor); nothing is exposed to players.

create table if not exists private.client_crash_reports (
  id uuid primary key,
  received_at timestamptz not null default now(),
  occurred_at timestamptz,
  user_id uuid,
  fatal boolean not null default true,
  source text not null,
  error_name text,
  message text not null,
  stack text,
  component_stack text,
  screen text,
  app_version text,
  build_number text,
  source_commit text,
  release_channel text,
  platform text,
  os_version text,
  device_model text
);

create index if not exists client_crash_reports_received_at_idx
  on private.client_crash_reports (received_at desc);
create index if not exists client_crash_reports_user_received_idx
  on private.client_crash_reports (user_id, received_at desc)
  where user_id is not null;

alter table private.client_crash_reports enable row level security;
revoke all on table private.client_crash_reports from public,anon,authenticated;

create or replace function public.report_client_crash_v1(p_report jsonb)
returns boolean
language plpgsql
security definer
set search_path=''
as $$
declare
  v_id uuid;
  v_user uuid := auth.uid();
  v_message text;
  v_occurred timestamptz;
begin
  if p_report is null or jsonb_typeof(p_report) <> 'object' then
    return false;
  end if;

  begin
    v_id := (p_report->>'id')::uuid;
  exception when others then
    return false;
  end;
  v_message := left(coalesce(p_report->>'message',''), 2000);
  if v_id is null or v_message = '' then
    return false;
  end if;

  begin
    v_occurred := (p_report->>'occurredAt')::timestamptz;
  exception when others then
    v_occurred := null;
  end;

  -- A retry of a report that already arrived is a success, so the client drops it.
  if exists (select 1 from private.client_crash_reports where id = v_id) then
    return true;
  end if;

  -- Rate limits. A refused report returns true as well: the client must not keep
  -- retrying a report the server has decided not to store.
  if v_user is not null and (
    select count(*) from private.client_crash_reports
    where user_id = v_user and received_at > now() - interval '1 hour'
  ) >= 30 then
    return true;
  end if;
  if (
    select count(*) from private.client_crash_reports
    where received_at > now() - interval '1 day'
  ) >= 2000 then
    return true;
  end if;

  insert into private.client_crash_reports
    (id,occurred_at,user_id,fatal,source,error_name,message,stack,component_stack,screen,
     app_version,build_number,source_commit,release_channel,platform,os_version,device_model)
  values
    (v_id,
     v_occurred,
     v_user,
     coalesce(p_report->>'fatal','true') <> 'false',
     left(coalesce(p_report->>'source','unknown'), 32),
     left(p_report->>'name', 120),
     v_message,
     left(p_report->>'stack', 16000),
     left(p_report->>'componentStack', 8000),
     left(p_report->>'screen', 120),
     left(p_report->>'appVersion', 32),
     left(p_report->>'buildNumber', 32),
     left(p_report->>'sourceCommit', 64),
     left(p_report->>'releaseChannel', 32),
     left(p_report->>'platform', 16),
     left(p_report->>'osVersion', 32),
     left(p_report->>'deviceModel', 120))
  on conflict (id) do nothing;

  return true;
end;
$$;

revoke all on function public.report_client_crash_v1(jsonb) from public,anon,authenticated;
grant execute on function public.report_client_crash_v1(jsonb) to anon,authenticated;
