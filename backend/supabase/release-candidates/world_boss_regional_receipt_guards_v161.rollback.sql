-- Unapplied rollback. First unmount/disable V161 candidate traffic.
-- Never delete or rewrite regional receipts or earned rewards.
begin;
drop trigger if exists wb_regional_reward_v161 on public.gem_regional_settlements_v1;
drop trigger if exists wb_regional_receipt_v161 on public.regional_combat_receipts_v1;
drop function if exists world_boss_v110.regional_receipt_guards_present_v161();
drop function if exists world_boss_v110.guard_regional_reward_v161();
drop function if exists world_boss_v110.guard_regional_receipt_v161();
commit;
