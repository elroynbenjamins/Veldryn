-- Draft, requires pinned CLI migration registration and coordinated Edge/mobile deployment.
-- Exact collection grants, not client-owned IDs, authorize Luxe portraits.
begin;
create or replace function private.ultra_luxe_portrait_ids_v1(grants jsonb)
returns text[] language sql immutable security invoker set search_path='' as $$
 select
 case when grants ? 'ascendant-paradox-eternal' then array['ascendant-paradox-eternal-portrait-female','ascendant-paradox-eternal-portrait-male']::text[] else array[]::text[] end ||
 case when grants ? 'ascendant-sakura-enchantment' then array['ascendant-sakura-enchantment-portrait-female','ascendant-sakura-enchantment-portrait-male']::text[] else array[]::text[] end ||
 case when grants ? 'ascendant-draconic-dominion' then array['ascendant-draconic-dominion-portrait-female','ascendant-draconic-dominion-portrait-male']::text[] else array[]::text[] end ||
 case when grants ? 'ascendant-stormforged-sovereign' then array['ascendant-stormforged-sovereign-portrait-female','ascendant-stormforged-sovereign-portrait-male']::text[] else array[]::text[] end
$$;
revoke all on function private.ultra_luxe_portrait_ids_v1(jsonb) from public,anon,authenticated;
grant execute on function private.ultra_luxe_portrait_ids_v1(jsonb) to service_role;
do $patch$
declare v_def text; v_old text; v_new text;
begin
 v_def:=pg_get_functiondef('private.ultra_luxe_project_hero_v1(jsonb,jsonb)'::regprocedure);
 v_old:='val:=hero->>field;';
 v_new:=v_old||E'\n  if field=''profileIconId'' and val=any(private.ultra_luxe_portrait_ids_v1(grants)) then continue;end if;';
 if position(v_new in v_def)=0 then
  if length(v_def)-length(replace(v_def,v_old,''))<>length(v_old) then raise exception 'luxe_hero_portrait_guard_drift';end if;
  execute replace(v_def,v_old,v_new);
 end if;
 v_def:=pg_get_functiondef('private.ultra_luxe_project_state_v1(jsonb,jsonb)'::regprocedure);
 v_old:='a:=jsonb_set(a,array[field],clean);';
 v_new:=E'if field=''unlockedProfileIconIds'' then clean:=clean||to_jsonb(private.ultra_luxe_portrait_ids_v1(grants));end if;\n  '||v_old;
 if position(v_new in v_def)=0 then
  if length(v_def)-length(replace(v_def,v_old,''))<>length(v_old) then raise exception 'luxe_state_portrait_guard_drift';end if;
  execute replace(v_def,v_old,v_new);
 end if;
 v_def:=pg_get_functiondef('private.ultra_luxe_project_public_v1(uuid,jsonb)'::regprocedure);
 v_old:='if jsonb_typeof(p_profile->''collectionShowcase'')=''array'' then';
 v_new:=E'allowed_ids:=allowed_ids||private.ultra_luxe_portrait_ids_v1(g);\n '||v_old;
 if position(v_new in v_def)=0 then
  if length(v_def)-length(replace(v_def,v_old,''))<>length(v_old) then raise exception 'luxe_public_portrait_guard_drift';end if;
  execute replace(v_def,v_old,v_new);
 end if;
end $patch$;
-- Add the six exact normal rework IDs to the existing ownership-only public projection.
-- This does not grant, sell or release any set.
do $patch$
declare v_def text; v_sig regprocedure;
 v_anchor text:='''cosmetic:crimson-oath:portrait-knight''';
 v_new text:=$ids$'cosmetic:crimson-oath:portrait-knight','cosmetic:amethyst-sanctum:portrait-female','cosmetic:amethyst-sanctum:portrait-male','cosmetic:nightreaver:portrait-female','cosmetic:nightreaver:portrait-male','cosmetic:sunforged-crown:portrait-female','cosmetic:sunforged-crown:portrait-male'$ids$;
begin
 foreach v_sig in array array['private.wave2_profile_owned_id_v1(jsonb,text,text)'::regprocedure,'private.wave2_profile_icon_v1(jsonb,text,text)'::regprocedure] loop
  v_def:=pg_get_functiondef(v_sig);
  if position(v_new in v_def)>0 then continue;end if;
  if length(v_def)-length(replace(v_def,v_anchor,''))<>2*length(v_anchor) then raise exception 'normal_portrait_projection_drift: %',v_sig;end if;
  execute replace(v_def,v_anchor,v_new);
 end loop;
end $patch$;
-- In-migration guards: no grants, exact two-piece grant, cross-set rejection.
do $check$
declare g jsonb:='["ascendant-paradox-eternal"]'; owned text[]; h jsonb;
begin
 if cardinality(private.ultra_luxe_portrait_ids_v1('[]'))<>0 then raise exception 'portrait_grant_leak';end if;
 owned:=private.ultra_luxe_portrait_ids_v1(g);
 if cardinality(owned)<>2 or not ('ascendant-paradox-eternal-portrait-female'=any(owned)) then raise exception 'portrait_grant_mismatch';end if;
 h:=private.ultra_luxe_project_hero_v1('{"classId":"IRONWARDEN","profileIconId":"ascendant-paradox-eternal-portrait-female"}',g);
 if h->>'profileIconId'<>'ascendant-paradox-eternal-portrait-female' then raise exception 'portrait_selection_lost';end if;
 h:=private.ultra_luxe_project_hero_v1('{"classId":"IRONWARDEN","profileIconId":"ascendant-sakura-enchantment-portrait-female"}',g);
 if h->>'profileIconId'<>'class:IRONWARDEN' then raise exception 'portrait_cross_grant_leak';end if;
end $check$;
commit;
