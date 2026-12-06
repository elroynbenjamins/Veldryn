-- Apple commerce 08/22: supporter_badge
-- Promoted from docs/operations/apple-supporter-badge-candidate.sql (sha256 d5b9ded111cf5d76 of the LF-normalised file)
-- by tools/promote-apple-commerce-migrations.mjs. Do not edit by hand; change the candidate and regenerate.
--
-- NOT APPLIED TO ANY DATABASE. Apply these files one at a time, in filename order, staging first.
-- Never through `supabase db push` or backend/deploy-supabase.sh: the migration ledgers have drifted.
-- The "review only / do not deploy" wording inside the body is the candidate's own header, kept verbatim;
-- the owner decision of 2026-12-06 to ship iOS purchases is what promotes it.
-- Every table, function and role keeps its `_candidate` name: the server code refers to those names.
-- Scope: Apple Sandbox only. See docs/operations/ios-2-0-backend-reconciliation-20261206.md.
-- ===== reviewed candidate text below, unchanged =====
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

CREATE OR REPLACE FUNCTION private.player_badges_v1(p_account_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_staff text;v_supporter_active boolean:=false;v_vip_active boolean:=false;v_vip_plus_active boolean:=false;v_tier smallint:=0;
 v_show boolean:=true;v_choice text:='auto';v_selected text:='none';
 v_owned text[];v_featured text[]:=array[]::text[];v_profile text[]:=array[]::text[];
 v_exp timestamptz;v_promo_exp timestamptz;v_apple_exp timestamptz;
 v_until timestamptz:=now()+interval '120 seconds';
begin
 select role into v_staff from private.player_staff_badges_v1
  where account_id=p_account_id and enabled;
 if exists(select 1 from public.liveops_admin_users
    where account_id=p_account_id and enabled and role='owner')then v_staff:='admin';end if;
 select vip,vip_plus,supporter into v_vip_active,v_vip_plus_active,v_supporter_active from private.commerce_entitlements_v1(p_account_id);
 v_supporter_active:=coalesce(v_supporter_active,false);
 v_vip_plus_active:=coalesce(v_vip_plus_active,false);
 v_vip_active:=coalesce(v_vip_active,false) or v_vip_plus_active;
 v_tier:=private.supporter_badge_tier_v2(p_account_id);
 select coalesce(show_supporter,true),equipped_badge_id
 into v_show,v_choice from private.player_badge_preferences_v1
 where account_id=p_account_id;
 v_show:=coalesce(v_show,true);v_choice:=coalesce(v_choice,'auto');
 v_owned:=private.player_badge_unlocks_v1(p_account_id);

 if v_choice='auto' then
  select id into v_choice from (
   select id,ord from unnest(coalesce((select featured_badge_ids
     from private.player_badge_preferences_v1 where account_id=p_account_id),array[]::text[]))
     with ordinality as old_featured(id,ord)
   where id=any(v_owned) order by ord limit 1
  ) existing_selection;
  v_choice:=coalesce(v_choice,case when v_show then 'supporter' else 'none' end);
 end if;
 if v_choice=any(v_owned) then
  v_selected:=v_choice;
  v_featured:=array[v_selected];
 elsif v_choice in ('supporter','supporter_3m','supporter_6m','supporter_12m')
   and v_supporter_active
   and ((v_choice='supporter' and v_tier>=1)
     or (v_choice='supporter_3m' and v_tier>=3)
     or (v_choice='supporter_6m' and v_tier>=6)
     or (v_choice='supporter_12m' and v_tier>=12)) then
  v_selected:=v_choice;
 elsif (v_choice='vip' and v_vip_active) or (v_choice='vip_plus' and v_vip_plus_active) then
  v_selected:=v_choice;
 end if;

 -- The shelf keeps the player's own order, but only entries they can still wear today.
 select coalesce(array_agg(shelf.id order by shelf.ord),array[]::text[]) into v_profile from (
  select id,ord from unnest(coalesce((select profile_badge_ids
    from private.player_badge_preferences_v1 where account_id=p_account_id),array[]::text[]))
    with ordinality as chosen(id,ord)
  where id=any(v_owned)
    or (id='vip' and v_vip_active)
    or (id='vip_plus' and v_vip_plus_active)
    or (v_supporter_active and ((id='supporter' and v_tier>=1)
      or (id='supporter_3m' and v_tier>=3)
      or (id='supporter_6m' and v_tier>=6)
      or (id='supporter_12m' and v_tier>=12)))
  order by ord limit 3
 ) shelf;

 if v_supporter_active then
  select supporter_expires_at into v_exp
   from private.account_commerce_entitlements_v1
   where account_id=p_account_id and supporter_active
     and (supporter_expires_at is null or supporter_expires_at>now());
  select supporter_expires_at into v_promo_exp
   from private.commerce_promo_entitlements_v1
   where account_id=p_account_id and not supporter_lifetime
     and supporter_expires_at>now();
  if v_exp is not null then v_until:=least(v_until,v_exp);end if;
  if v_promo_exp is not null then v_until:=least(v_until,v_promo_exp);end if;
  select supporter_expires_at into v_apple_exp from private.apple_commerce_projection_candidate where account_id=p_account_id and supporter_expires_at>now();
  if v_apple_exp is not null then v_until:=least(v_until,v_apple_exp);end if;
 end if;
 return jsonb_build_object(
  'staff',v_staff,'supporter',v_supporter_active and v_selected like 'supporter%',
  'supporterAvailable',v_supporter_active,'supporterTierMonths',v_tier,
  'vipAvailable',v_vip_active,'vipPlusAvailable',v_vip_plus_active,
  'equippedBadgeId',nullif(v_selected,'none'),
  'extras',to_jsonb(v_featured),
  'featured',to_jsonb(v_profile),
  'validUntilMs',floor(extract(epoch from v_until)*1000)::bigint
 );
end; $function$;
