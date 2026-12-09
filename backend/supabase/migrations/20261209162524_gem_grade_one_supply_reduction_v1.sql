-- Reduce only Grade I ordinary regional enemy gem supply. Preserve all existing items and pity.
do $gem_supply$
declare
  v_def text;
  v_old constant text := 'v_grade:=1;v_chance:=0.001875;v_pity_at:=null;';
  v_new constant text := 'v_grade:=1;v_chance:=0.00046875;v_pity_at:=null;';
  v_count integer;
begin
  select pg_get_functiondef('public.settle_regional_gem_source_server_v1(uuid,text,text)'::regprocedure) into strict v_def;
  v_count := (length(v_def)-length(replace(v_def,v_old,'')))/length(v_old);
  if v_count=1 and position(v_new in v_def)=0 then
    execute replace(v_def,v_old,v_new);
  elsif v_count=0 and (length(v_def)-length(replace(v_def,v_new,'')))/length(v_new)=1 then
    null;
  else
    raise exception 'Unexpected ordinary regional gem rate contract; refusing migration';
  end if;
end
$gem_supply$;
