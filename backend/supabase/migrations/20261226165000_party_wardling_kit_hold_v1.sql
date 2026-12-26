-- Keep the prospective companion on hold pending full engine/device review.
-- No ownership, price, reward, or other offer is altered.
update public.party_sigil_shop_catalogue_v1
set enabled=false
where offer_id='psigil_companion_wardling' and reward_id='PARTY_COMPANION_WARDLING';
