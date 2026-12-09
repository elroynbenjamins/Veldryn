-- RECOVERED PRODUCTION HISTORY — REVIEW ONLY. DO NOT REPLAY.
-- Source: supabase_migrations.schema_migrations, production version 20261120182949.
-- Original recorded SQL follows unchanged.
create table if not exists private.legacy_gem_conversion_backup_v1 (
id bigint generated always as identity primary key,
account_id uuid not null,
previous_revision bigint not null,
original_state jsonb not null,
created_at timestamptz not null default now()
);
alter table private.legacy_gem_conversion_backup_v1 enable row level security;
revoke all on private.legacy_gem_conversion_backup_v1 from public, anon, authenticated;
CREATE OR REPLACE FUNCTION private.legacy_gem_exchange_map_v1(p_item text)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
AS $function$
 select case p_item
 when 'EMBER_SHARD' then '{"id":"gem:stat_might:g1","copies":3}'::jsonb
 when 'WARD_SHARD' then '{"id":"gem:stat_iron:g1","copies":3}'::jsonb
 when 'VITALITY_SHARD' then '{"id":"gem:stat_vitality:g1","copies":3}'::jsonb
 when 'EMBERHEART_GEM' then '{"id":"gem:stat_might:g3","copies":4}'::jsonb
 when 'WARDHEART_GEM' then '{"id":"gem:stat_iron:g3","copies":4}'::jsonb
 when 'VITALITY_HEART_GEM' then '{"id":"gem:stat_vitality:g3","copies":4}'::jsonb
 when 'SWIFT_SIGIL' then '{"id":"gem:effect_flow:g1","copies":5}'::jsonb
 when 'BOSSBANE_SIGIL' then '{"id":"gem:effect_predator:g1","copies":6}'::jsonb
 when 'BULWARK_SIGIL' then '{"id":"gem:effect_bulwark:g1","copies":6}'::jsonb
 when 'RENEWAL_SIGIL' then '{"id":"gem:effect_sustenance:g1","copies":5}'::jsonb
 else null end
$function$
;
revoke all on function private.legacy_gem_exchange_map_v1(text) from public, anon, authenticated;
CREATE OR REPLACE FUNCTION private.legacy_gem_exchange_stacks_v1(p_stacks jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
declare
 v_result jsonb := '[]'::jsonb;
 v_stack jsonb;
 v_mapping jsonb;
 v_quantity bigint;
begin
 if jsonb_typeof(p_stacks) <> 'array' then return p_stacks; end if;
 for v_stack in select value from jsonb_array_elements(p_stacks)
 loop
   v_mapping := private.legacy_gem_exchange_map_v1(v_stack->>'itemId');
   if v_mapping is not null then
     if v_stack ? 'instanceId' then raise exception 'legacy_gem_instance_requires_manual_review'; end if;
     v_quantity := (v_stack->>'quantity')::bigint * (v_mapping->>'copies')::integer;
     if v_quantity < 1 or v_quantity > 2147483647 then raise exception 'legacy_gem_quantity_out_of_range'; end if;
     v_stack := jsonb_set(jsonb_set(v_stack,'{itemId}',v_mapping->'id'),'{quantity}',to_jsonb(v_quantity));
   end if;
   v_result := v_result || jsonb_build_array(v_stack);
 end loop;
 return v_result;
end
$function$
;
revoke all on function private.legacy_gem_exchange_stacks_v1(jsonb) from public, anon, authenticated;
CREATE OR REPLACE FUNCTION private.legacy_gem_exchange_ids_v1(p_ids jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
AS $function$
 select case when jsonb_typeof(p_ids) = 'array'
 then coalesce((select jsonb_agg(to_jsonb(coalesce(private.legacy_gem_exchange_map_v1(v.id)->>'id',v.id)) order by v.ord)
    from jsonb_array_elements_text(p_ids) with ordinality v(id,ord)), '[]'::jsonb)
 else p_ids end
$function$
;
revoke all on function private.legacy_gem_exchange_ids_v1(jsonb) from public, anon, authenticated;
CREATE OR REPLACE FUNCTION private.legacy_gem_exchange_state_v1(p_state jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
declare v_state jsonb := p_state;
begin
 if jsonb_typeof(v_state #> '{account,gemPouch,stacks}') = 'array' then
   v_state := jsonb_set(v_state,'{account,gemPouch,stacks}',private.legacy_gem_exchange_stacks_v1(v_state#>'{account,gemPouch,stacks}'));
 end if;
 if jsonb_typeof(v_state#>'{inventory,stacks}')='array' then
   v_state := jsonb_set(v_state,'{inventory,stacks}',private.legacy_gem_exchange_stacks_v1(v_state#>'{inventory,stacks}'));
 end if;
 if jsonb_typeof(v_state#>'{bank,stacks}')='array' then
   v_state := jsonb_set(v_state,'{bank,stacks}',private.legacy_gem_exchange_stacks_v1(v_state#>'{bank,stacks}'));
 end if;
 if jsonb_typeof(v_state#>'{overflow,stacks}')='array' then
   v_state := jsonb_set(v_state,'{overflow,stacks}',private.legacy_gem_exchange_stacks_v1(v_state#>'{overflow,stacks}'));
 end if;
 if jsonb_typeof(v_state#>'{settings,favoriteItemIds}')='array' then
   v_state := jsonb_set(v_state,'{settings,favoriteItemIds}',private.legacy_gem_exchange_ids_v1(v_state#>'{settings,favoriteItemIds}'));
 end if;
 if jsonb_typeof(v_state#>'{settings,lockedItemIds}')='array' then
   v_state := jsonb_set(v_state,'{settings,lockedItemIds}',private.legacy_gem_exchange_ids_v1(v_state#>'{settings,lockedItemIds}'));
 end if;
 return v_state;
end
$function$
;
revoke all on function private.legacy_gem_exchange_state_v1(jsonb) from public, anon, authenticated;
