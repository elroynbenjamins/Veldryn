-- Player Market V25: what the buy popup shows, in the requests the app already makes.
--
-- 1. The Buy list says from what to what price a material is listed: highUnitGold next to bestUnitGold.
-- 2. One material brings its listings, cheapest first, with the public name of the seller, and the average price of the
--    last 30 days. From these the app works out any amount itself, so choosing an amount needs no request. Buying still
--    sends the total that was shown, and the server refuses to charge more than that.
--
-- The amount ladder of V19 is no longer sent: the listings say the same and more. No new function, no new right, and
-- access, the emergency stop and the price rules are the ones of before.
begin;
set local lock_timeout='5s';

create or replace function private.market_resource_depth_v19(
  p_search text default null,
  p_actor uuid default null,
  p_limit integer default 30,
  p_offset integer default 0
) returns jsonb language plpgsql stable security invoker set search_path='' as $market_depth_25$
declare v_entries jsonb;v_total bigint;
begin
  if p_search is not null and (length(p_search) not between 1 and 60
      or p_search !~ '^[A-Za-z0-9_ :\-]+$')
    or p_limit is null or p_limit not between 1 and 60
    or p_offset is null or p_offset not between 0 and 1000
  then raise exception 'invalid_market_browse_request';end if;

  if not exists(select 1 from private.market_runtime_guard_v1
      where singleton and trading_enabled and snapshot_bridge_ready)
  then raise exception 'market_disabled';end if;

  with grouped as (
    select e.item_id,
      sum(e.quantity) as units,
      count(*) as listings,
      min(e.unit_price) as best_unit_price,
      max(e.unit_price) as high_unit_price,
      coalesce(sum(e.quantity) filter (where e.seller_account_id=p_actor),0) as mine_units,
      count(*) filter (where e.seller_account_id=p_actor) as mine_listings
    from private.market_eligible_resource_offers_v19 e
    where p_search is null or lower(e.item_id) like '%'||lower(p_search)||'%'
    group by e.item_id
  ), ranked as (
    select grouped.*,row_number() over (order by grouped.item_id) as page_rank
    from grouped
  ), page as (
    select * from ranked where page_rank>p_offset and page_rank<=p_offset+p_limit
  )
  select (select count(*) from grouped),
    coalesce(jsonb_agg(jsonb_build_object(
      'itemId',page.item_id,
      'units',page.units,
      'listings',page.listings,
      'bestUnitGold',page.best_unit_price,
      'highUnitGold',page.high_unit_price,
      'mineUnits',page.mine_units,
      'mineListings',page.mine_listings
    ) order by page.page_rank),'[]'::jsonb)
  into v_total,v_entries from page;

  return jsonb_build_object('entries',coalesce(v_entries,'[]'::jsonb),
    'total',coalesce(v_total,0),'offset',p_offset,'limit',p_limit,
    'hasMore',coalesce(v_total,0)>p_offset+p_limit);
end;
$market_depth_25$;

-- The listings are read for this one material only. V19 read the whole board for it and lost materials behind the 60th.
-- 30 listings of others is three times what one purchase can take (ten); nobody can have more than 20 of their own.
create or replace function private.market_material_v19(p_item_id text)
returns jsonb language plpgsql stable security definer set search_path='' as $market_material_25$
declare
  v_actor uuid:=public.market_actor_v18();
  v_guide jsonb;
  v_book jsonb;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  if p_item_id is null or pg_catalog.length(p_item_id) not between 1 and 180
    or p_item_id !~ '^[A-Za-z0-9_:-]+$'
  then raise exception 'invalid_market_request';end if;
  -- Refuses a closed Market and answers approved=false for anything unpriced or untradable.
  v_guide:=public.market_price_guide_v18(p_item_id);
  if v_guide->>'approved' is distinct from 'true' then return v_guide;end if;

  with book as (
    select e.quantity,e.unit_price,e.seller_account_id,e.seller_account_id=v_actor as mine,
      row_number() over (order by e.unit_price,e.created_at,e.offer_id) as place,
      row_number() over (partition by e.seller_account_id=v_actor order by e.unit_price,e.created_at,e.offer_id) as rank
    from private.market_eligible_resource_offers_v19 e where e.item_id=p_item_id
  )
  select pg_catalog.jsonb_build_object(
    'units',coalesce(sum(book.quantity),0),
    'listings',count(*),
    'bestUnitGold',min(book.unit_price),
    'highUnitGold',max(book.unit_price),
    'mineUnits',coalesce(sum(book.quantity) filter (where book.mine),0),
    'mineListings',count(*) filter (where book.mine),
    'offers',coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'units',book.quantity,'unitGold',book.unit_price,'mine',book.mine,
      'seller',coalesce(nullif(pg_catalog.btrim(profile.social_name),''),nullif(pg_catalog.btrim(profile.display_name),''),'Adventurer')) order by book.place)
      filter (where book.rank<=30),'[]'::jsonb))
  into v_book
  from book left join public.player_profiles profile on profile.account_id=book.seller_account_id;

  return v_guide||v_book||pg_catalog.jsonb_build_object('averageUnitGold',(
    select pg_catalog.round(sum(h.gross_gold)/sum(h.quantity))::bigint
    from private.market_completed_sale_history_v13 h
    where h.item_id=p_item_id and h.asset_kind='resource' and h.sold_at>now()-interval '30 days'));
end;
$market_material_25$;

revoke all on function private.market_resource_depth_v19(text,uuid,integer,integer),private.market_material_v19(text)
  from public,anon,authenticated,service_role;
commit;
