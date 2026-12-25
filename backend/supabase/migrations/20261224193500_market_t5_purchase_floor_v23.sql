-- Player Market: the Tier 5 purchase floor, approved.
--
-- market_equipment_tier_policy_v16 carries one number per tier: the character
-- level a buyer must have reached before the Market will hand them gear of
-- that tier. It is not a price. It exists so a level-8 character cannot be
-- handed an endgame piece by a rich alt and skip the game.
--
-- T1 through T4 were approved on 2026-11-12 at 6, 18, 30 and 52. T5 was left
-- 'provisional-unapproved' with no number, which does not merely withhold a
-- rule -- market_acquisition_requirement_v16 returns null for an unapproved
-- tier and the purchase raises market_level_required. So an unapproved T5 is
-- not "T5 trades freely", it is "T5 cannot be bought at all".
--
-- T5 gear is worn from level 52 to 56. The approved floors sit a few levels
-- past the tier's own wear level -- T1 +4, T2 +2, T3 +4, T4 +8 -- so 60 is
-- four past T5's top. A buyer can wear the piece before they may buy it,
-- which is the shape of every other tier.
--
-- The rarity premium rides on top and is unchanged: a mythic T5 piece asks
-- level 68, a common one level 60. Characters cap at 100.
--
-- This is a tuning number, not a structural one. Moving it is this one row.
begin;
set local lock_timeout='5s';

update private.market_equipment_tier_policy_v16
  set market_purchase_floor=60,
      owner_approved=true,
      review_ref='owner-approved-2026-12-23-all-tiers'
  where tier='T5';

-- T6 to T9 stay unapproved on purpose: no gear of those tiers exists yet, and
-- a floor invented now would be a number nobody chose with anything in hand.
commit;
