-- Add read-only stable full-board sorts. V23 stays untouched for older clients.
-- All browse visibility, equipment eligibility and tester authority are the V24/V23 originals.
begin;
create function public.market_equipment_browse_v28(
  p_item_ids text[] default null,
  p_sort text default 'price_asc',
  p_limit integer default 30,
  p_offset integer default 0
) returns jsonb language plpgsql stable security definer set search_path='' as $market_gear_browse$
declare
  v_actor uuid:=private.market_require_access_v24(false,true);
  v_rows jsonb;
  v_total bigint;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  if p_sort is null or p_sort not in ('price_asc','price_desc','rarity_desc','newest','oldest')
    or p_limit is null or p_limit not between 1 and 60
    or p_offset is null or p_offset not between 0 and 10000
    -- A class filter can be long -- a class wears a few hundred of the 578
    -- live pieces -- but it is still a bounded list of well-formed ids.
    or (p_item_ids is not null and (pg_catalog.cardinality(p_item_ids)>800
        or exists(select 1 from pg_catalog.unnest(p_item_ids) as f(id)
           where f.id is null or pg_catalog.length(f.id) not between 1 and 180
             or f.id !~ '^[A-Za-z0-9_:-]+$')))
  then raise exception 'invalid_market_request';end if;
  if not private.market_equipment_open_v23()
  then raise exception 'market_equipment_disabled';end if;

  select pg_catalog.count(*) into v_total
    from private.market_eligible_equipment_offers_v23 e
    where (p_item_ids is null or e.item_id=any(p_item_ids));

  select coalesce(pg_catalog.jsonb_agg(entry order by rank),'[]'::jsonb)
    into v_rows from (
      select private.market_equipment_listing_v23(e.offer_id)
        ||pg_catalog.jsonb_build_object('mine',e.seller_account_id=v_actor) as entry,
        row_number() over(order by
          case when p_sort='price_asc' then e.unit_price end asc,
          case when p_sort='price_desc' then e.unit_price end desc,
          case when p_sort='rarity_desc' then case e.exact_receipt->>'rarity'
            when 'mythic' then 6 when 'legendary' then 5 when 'epic' then 4
            when 'rare' then 3 when 'uncommon' then 2 when 'common' then 1 else 0 end end desc,
          case when p_sort='rarity_desc' then e.unit_price end asc,
          case when p_sort='oldest' then e.created_at end asc,
          e.created_at desc,
          e.offer_id) as rank
      from private.market_eligible_equipment_offers_v23 e
      where (p_item_ids is null or e.item_id=any(p_item_ids))
      order by rank limit p_limit offset p_offset) page;

  return pg_catalog.jsonb_build_object(
    'entries',v_rows,'total',v_total,'limit',p_limit,'offset',p_offset);
end;
$market_gear_browse$;


revoke all on function public.market_equipment_browse_v28(text[],text,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.market_equipment_browse_v28(text[],text,integer,integer) to authenticated;
commit;
