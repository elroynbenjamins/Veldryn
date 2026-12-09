-- REVIEW ONLY: not an automatic migration. Do not execute in production until
-- staging rollback rehearsal and complete merged gem release validation.
-- Verify the stackable grant increments ONE matching row, retaining all other
-- quantities and ordering. Accept the exact repaired contract already present
-- on hosted staging and production. No existing state rows are rewritten.
do $review$
declare
 v_old text;
 v_new text;
 v_anchor text:='case when entry->>''itemId''=p_item_id then jsonb_set(entry,''{quantity}'',to_jsonb(coalesce((entry->>''quantity'')::integer,0)+p_quantity),true) else entry end order by ord';
 v_replacement text:='case when ord=(select min(m.ord) from jsonb_array_elements(v_stacks) with ordinality as m(entry,ord) where m.entry->>''itemId''=p_item_id) then jsonb_set(entry,''{quantity}'',to_jsonb(coalesce((entry->>''quantity'')::integer,0)+p_quantity),true) else entry end order by ord';
 v_count integer;
 v_repaired_count integer;
begin
 select pg_get_functiondef('public.veldryn_game_state_add_stackable_v1(jsonb,text,integer,bigint)'::regprocedure) into v_old;
 v_count:=(length(v_old)-length(replace(v_old,v_anchor,'')))/length(v_anchor);
 v_repaired_count:=(length(v_old)-length(replace(v_old,v_replacement,'')))/length(v_replacement);
 if v_count=0 and v_repaired_count=3 then
  null; -- Exact repair already installed; exercise conservation below.
 elsif v_count=3 and v_repaired_count=0 then
  v_new:=replace(v_old,v_anchor,v_replacement);
  execute v_new;
 else
  raise exception 'Unexpected stackable grant contract: old %, repaired %',v_count,v_repaired_count;
 end if;
end
$review$;
-- Expected: exactly six new gems (2 + 3 + 1), seven legacy gems.
-- This fixture does not touch account rows.
do $verify$
declare
 v_location text;
 v_state jsonb;
 v_result jsonb;
 v_new bigint;
 v_legacy bigint;
begin
 foreach v_location in array array['inventory','bank','overflow'] loop
  v_state:='{"inventory":{"capacity":0,"stacks":[]},"bank":{"capacity":0,"stacks":[]},"overflow":{"stacks":[]}}'::jsonb;
  v_state:=jsonb_set(v_state,array[v_location,'stacks'],'[{"itemId":"raw_gem:stat2_might:g1","quantity":2},{"itemId":"raw_gem:stat2_might:g1","quantity":3},{"itemId":"raw_gem:stat_might:g1","quantity":7}]'::jsonb);
  v_result:=public.veldryn_game_state_add_stackable_v1(v_state,'raw_gem:stat2_might:g1',1,1000);
  select sum((entry->>'quantity')::bigint) filter(where entry->>'itemId'='raw_gem:stat2_might:g1'),
         sum((entry->>'quantity')::bigint) filter(where entry->>'itemId'='raw_gem:stat_might:g1')
    into v_new,v_legacy
    from jsonb_array_elements(v_result#>array[v_location,'stacks']) as e(entry);
  if v_new is distinct from 6 or v_legacy is distinct from 7 then raise exception 'Stack grant conservation failed: %',v_location;end if;
 end loop;
end
$verify$;
