-- Returns the class IDs of all characters on an account so the chest roll
-- engine can filter weapon drops to classes the player actually has.
begin;

create or replace function public.regional_chest_account_classes_v1(
  p_account_id uuid
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  v_game public.online_game_states%rowtype;
  v_classes jsonb;
  v_class_id text;
  v_entry jsonb;
begin
  if p_account_id is null then raise exception 'invalid_account_id'; end if;

  select * into v_game from public.online_game_states
  where account_id = p_account_id;
  if not found or v_game.state is null then
    return jsonb_build_object('classes', '[]'::jsonb);
  end if;

  v_classes := '[]'::jsonb;

  -- Active character class
  v_class_id := v_game.state #>> '{character,classId}';
  if v_class_id is not null and v_class_id <> '' then
    v_classes := v_classes || jsonb_build_array(to_jsonb(v_class_id));
  end if;

  -- Other characters' classes
  if jsonb_typeof(coalesce(v_game.state -> 'otherCharacters', '[]'::jsonb)) = 'array' then
    for v_entry in select value from jsonb_array_elements(v_game.state -> 'otherCharacters') loop
      v_class_id := v_entry #>> '{character,classId}';
      if v_class_id is not null and v_class_id <> ''
         and not v_classes @> to_jsonb(v_class_id) then
        v_classes := v_classes || jsonb_build_array(to_jsonb(v_class_id));
      end if;
    end loop;
  end if;

  return jsonb_build_object('classes', v_classes);
end $$;

commit;
