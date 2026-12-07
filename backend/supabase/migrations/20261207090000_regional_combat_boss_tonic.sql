-- One buff tonic per Sand Tyrant attempt.
--
-- The tonic is spent in the same transaction that reserves the attempt, so an
-- attempt can never start with an unpaid buff and a refused attempt (cooldown,
-- daily cap) never costs a tonic. A retry of the same request id returns the
-- original reservation and spends nothing. The tonic's effect is never read from
-- the client: the gameplay function freezes it into the reserved player snapshot.
begin;

create or replace function public.reserve_regional_combat_with_tonic_server_v1(
  p_account_id uuid,p_character_id uuid,p_request_id text,p_request_hash text,
  p_receipt_id uuid,p_encounter_id text,p_zone_id text,p_encounter_kind text,p_content_id text,
  p_server_seed text,p_player_definition jsonb,p_tonic_id text
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_game public.online_game_states%rowtype;
  v_stacks jsonb;
  v_stack jsonb;
  v_index integer;
  v_qty integer;
  v_found boolean:=false;
begin
  if p_account_id is null or p_character_id is null
    or p_request_id is null or p_request_id !~ '^[a-zA-Z0-9_-]{8,128}$' then raise exception 'invalid_request';end if;
  if p_encounter_kind is distinct from 'regional_boss' then raise exception 'invalid_tonic_selection';end if;
  if p_tonic_id is null or p_tonic_id not in (
    'VIGOR_TONIC','GREATER_VIGOR_TONIC','OATH_VIGOR_TONIC',
    'WARD_TONIC','GREATER_WARD_TONIC','OATH_WARD_TONIC',
    'HARMONY_TONIC','GREATER_HARMONY_TONIC','OATH_HARMONY_TONIC'
  ) then raise exception 'invalid_tonic_selection';end if;

  -- Same lock as the reservation itself, taken first so a concurrent retry of this
  -- request cannot spend a second tonic.
  perform pg_advisory_xact_lock(hashtextextended('regional-combat:'||p_account_id::text,0));

  if not exists(select 1 from public.regional_combat_receipts_v1 r
                where r.account_id=p_account_id and r.request_id=p_request_id) then
    select * into v_game from public.online_game_states where account_id=p_account_id for update;
    if not found or v_game.character_id is distinct from p_character_id
      or v_game.state#>>'{character,id}' is distinct from p_character_id::text
    then raise exception 'character_mismatch';end if;

    v_stacks:=v_game.state#>'{inventory,stacks}';
    if v_stacks is null or jsonb_typeof(v_stacks)<>'array' then raise exception 'invalid_inventory';end if;
    for v_stack,v_index in select value,ordinality::integer from jsonb_array_elements(v_stacks) with ordinality loop
      if v_stack->>'itemId'=p_tonic_id and coalesce((v_stack->>'quantity')::integer,0)>0 then
        v_qty:=(v_stack->>'quantity')::integer;
        if v_qty=1 then v_stacks:=v_stacks-(v_index-1);
        else v_stacks:=jsonb_set(v_stacks,array[(v_index-1)::text,'quantity'],to_jsonb(v_qty-1),false);end if;
        v_found:=true;exit;
      end if;
    end loop;
    if not v_found then raise exception 'tonic_not_carried';end if;

    update public.online_game_states
    set state=jsonb_set(v_game.state,'{inventory,stacks}',v_stacks,false),
        revision=revision+1,updated_at=clock_timestamp()
    where account_id=p_account_id;
  end if;

  -- Cooldown, daily cap and idempotency checks live in the reservation; if it
  -- raises, the tonic spend above rolls back with it.
  return public.reserve_regional_combat_server_v1(
    p_account_id,p_character_id,p_request_id,p_request_hash,p_receipt_id,
    p_encounter_id,p_zone_id,p_encounter_kind,p_content_id,p_server_seed,p_player_definition);
end $$;

revoke all on function public.reserve_regional_combat_with_tonic_server_v1(uuid,uuid,text,text,uuid,text,text,text,text,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.reserve_regional_combat_with_tonic_server_v1(uuid,uuid,text,text,uuid,text,text,text,text,text,jsonb,text) to service_role;

commit;
