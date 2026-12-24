-- Temporary, rating-only Combat Power reductions for a single character.
-- Rows expire by themselves; delete a row to end one early. The game save,
-- gear, XP and real combat stats are never changed by this table.
create table private.combat_power_adjustments_v1(
 character_id uuid primary key references public.characters(id) on delete cascade,
 reduction integer not null check(reduction between 1 and 1000000),
 starts_at timestamptz not null default now(),
 ends_at timestamptz not null,
 reason text not null check(length(btrim(reason)) between 1 and 500),
 created_at timestamptz not null default now(),
 check(ends_at>starts_at)
);
alter table private.combat_power_adjustments_v1 enable row level security;
revoke all on private.combat_power_adjustments_v1 from public,anon,authenticated;

-- Looks across the whole account so the reduction still shows on a public
-- profile while the player is on another character; the active one wins.
create function private.combat_power_adjustment_v1(p_account_id uuid,p_active_character_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('characterId',a.character_id,'reduction',a.reduction,
  'startsAtMs',floor(extract(epoch from a.starts_at)*1000),
  'endsAtMs',floor(extract(epoch from a.ends_at)*1000))
 from private.combat_power_adjustments_v1 a
 join public.characters c on c.id=a.character_id
 where c.account_id=p_account_id and a.ends_at>now()
 order by (a.character_id=p_active_character_id) desc nulls last,a.character_id limit 1
$$;
revoke all on function private.combat_power_adjustment_v1(uuid,uuid) from public,anon,authenticated;

-- Append to the service-only state read, keeping each environment's own commerce
-- logic (same anchor technique as 20261203115000).
do $patch$
declare
 def text:=pg_get_functiondef('public.load_online_game_server_v1(uuid)'::regprocedure);
 anchor constant text:='''version'',g.revision,';
 replacement constant text:='''combatPowerAdjustment'',private.combat_power_adjustment_v1(p_account_id,g.character_id), '||anchor;
begin
 if length(def)-length(replace(def,anchor,''))<>length(anchor)
    or position('combatPowerAdjustment' in def)>0
    or has_function_privilege('authenticated','public.load_online_game_server_v1(uuid)','EXECUTE')
    or has_function_privilege('anon','public.load_online_game_server_v1(uuid)','EXECUTE') then
  raise exception 'COMBAT_POWER_ADJUSTMENT_LOAD_RPC_DRIFT';
 end if;
 execute replace(def,anchor,replacement);
end $patch$;
