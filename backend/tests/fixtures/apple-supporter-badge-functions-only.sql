-- Extracted without editing the source operations candidate.
-- Disposable PostgreSQL only. Original badge coverage + checkpoint functions;
-- intentionally excludes player_badges_v1, which requires unrelated UI tables.
-- REVIEW CANDIDATE ONLY. Requires apple-commerce-reader-candidate.sql.
-- Never deploy independently or without atomic source writes and badge checkpoints.
create function private.apple_supporter_coverage_math_candidate(
 p_now timestamptz,p_google_active boolean,p_google_exp timestamptz,
 p_promo_lifetime boolean,p_promo_exp timestamptz,p_apple_exp timestamptz
) returns table(active boolean,coverage_until timestamptz)
language sql immutable security invoker set search_path='' as $$
 select
  (coalesce(p_google_active,false) and (p_google_exp is null or p_google_exp>p_now))
   or coalesce(p_promo_lifetime,false) or coalesce(p_promo_exp>p_now,false) or coalesce(p_apple_exp>p_now,false),
  case when (coalesce(p_google_active,false) and p_google_exp is null) or coalesce(p_promo_lifetime,false)
  then null::timestamptz
  else greatest(case when coalesce(p_google_active,false) and p_google_exp>p_now then p_google_exp end,
    case when p_promo_exp>p_now then p_promo_exp end,
    case when p_apple_exp>p_now then p_apple_exp end) end
$$;
revoke all on function private.apple_supporter_coverage_math_candidate(timestamptz,boolean,timestamptz,boolean,timestamptz,timestamptz) from public,anon,authenticated,service_role;

create function private.apple_supporter_coverage_candidate(p_account_id uuid)
returns table(active boolean,coverage_until timestamptz)
language sql stable security invoker set search_path='' as $$
 select c.active,c.coverage_until from (select 1) seed
 left join private.account_commerce_entitlements_v1 e on e.account_id=p_account_id
 left join private.commerce_promo_entitlements_v1 p on p.account_id=p_account_id
 left join private.apple_commerce_projection_candidate a on a.account_id=p_account_id
 cross join lateral private.apple_supporter_coverage_math_candidate(now(),e.supporter_active,e.supporter_expires_at,p.supporter_lifetime,p.supporter_expires_at,a.supporter_expires_at) c
$$;
revoke all on function private.apple_supporter_coverage_candidate(uuid) from public,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.refresh_supporter_badge_progress_v2(p_account_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_active boolean:=false;
 v_coverage timestamptz;v_previous private.supporter_badge_progress_v2%rowtype;
 v_now timestamptz:=now();v_end timestamptz;v_added numeric(20,3):=0;
begin
 if p_account_id is null then return;end if;
 select active,coverage_until into v_active,v_coverage from private.apple_supporter_coverage_candidate(p_account_id);

 select * into v_previous from private.supporter_badge_progress_v2
  where account_id=p_account_id for update;
 if not found then
  if v_active then
   insert into private.supporter_badge_progress_v2
     (account_id,verified_since,coverage_until,last_verified_at,credited_seconds,last_checkpoint_at,accruing)
   values(p_account_id,v_now,v_coverage,v_now,0,v_now,true);
  end if;
  return;
 end if;
 -- Settle only time actually covered by the PREVIOUS verified entitlement.
 -- A late renewal after expiry never credits the gap, but keeps past progress.
 if v_previous.accruing then
  v_end:=least(v_now,coalesce(v_previous.coverage_until,v_now));
  v_added:=greatest(0,extract(epoch from (v_end-v_previous.last_checkpoint_at)));
 end if;
 update private.supporter_badge_progress_v2
 set credited_seconds=credited_seconds+v_added,
     last_checkpoint_at=v_now,
     last_verified_at=v_now,
     coverage_until=case when v_active then v_coverage else v_now end,
     accruing=v_active
 where account_id=p_account_id;
end; $function$;

