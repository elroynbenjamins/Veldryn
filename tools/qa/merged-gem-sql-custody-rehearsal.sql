-- Read-only hosted rehearsal. No accounts, receipts or state rows are written.
-- Run on staging first; all fixtures are synthetic JSON.
with fixtures(label,s) as (values
 ('inventory','{"inventory":{"capacity":2,"stacks":[{"itemId":"raw_gem:stat_might:g1","quantity":7}]},"bank":{"capacity":2,"stacks":[]},"overflow":{"stacks":[]}}'::jsonb),
 ('bank','{"inventory":{"capacity":1,"stacks":[{"itemId":"raw_gem:stat_might:g1","quantity":7}]},"bank":{"capacity":2,"stacks":[]},"overflow":{"stacks":[]}}'::jsonb),
 ('overflow','{"inventory":{"capacity":1,"stacks":[{"itemId":"raw_gem:stat_might:g1","quantity":7}]},"bank":{"capacity":0,"stacks":[]},"overflow":{"stacks":[]}}'::jsonb),
 ('existing','{"inventory":{"capacity":2,"stacks":[{"itemId":"raw_gem:stat_might:g1","quantity":7},{"itemId":"raw_gem:stat2_might:g1","quantity":2}]},"bank":{"capacity":0,"stacks":[]},"overflow":{"stacks":[]}}'::jsonb)
), results as (
 select label,s,public.veldryn_game_state_add_stackable_v1(s,'raw_gem:stat2_might:g1',1,1000) as after from fixtures
), totals as (
 select label,
 (select sum((x->>'quantity')::int) from jsonb_array_elements(coalesce(s#>'{inventory,stacks}','[]')||coalesce(s#>'{bank,stacks}','[]')||coalesce(s#>'{overflow,stacks}','[]')) x where x->>'itemId'='raw_gem:stat2_might:g1') as new_before,
 (select sum((x->>'quantity')::int) from jsonb_array_elements(coalesce(after#>'{inventory,stacks}','[]')||coalesce(after#>'{bank,stacks}','[]')||coalesce(after#>'{overflow,stacks}','[]')) x where x->>'itemId'='raw_gem:stat2_might:g1') as new_after,
 (select sum((x->>'quantity')::int) from jsonb_array_elements(coalesce(after#>'{inventory,stacks}','[]')||coalesce(after#>'{bank,stacks}','[]')||coalesce(after#>'{overflow,stacks}','[]')) x where x->>'itemId'='raw_gem:stat_might:g1') as legacy_after
 from results
)
select label,coalesce(new_before,0) as before,new_after,legacy_after,
 new_after=coalesce(new_before,0)+1 and legacy_after=7 as passed from totals;
