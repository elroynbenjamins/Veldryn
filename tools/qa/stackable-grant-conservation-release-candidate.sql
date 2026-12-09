-- RELEASE CANDIDATE ONLY. Not an automatic migration. Review and promote via the normal Supabase CLI migration workflow before deploying.
-- Staging rollback rehearsal: patch applied twice; all twelve synthetic fixtures passed.
-- No account data is read or rewritten by this correction.
do $review$
declare
 v_old text;
 v_new text;
 v_anchor text:='case when entry->>''itemId''=p_item_id then jsonb_set(entry,''{quantity}'',to_jsonb(coalesce((entry->>''quantity'')::integer,0)+p_quantity),true) else entry end order by ord';
 v_replacement text:='case when ord=(select min(m.ord) from jsonb_array_elements(v_stacks) with ordinality as m(entry,ord) where m.entry->>''itemId''=p_item_id) then jsonb_set(entry,''{quantity}'',to_jsonb(coalesce((entry->>''quantity'')::integer,0)+p_quantity),true) else entry end order by ord';
 v_count integer;
 v_corrected integer;
begin
 select pg_get_functiondef('public.veldryn_game_state_add_stackable_v1(jsonb,text,integer,bigint)'::regprocedure) into v_old;
 v_count:=(length(v_old)-length(replace(v_old,v_anchor,'')))/length(v_anchor);
 v_corrected:=(length(v_old)-length(replace(v_old,v_replacement,'')))/length(v_replacement);
 if v_count=3 and v_corrected=0 then
  v_new:=replace(v_old,v_anchor,v_replacement);
  execute v_new;
 elsif v_count=0 and v_corrected=3 then
  null;
 else
  raise exception 'Unexpected stackable grant contract (old %, corrected %)',v_count,v_corrected;
 end if;
end
$review$;
