-- Run after the release candidate within a staging rollback transaction.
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

-- Preserve whole-state custody, metadata and ordering, including no-op grants.
do $extended$
declare loc text; s jsonb; t jsonb; expected jsonb; qty integer;
begin
 foreach loc in array array['inventory','bank','overflow'] loop
  foreach qty in array array[0,1,5] loop
   s:=jsonb_set('{"inventory":{"capacity":0,"stacks":[]},"bank":{"capacity":0,"stacks":[]},"overflow":{"stacks":[],"expiresAtMs":999999999}}'::jsonb,array[loc,'stacks'],'[{"itemId":"raw_gem:stat_might:g1","quantity":2,"locked":true},{"itemId":"raw_gem:stat_might:g1","quantity":3,"favorite":true},{"itemId":"raw_gem:stat_iron:g1","quantity":7}]'::jsonb);
   t:=public.veldryn_game_state_add_stackable_v1(s,'raw_gem:stat_might:g1',qty,1000);
   expected:=jsonb_set(s,array[loc,'stacks','0','quantity'],to_jsonb(2+qty));
   if t is distinct from expected then raise exception 'Full-state conservation failure: %, %',loc,qty; end if;
  end loop;
 end loop;
end $extended$;
