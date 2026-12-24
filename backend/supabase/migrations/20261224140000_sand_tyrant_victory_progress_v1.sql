-- A Sand Tyrant victory only wrote a combat receipt, so nothing could tell that the
-- character had beaten it. Record it in the save, where dungeon entry reads it.
create or replace function private.record_sand_tyrant_victory_v1()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if old.result is not null or new.result is null or new.content_id<>'BOSS_002'
     or new.result->>'victory' is distinct from 'true' then
    return new;
  end if;

  -- The character that fought is the active one.
  update public.online_game_states s
     set state=jsonb_set(s.state,'{defeatedBossIds}',
           coalesce(s.state->'defeatedBossIds','["FALLEN_KNIGHT"]'::jsonb)||'["BOSS_002"]'::jsonb),
         revision=s.revision+1,
         updated_at=now()
   where s.account_id=new.account_id
     and s.state#>>'{character,id}'=new.character_id::text
     and not coalesce(s.state->'defeatedBossIds','[]'::jsonb) ? 'BOSS_002';

  -- The player switched characters between starting and resolving the fight.
  update public.online_game_states s
     set state=jsonb_set(s.state,'{otherCharacters}',(
           select jsonb_agg(case
             when entry#>>'{character,id}'=new.character_id::text
              and not coalesce(entry->'defeatedBossIds','[]'::jsonb) ? 'BOSS_002'
             then jsonb_set(entry,'{defeatedBossIds}',
               coalesce(entry->'defeatedBossIds','["FALLEN_KNIGHT"]'::jsonb)||'["BOSS_002"]'::jsonb)
             else entry end order by position)
           from jsonb_array_elements(s.state->'otherCharacters') with ordinality as row(entry,position))),
         revision=s.revision+1,
         updated_at=now()
   where s.account_id=new.account_id
     and exists(select 1 from jsonb_array_elements(coalesce(s.state->'otherCharacters','[]'::jsonb)) entry
       where entry#>>'{character,id}'=new.character_id::text
         and not coalesce(entry->'defeatedBossIds','[]'::jsonb) ? 'BOSS_002');

  return new;
end
$function$;

revoke all on function private.record_sand_tyrant_victory_v1() from public, anon, authenticated;

drop trigger if exists sand_tyrant_victory_progress_v1 on public.regional_combat_receipts_v1;
create trigger sand_tyrant_victory_progress_v1
  after update of result on public.regional_combat_receipts_v1
  for each row execute function private.record_sand_tyrant_victory_v1();
