-- Guild boss V1 gear rule: worn gear counts, from the build the player assigned to Guild boss.
--
-- RELEASE CANDIDATE. Not applied anywhere. Apply together with the gameplay function that calls it
-- (backend/online/guild-boss-gear-v1.ts); rollback is guild_boss_gear_v1_rollback.sql.
--
-- What changes
--   A new service-role-only function, public.attempt_guild_pve_gear_server_v1. The gameplay function reads the save,
--   measures the gear of the build assigned to Guild boss and passes a damage factor (basis points) and the
--   companion that build brings. The factor is clamped here to 8,000..12,500 whatever the caller sends.
--
-- What does not change
--   public.attempt_guild_pve_v3 is left exactly as it is, so app versions that still call it keep working and deal
--   what they deal today (a factor of 10,000). Health pools, the per-attempt and per-player caps, role focus, guild
--   skills and the three-minute resolve are untouched.
--
-- How it is built
--   The new function is the LIVE definition of attempt_guild_pve_v3 with six exact replacements, taken with
--   pg_get_functiondef at apply time. Earlier migrations patched that function in place the same way, so a copy
--   written out here could silently drop one of those patches. If any anchor is missing or appears more than once,
--   nothing is created and the migration fails.
begin;

alter table public.guild_pve_attempts_v3 add column if not exists gear_bonus_bps integer
 check(gear_bonus_bps is null or gear_bonus_bps between 8000 and 12500);
comment on column public.guild_pve_attempts_v3.gear_bonus_bps is
 'Gear factor applied to the character''s damage, in basis points. Null for attempts made through attempt_guild_pve_v3 (no gear rule).';

do $build$
declare
 source text;
 anchors constant text[][] := array[
  -- 1. A new name and a server-supplied account, factor and companion.
  ['FUNCTION public.attempt_guild_pve_v3(p_encounter uuid, p_request_id text)',
   'FUNCTION public.attempt_guild_pve_gear_server_v1(p_account_id uuid, p_encounter uuid, p_request_id text, p_gear_bps integer, p_companion_id text)'],
  -- 2. The account is the one the gameplay function authenticated, not the caller's session (there is none).
  ['uid uuid:=auth.uid();','uid uuid:=p_account_id;v_gear_bps integer:=least(12500,greatest(8000,coalesce(p_gear_bps,10000)));'],
  -- 3. Gear scales the character''s damage inside the band.
  ['v_character_damage:=floor((v_attack*180+v_defense*35+v_hp*2+v_level*450)*v_roll*v_character_modifier)::bigint;',
   'v_character_damage:=floor((v_attack*180+v_defense*35+v_hp*2+v_level*450)*v_roll*v_character_modifier)::bigint;v_character_damage:=floor(v_character_damage::numeric*v_gear_bps/10000)::bigint;'],
  -- 4. The companion is the one the assigned build brings, and only if the account owns it.
  ['v_companion_id:=nullif(v_state#>>''{character,equippedCombatCompanionId}'','''');',
   'v_companion_id:=nullif(p_companion_id,'''');if v_companion_id is not null and not jsonb_exists(case when jsonb_typeof(v_state#>''{account,unlockedCombatCompanionIds}'')=''array'' then v_state#>''{account,unlockedCombatCompanionIds}'' else ''[]''::jsonb end,v_companion_id) then v_companion_id:=null;end if;'],
  -- 5 and 6. The factor is recorded with the attempt.
  ['guild_defence_bonus_bps) values(','guild_defence_bonus_bps,gear_bonus_bps) values('],
  ['v_guild_defence_bps);return','v_guild_defence_bps,v_gear_bps);return']];
 pair text[];
begin
 select pg_get_functiondef('public.attempt_guild_pve_v3(uuid,text)'::regprocedure) into source;
 foreach pair slice 1 in array anchors loop
  if (length(source)-length(replace(source,pair[1],'')))/length(pair[1]) <> 1 then
   raise exception 'guild_boss_gear_v1: expected source not present exactly once: %',left(pair[1],60);
  end if;
  source:=replace(source,pair[1],pair[2]);
 end loop;
 if position('auth.uid()' in source)>0 then raise exception 'guild_boss_gear_v1: the server function must not read the caller session';end if;
 execute source;
end $build$;

-- Only the gameplay function may call it: the account and the factor are arguments.
revoke all on function public.attempt_guild_pve_gear_server_v1(uuid,uuid,text,integer,text) from public,anon,authenticated;
grant execute on function public.attempt_guild_pve_gear_server_v1(uuid,uuid,text,integer,text) to service_role;
comment on function public.attempt_guild_pve_gear_server_v1(uuid,uuid,text,integer,text) is
 'Guild boss attempt with the gear rule. Service role only: called by the gameplay function, which computes the factor from the save.';

commit;
