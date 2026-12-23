begin;

-- Tempering Core gained an early source: Refined Mineral Core is brewed from
-- Asterfall Mineral Essence, mined from level 1. The approved policy uses the
-- cheapest released source, so the stored purchase level moves from 20 to 1.
-- The market stays unreleased; no tradability, price or release flag changes.
insert into private.market_item_acquisition_policy_v16(
  item_id,asset_kind,tier,item_required_level,source_character_level,review_ref)
values
  ('TEMPERING_CORE','resource',null,null,1,'owner-approved-2026-12-23-released-source-gate')
on conflict(item_id,asset_kind) do update set
  tier=excluded.tier,item_required_level=excluded.item_required_level,
  source_character_level=excluded.source_character_level,review_ref=excluded.review_ref;

commit;
