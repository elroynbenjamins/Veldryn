-- Player Market: more trades between the same two accounts while a handful of testers trade with each other.
--
-- RELEASE CANDIDATE: not a migration. The owner approved 6 trades a day per buyer and seller. A test with two or three
-- people reaches that in minutes, and every listing a purchase takes from counts as one trade. This raises it to 200.
-- Before the public release, set it back:
--   update private.market_abuse_limit_policy_v17 set max_value=6,recorded_at=now() where limit_id='counterparty_pair_trades';
begin;
do $pair_limit$
begin
  update private.market_abuse_limit_policy_v17 set max_value=200,recorded_at=now()
    where limit_id='counterparty_pair_trades' and owner_approved;
  if not found then raise exception 'market_pair_limit_needs_activation_first';end if;
  -- Only while the Market is limited to a list of testers.
  if private.market_gate_v24()->>'mode'='all' then raise exception 'market_pair_limit_is_for_testers_only';end if;
end
$pair_limit$;
commit;
