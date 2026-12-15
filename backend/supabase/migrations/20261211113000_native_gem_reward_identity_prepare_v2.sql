-- Prepare native merged-gem reward identities. No activation, trigger replacement,
-- inventory conversion, or hosted state mutation. Existing receipt replay remains
-- in the original settlement RPC. A separate coordinated release migration must
-- opt new authoritative encounters into this contract after sockets are ready.
begin;
create or replace function public.native_gem_reward_family_v2(p_legacy text)
returns text language plpgsql immutable strict set search_path='' as $$
declare v_family text;
begin
 v_family:=case p_legacy
  when 'stat_might' then 'stat2_might'
  when 'stat_vitality' then 'stat2_vitality'
  when 'stat_iron' then 'stat2_fortitude'
  when 'stat_ward' then 'stat2_fortitude'
  when 'stat_precision' then 'stat2_sharpness'
  when 'stat_keen' then 'stat2_ferocity'
  when 'stat_savage' then 'stat2_ferocity'
  when 'stat_piercing' then 'stat2_sharpness'
  when 'stat_swift' then 'stat2_swift'
  when 'stat_potent' then 'stat2_potent'
  when 'stat_elusive' then 'stat2_swift'
  when 'stat_resolute' then 'stat2_potent'
  when 'effect_momentum' then 'effect2_momentum'
  when 'effect_critical_surge' then 'effect2_momentum'
  when 'effect_execution' then 'effect2_execution'
  when 'effect_opening_strike' then 'effect2_predator'
  when 'effect_predator' then 'effect2_predator'
  when 'effect_ruin' then 'effect2_ruin'
  when 'effect_bulwark' then 'effect2_bulwark'
  when 'effect_unyielding' then 'effect2_bulwark'
  when 'effect_aegis' then 'effect2_aegis'
  when 'effect_last_stand' then 'effect2_last_stand'
  when 'effect_retaliation' then 'effect2_retaliation'
  when 'effect_mercy' then 'effect2_mercy'
  when 'effect_renewal' then 'effect2_mercy'
  when 'effect_benediction' then 'effect2_benediction'
  when 'effect_shared_resolve' then 'effect2_benediction'
  when 'effect_guardians_gift' then 'effect2_guardians_gift'
  when 'effect_sustenance' then 'effect2_sustenance'
  when 'effect_battle_rhythm' then 'effect2_cadence'
  when 'effect_flow' then 'effect2_cadence'
  when 'effect_opportunist' then 'effect2_opportunist'
  else null end;
 if v_family is null then raise exception 'unknown_legacy_gem_reward_family'; end if;
 return v_family;
end $$;

-- Selection ticket order/multiplicity is intentionally preserved. Only map
-- after the existing source roll has selected its index.
create or replace function public.native_gem_reward_raw_id_v2(p_legacy text,p_grade integer)
returns text language plpgsql immutable strict set search_path='' as $$
begin
 if p_grade not between 1 and 5 then raise exception 'invalid_gem_reward_grade'; end if;
 return 'raw_gem:'||public.native_gem_reward_family_v2(p_legacy)||':g'||p_grade::text;
end $$;

-- Recipe duplicate policy includes all predecessors of the chosen successor.
-- Do not remove historical knowledge or reinterpret already saved receipts.
create or replace function public.native_gem_reward_recipe_v2(p_legacy text,p_knowledge jsonb)
returns jsonb language plpgsql immutable strict set search_path='' as $$
declare v_family text; v_recipe text; v_known boolean;
begin
 v_family:=public.native_gem_reward_family_v2(p_legacy);
 if v_family not like 'effect2_%' then raise exception 'effect_recipe_required'; end if;
 if jsonb_typeof(p_knowledge) is distinct from 'array' then raise exception 'invalid_gem_recipe_knowledge'; end if;
 v_recipe:='recipe_gem_v2_'||v_family;
 select exists(
  select 1 from jsonb_array_elements_text(p_knowledge) as k(id)
  where k.id=v_recipe or k.id in (
   select 'recipe_gem_'||regexp_replace(x.legacy,'^effect_','')
   from (values
    ('effect_momentum','effect2_momentum'),
    ('effect_critical_surge','effect2_momentum'),
    ('effect_execution','effect2_execution'),
    ('effect_opening_strike','effect2_predator'),
    ('effect_predator','effect2_predator'),
    ('effect_ruin','effect2_ruin'),
    ('effect_bulwark','effect2_bulwark'),
    ('effect_unyielding','effect2_bulwark'),
    ('effect_aegis','effect2_aegis'),
    ('effect_last_stand','effect2_last_stand'),
    ('effect_retaliation','effect2_retaliation'),
    ('effect_mercy','effect2_mercy'),
    ('effect_renewal','effect2_mercy'),
    ('effect_benediction','effect2_benediction'),
    ('effect_shared_resolve','effect2_benediction'),
    ('effect_guardians_gift','effect2_guardians_gift'),
    ('effect_sustenance','effect2_sustenance'),
    ('effect_battle_rhythm','effect2_cadence'),
    ('effect_flow','effect2_cadence'),
    ('effect_opportunist','effect2_opportunist')
   ) as x(legacy,native) where x.native=v_family
  )
 ) into v_known;
 return jsonb_build_object('recipeUnlockedId',case when v_known then null else v_recipe end,'duplicateRecipeDust',case when v_known then 25 else 0 end);
end $$;

-- A new weekly cache maps the existing ordered roll tickets and selects
-- three distinct successors. Already stored cache choices remain untouched.
create or replace function public.native_gem_cache_choices_v2(p_ordered text[])
returns text[] language plpgsql immutable strict set search_path='' as $$
declare v_count integer; v_choices text[];
begin
 select count(distinct t.family) into v_count from unnest(p_ordered) as t(family);
 if cardinality(p_ordered)<>20 or v_count<>20
  or exists(select 1 from unnest(p_ordered) as t(family) where t.family is null or t.family not in (
   'effect_momentum',
   'effect_critical_surge',
   'effect_execution',
   'effect_opening_strike',
   'effect_predator',
   'effect_ruin',
   'effect_bulwark',
   'effect_unyielding',
   'effect_aegis',
   'effect_last_stand',
   'effect_retaliation',
   'effect_mercy',
   'effect_renewal',
   'effect_benediction',
   'effect_shared_resolve',
   'effect_guardians_gift',
   'effect_sustenance',
   'effect_battle_rhythm',
   'effect_flow',
   'effect_opportunist'
  )) then raise exception 'invalid_gem_cache_selection_tickets'; end if;
 select array_agg(family order by first_ticket) into v_choices
 from (select public.native_gem_reward_family_v2(t.family) as family,min(t.ordinality) as first_ticket
       from unnest(p_ordered) with ordinality as t(family,ordinality)
       group by 1 order by 2 limit 3) as chosen;
 return v_choices;
end $$;

revoke all on function public.native_gem_reward_family_v2(text),public.native_gem_reward_raw_id_v2(text,integer),public.native_gem_reward_recipe_v2(text,jsonb),public.native_gem_cache_choices_v2(text[]) from public,anon,authenticated;
grant execute on function public.native_gem_reward_family_v2(text),public.native_gem_reward_raw_id_v2(text,integer),public.native_gem_reward_recipe_v2(text,jsonb),public.native_gem_cache_choices_v2(text[]) to service_role;
commit;
