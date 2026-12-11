-- Existing saves must not execute a speculative BEFORE INSERT trigger.
-- Keep every environment's current loader projection and grants intact.
do $hotfix$
declare
  v_def text := pg_get_functiondef('public.load_online_game_server_v1(uuid)'::regprocedure);
  v_old constant text := 'insert into public.online_game_states(account_id) values(p_account_id) on conflict do nothing;';
  v_new constant text := 'insert into public.online_game_states(account_id) select p_account_id where not exists (select 1 from public.online_game_states where account_id=p_account_id) on conflict do nothing;';
begin
  if strpos(v_def,v_new)>0 then return; end if;
  if strpos(v_def,v_old)=0 or (length(v_def)-length(replace(v_def,v_old,'')))<>length(v_old) then
    raise exception 'unexpected_load_online_game_server_v1_definition';
  end if;
  execute replace(v_def,v_old,v_new);
end
$hotfix$;
