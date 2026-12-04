-- Review-only reward settlement; never install in hosted Supabase.
begin;
do $guard$ begin
 if current_database()<>'scouting_review_ci' then raise exception 'wrong database';end if;
end $guard$;
create or replace function public.scouting_achievement_claim_review_v1(p_account_id uuid,p_achievement_id text,p_request_id text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as $$
declare
 g public.online_game_states%rowtype;
 r public.achievement_claims%rowtype;
 v_catalog public.achievement_catalog%rowtype;
 v_entry jsonb;
 v_payout jsonb;
 v_title text;
 v_gold bigint;
 v_character_gold bigint;
 v_delta bigint;
 v_next_gold bigint;
 v_state jsonb;
 v_now timestamptz;
 v_replay boolean:=false;
begin
 if current_database()<>'scouting_review_ci' or not coalesce((select released from public.scouting_runtime_config_v1 where singleton),false) then raise exception 'SCOUTING_2_NOT_RELEASED';end if;
 if p_account_id is null or p_request_id is null or p_request_id !~ '^[A-Za-z0-9_-]{8,128}$' or p_achievement_id is null or p_achievement_id not in ('exploration2_first_report','exploration2_asterfall_cartographer','exploration2_sunscar_cartographer','exploration2_frostmarch_cartographer','exploration2_known_realm') then raise exception 'INVALID_ACHIEVEMENT_REQUEST';end if;
 perform pg_advisory_xact_lock(hashtextextended('party-account:'||p_account_id::text,0));
 select * into strict g from public.online_game_states where account_id=p_account_id for update;
 -- Resolve a committed request before checking the currently active character.
 select * into r from public.achievement_claims where account_id=p_account_id and request_id=p_request_id;
 if found then
  if r.achievement_id<>p_achievement_id then raise exception 'ACHIEVEMENT_NONCE_CONFLICT';end if;
  v_replay:=true;
 else
  select * into r from public.achievement_claims where account_id=p_account_id and achievement_id=p_achievement_id;
  if found then
   -- Do not silently bind a new request ID to an existing receipt.
   raise exception 'ACHIEVEMENT_ALREADY_CLAIMED';
  end if;
  if g.character_id is null or g.state#>>'{character,id}' is distinct from g.character_id::text then raise exception 'CHARACTER_REQUIRED';end if;
  select gold into strict v_character_gold from public.characters where id=g.character_id and account_id=p_account_id for update;
  select gold into strict v_gold from public.character_wallets where character_id=g.character_id for update;
  if v_gold is distinct from v_character_gold or v_gold<0 or v_gold>9007199254740991 then raise exception 'WALLET_RECONCILIATION_REQUIRED';end if;
  -- Lock shared Exploration before evaluating the persisted completion facts.
  perform 1 from public.account_exploration_v1 where account_id=p_account_id for update;
  if not found then raise exception 'EXPLORATION_NOT_INITIALIZED';end if;
  select * into strict v_catalog from public.achievement_catalog where achievement_id=p_achievement_id and enabled for share;
  select e into v_entry from jsonb_array_elements(public.achievement_snapshot_server_v1(p_account_id)->'entries') e where e->>'id'=p_achievement_id;
  if coalesce((v_entry->>'completed')::boolean,false) is not true then raise exception 'ACHIEVEMENT_INCOMPLETE';end if;
  -- Freeze the authored catalogue contract; no arbitrary reward fields.
  v_payout:=case p_achievement_id
   when 'exploration2_first_report' then '{"gold":100}'::jsonb
   when 'exploration2_asterfall_cartographer' then '{"gold":500,"titleId":"asterfall_trailblazer","titleName":"Asterfall Trailblazer"}'::jsonb
   when 'exploration2_sunscar_cartographer' then '{"gold":750,"titleId":"sunscar_cartographer","titleName":"Sunscar Cartographer"}'::jsonb
   when 'exploration2_frostmarch_cartographer' then '{"gold":1000,"titleId":"frostmarch_pathfinder","titleName":"Frostmarch Pathfinder"}'::jsonb
   when 'exploration2_known_realm' then '{"gold":2500,"titleId":"known_realm_cartographer","titleName":"Cartographer of the Known Realm"}'::jsonb end;
  if v_catalog.reward is distinct from v_payout then raise exception 'ACHIEVEMENT_CATALOG_DRIFT';end if;
  v_delta:=(v_payout->>'gold')::bigint; v_next_gold:=v_gold+v_delta;
  if v_next_gold>9007199254740991 then raise exception 'WALLET_OVERFLOW';end if;
  if jsonb_typeof(g.state->'account') is distinct from 'object' then raise exception 'ACCOUNT_SAVE_INVALID';end if;
  v_state:=jsonb_set(g.state,'{character,gold}',to_jsonb(v_next_gold));
  v_title:=v_payout->>'titleId';
  if v_title is not null then
   if jsonb_typeof(coalesce(v_state#>'{account,unlockedTitleIds}','[]'::jsonb)) is distinct from 'array' then raise exception 'TITLE_SAVE_INVALID';end if;
   if not (coalesce(v_state#>'{account,unlockedTitleIds}','[]'::jsonb) ? v_title) then
    v_state:=jsonb_set(v_state,'{account,unlockedTitleIds}',coalesce(v_state#>'{account,unlockedTitleIds}','[]'::jsonb)||to_jsonb(array[v_title]));
   end if;
  end if;
  v_now:=clock_timestamp();
  insert into public.achievement_claims(account_id,achievement_id,request_id,credited_character_id,payout,claimed_at)
  values(p_account_id,p_achievement_id,p_request_id,g.character_id,v_payout,v_now) returning * into r;
  update public.characters set gold=v_next_gold,updated_at=v_now where account_id=p_account_id and id=g.character_id;
  update public.character_wallets set gold=v_next_gold,updated_at=v_now where character_id=g.character_id;
  update public.online_game_states set state=v_state,revision=revision+1,updated_at=v_now where account_id=p_account_id and revision=g.revision;
  if not found then raise exception 'STALE_STATE';end if;
 end if;
 return jsonb_build_object('achievementId',r.achievement_id,'payout',r.payout,'creditedCharacterId',r.credited_character_id,'claimedAtMs',floor(extract(epoch from r.claimed_at)*1000)::bigint,'idempotentReplay',v_replay,'snapshot',public.achievement_snapshot_server_v1(p_account_id));
end $$;
revoke all on function public.scouting_achievement_claim_review_v1(uuid,text,text) from public,anon,authenticated;
grant execute on function public.scouting_achievement_claim_review_v1(uuid,text,text) to service_role;
commit;
