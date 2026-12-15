-- Roll back V137 only; retain all reward, reservation and save history.
begin;
drop trigger if exists wb_external_start_v137 on public.coop_account_reservations;
drop trigger if exists wb_external_start_v137 on public.live_dungeon_account_slots;
drop trigger if exists wb_external_start_v137 on public.guild_pve_attempts_v3;
drop trigger if exists wb_external_start_v137 on private.party_event_boss_loadouts_v2;
drop trigger if exists wb_external_start_v137 on public.shared_world_world_boss_attempts;
drop function if exists world_boss_v110.external_guards_present_v137();
drop function if exists world_boss_v110.guard_external_reservation_v137();
drop function if exists world_boss_v110.assert_external_start_v137(uuid);
commit;
