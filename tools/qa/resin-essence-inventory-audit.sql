-- READ-ONLY inventory audit: resins, essences and alchemy binders.
-- Shows per-material total stock across all accounts (inventory + bank),
-- account count, median and max stack size, to identify materials that
-- accumulate faster than players can spend them.
-- No writes, no locks, no mutations. Safe for production read replica.

with target_items(item_id, family) as (values
  -- Binding resins
  ('VERDANT_BINDING_RESIN',   'resin'),
  ('IRONWOOD_BINDING_RESIN',  'resin'),
  ('OATHGLASS_SOLVENT',       'resin'),
  ('SUNSCAR_DUNE_BINDER',     'resin'),
  ('GLASSBOUND_BINDER',       'resin'),
  ('SUNFUSED_FIXATIVE',       'resin'),
  ('RIMEWARD_DISTILLATE',     'resin'),
  ('CINDERHEART_ELIXIR',      'resin'),
  -- Botanical essences (herbalism rare finds)
  ('ASTERFALL_BOTANICAL_ESSENCE',   'botanical_essence'),
  ('SUNSCAR_BOTANICAL_ESSENCE',     'botanical_essence'),
  ('FROSTMARCH_BOTANICAL_ESSENCE',  'botanical_essence'),
  ('ASHLANDS_BOTANICAL_ESSENCE',    'botanical_essence'),
  -- Mineral essences (mining rare finds)
  ('ASTERFALL_MINERAL_ESSENCE',     'mineral_essence'),
  -- Equipment 2.0 essences (hunt drops)
  ('EQ2_MIRAGE_ESSENCE',    'eq2_essence'),
  ('EQ2_RIME_ESSENCE',      'eq2_essence'),
  -- Rime Resin (Frostmarch material, used in Rimeward Distillate)
  ('RIME_RESIN',             'resin')
),
-- Unnest inventory and bank stacks from every saved game state
stacks as (
  select
    g.account_id,
    t.item_id,
    t.family,
    loc.location,
    (x->>'quantity')::int as quantity
  from public.online_game_states g
  cross join lateral (values
    ('inventory', g.state #> '{inventory,stacks}'),
    ('bank',      g.state #> '{bank,stacks}')
  ) as loc(location, arr)
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(loc.arr) = 'array' then loc.arr else '[]'::jsonb end
  ) x
  join target_items t on t.item_id = x->>'itemId'
  where x->>'quantity' ~ '^[1-9][0-9]*$'
),
-- Per-account totals
per_account as (
  select
    item_id,
    family,
    account_id,
    sum(quantity) filter (where location = 'inventory') as inv_qty,
    sum(quantity) filter (where location = 'bank')      as bank_qty,
    sum(quantity)                                        as total_qty
  from stacks
  group by item_id, family, account_id
)
select
  family,
  item_id,
  count(distinct account_id)        as accounts_holding,
  coalesce(sum(total_qty), 0)       as total_stock,
  coalesce(sum(inv_qty), 0)         as total_in_inventory,
  coalesce(sum(bank_qty), 0)        as total_in_bank,
  round(avg(total_qty), 1)          as avg_per_account,
  percentile_cont(0.5) within group (order by total_qty) as median_per_account,
  max(total_qty)                    as max_per_account
from per_account
group by family, item_id
order by
  family,
  total_stock desc;
