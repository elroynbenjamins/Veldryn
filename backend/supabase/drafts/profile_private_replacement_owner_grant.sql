-- OPERATOR DRAFT ONLY. No execution before deployed client/server parity and staging QA.
-- Scenes are derived from owned frames; no legacy item or Luxe grant is removed.
begin;
do $grant$
declare
 approved constant boolean:=false;
 target constant text:='IScaredMeAHat';
 matched uuid[];
 target_id uuid;
 g public.online_game_states%rowtype;
 a jsonb;
 owned jsonb;
 entry record;
 piece text;
 new_state jsonb;
 updated_revision bigint;
begin
 if not approved then raise exception 'PRIVATE_REPLACEMENT_RELEASE_NOT_APPROVED';end if;
 if current_user<>'postgres' then raise exception 'OPERATOR_REQUIRED';end if;
 select array_agg(distinct p.account_id) into matched from public.player_profiles p
 where lower(p.social_name)=lower(target) or lower(p.display_name)=lower(target);
 if coalesce(cardinality(matched),0)<>1 then raise exception 'TARGET_NOT_UNIQUE';end if;
 target_id:=matched[1];
 select * into g from public.online_game_states where account_id=target_id for update;
 if not found or g.revision is null or jsonb_typeof(g.state->'account') is distinct from 'object' then raise exception 'TARGET_STATE_INVALID';end if;
 if g.state#>'{account,entitlements,profile_cosmetics_tester_v1}' is distinct from 'true'::jsonb then raise exception 'TARGET_NOT_ENTITLED';end if;
 if exists(select 1 from public.online_game_states s where s.account_id<>target_id and s.state#>'{account,entitlements,profile_cosmetics_tester_v1}'='true'::jsonb) then raise exception 'OTHER_TESTER_PRESENT';end if;
 a:=g.state->'account';
 for entry in select * from (values
 ('unlockedProfileBorderIds',array['cosmetic:nightreaver:frame','cosmetic:amethyst-sanctum:frame','cosmetic:sunforged-crown:frame']::text[]),
 ('unlockedProfileEffectIds',array['effect_nightreaver','effect_amethyst_sanctum','effect_sunforged_crown']::text[]),
 ('unlockedProfileIconIds',array['cosmetic:nightreaver:portrait-female','cosmetic:nightreaver:portrait-male','cosmetic:amethyst-sanctum:portrait-female','cosmetic:amethyst-sanctum:portrait-male','cosmetic:sunforged-crown:portrait-female','cosmetic:sunforged-crown:portrait-male']::text[])
 ) as v(field,ids) loop
  owned:=coalesce(a->entry.field,'[]'::jsonb);
  if jsonb_typeof(owned) is distinct from 'array' or exists(select 1 from jsonb_array_elements(owned) e where jsonb_typeof(e.value)<>'string') then raise exception 'INVALID_OWNERSHIP: %',entry.field;end if;
  foreach piece in array entry.ids loop
   if not owned @> jsonb_build_array(piece) then owned:=owned||jsonb_build_array(piece);end if;
  end loop;
  a:=jsonb_set(a,array[entry.field],owned,true);
 end loop;
 new_state:=jsonb_set(g.state,'{account}',a,false);
 if new_state is distinct from g.state then
  update public.online_game_states set state=new_state,revision=revision+1,updated_at=now() where account_id=target_id and revision=g.revision returning revision into updated_revision;
  if not found or updated_revision<>g.revision+1 then raise exception 'REVISION_CONFLICT';end if;
 else updated_revision:=g.revision;
 end if;
 if not exists(select 1 from public.online_game_states where account_id=target_id and state=new_state and revision=updated_revision) then raise exception 'READBACK_MISMATCH';end if;
end $grant$;
commit;
