-- RECOVERED PRODUCTION HISTORY — REVIEW ONLY. DO NOT REPLAY.
-- Source: supabase_migrations.schema_migrations, production version 20261002214431.
-- Original recorded SQL follows unchanged.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
-- Owner explicitly retains these purchase-reward codes. Restore only the
-- known codes disabled by veilbreak_october_release; keep limits and claims.
update private.commerce_redeem_codes_v1
set enabled=true
where label in (
  'Supporter 1m test code','Supporter 3m test code','Supporter 6m test code',
  'Supporter Lifetime test code','Testing Supporter 1 month',
  'Testing Supporter 3 months','Testing Supporter 6 months',
  'Testing Supporter lifetime','Testing VIP','Testing VIP Plus',
  'Vip Plus test code','Vip test code'
)
and max_total_claims is null and max_claims_per_account=20;
commit
