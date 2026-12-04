-- Append the authoritative promotion to the normal service-only state read.
-- The Ultra Luxe wrapper preserves top-level keys. Both current production
-- and staging have the version anchor; preserve their differing commerce logic.
do $patch$
declare
 def text:=pg_get_functiondef('public.load_online_game_server_v1(uuid)'::regprocedure);
 anchor constant text:='''version'',g.revision,';
 replacement constant text:='''frostfallRedeemWindow'',public.frostfall_redeem_window_server_v1(p_account_id), '||anchor;
begin
 if length(def)-length(replace(def,anchor,''))<>length(anchor)
    or position('frostfallRedeemWindow' in def)>0
    or has_function_privilege('authenticated','public.load_online_game_server_v1(uuid)','EXECUTE')
    or has_function_privilege('anon','public.load_online_game_server_v1(uuid)','EXECUTE') then
  raise exception 'FROSTFALL_LOAD_RPC_DRIFT';
 end if;
 execute replace(def,anchor,replacement);
end $patch$;
