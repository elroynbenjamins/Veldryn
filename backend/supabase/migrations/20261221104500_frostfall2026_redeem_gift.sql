-- Repurpose the never-activated Frostfall2026 prototype as the 2026 Frostfall gift.
-- One successful redemption per linked account; unlimited participating accounts.
-- Reward: 500 Frostbell Tokens/reputation and 2 Aurora Chimes.
begin;

create table if not exists private.frostfall_reward_redeem_claims_v2(
  account_id uuid primary key references auth.users(id) on delete cascade,
  event_id text not null default 'EVT_ANNUAL_012_2026'
    check(event_id='EVT_ANNUAL_012_2026'),
  event_tokens integer not null default 500 check(event_tokens=500),
  aurora_chimes integer not null default 2 check(aurora_chimes=2),
  claimed_at timestamptz not null default clock_timestamp()
);
alter table private.frostfall_reward_redeem_claims_v2 enable row level security;
alter table private.frostfall_reward_redeem_claims_v2 force row level security;
revoke all on private.frostfall_reward_redeem_claims_v2 from public,anon,authenticated;
grant select on private.frostfall_reward_redeem_claims_v2 to service_role;

do $patch$
declare
  def text:=pg_get_functiondef('public.redeem_commerce_code_v1(text)'::regprocedure);
  start_marker constant text:=$marker$  if v_normalized='FROSTFALL2026' then$marker$;
  end_marker constant text:=$marker$  if v_normalized !~$marker$;
  replacement constant text:=$body$  if v_normalized='FROSTFALL2026' then
    declare
      v_event_id constant text:='EVT_ANNUAL_012_2026';
      v_game public.online_game_states%rowtype;
      v_state jsonb;
      v_progress bigint;
      v_tokens bigint;
      v_chimes bigint;
      v_revision bigint;
    begin
      if not exists(select 1 from private.frostfall_redeem_config_v1 where singleton and enabled) then
        raise exception 'REDEEM_CODE_NOT_ACTIVE';
      end if;

      -- Use the same account lock as authoritative gameplay commits so a save cannot
      -- overwrite the gift or let two simultaneous redemptions pass.
      perform pg_advisory_xact_lock(hashtextextended('party-account:'||v_uid::text,0));
      select * into v_game
      from public.online_game_states
      where account_id=v_uid
      for update;
      if not found or v_game.state is null then
        raise exception 'REDEEM_GAME_STATE_REQUIRED';
      end if;

      insert into private.frostfall_reward_redeem_claims_v2(account_id)
      values(v_uid)
      on conflict(account_id) do nothing;
      if not found then raise exception 'REDEEM_LIMIT_REACHED'; end if;

      v_state:=v_game.state;
      v_progress:=greatest(0,coalesce((v_state#>>array['account','eventProgressById',v_event_id])::bigint,0));
      v_tokens:=greatest(0,coalesce((v_state#>>array['account','eventCurrencyBalanceById',v_event_id])::bigint,0));
      v_chimes:=greatest(0,coalesce((v_state#>>array['account','eventPrestigeBalanceById',v_event_id])::bigint,0));
      if v_progress+500>9007199254740991
         or v_tokens+500>9007199254740991
         or v_chimes+2>9007199254740991 then
        raise exception 'REDEEM_REWARD_OVERFLOW';
      end if;

      v_state:=jsonb_set(
        v_state,'{account,eventProgressById}',
        coalesce(v_state#>'{account,eventProgressById}','{}'::jsonb)
          || jsonb_build_object(v_event_id,v_progress+500),true);
      v_state:=jsonb_set(
        v_state,'{account,eventCurrencyBalanceById}',
        coalesce(v_state#>'{account,eventCurrencyBalanceById}','{}'::jsonb)
          || jsonb_build_object(v_event_id,v_tokens+500),true);
      v_state:=jsonb_set(
        v_state,'{account,eventPrestigeBalanceById}',
        coalesce(v_state#>'{account,eventPrestigeBalanceById}','{}'::jsonb)
          || jsonb_build_object(v_event_id,v_chimes+2),true);

      update public.online_game_states
      set state=v_state,revision=revision+1,updated_at=clock_timestamp()
      where account_id=v_uid
      returning revision into v_revision;

      return jsonb_build_object(
        'grant','frostfall_2026_gift',
        'eventId',v_event_id,
        'eventTokens',500,
        'auroraChimes',2,
        'eventTokenBalance',v_tokens+500,
        'auroraChimeBalance',v_chimes+2,
        'stateRevision',v_revision);
    end;
  end if;
$body$;
  start_at integer:=position(start_marker in def);
  end_at integer:=position(end_marker in def);
begin
  if start_at=0 or end_at=0 or end_at<=start_at
     or length(def)-length(replace(def,start_marker,''))<>length(start_marker)
     or length(def)-length(replace(def,end_marker,''))<>length(end_marker) then
    raise exception 'FROSTFALL_REDEEM_RPC_DRIFT';
  end if;

  def:=substr(def,1,start_at-1)||replacement||substr(def,end_at);
  execute def;

  def:=pg_get_functiondef('public.redeem_commerce_code_v1(text)'::regprocedure);
  if position($needle$'grant','frostfall_2026_gift'$needle$ in def)=0
     or position('private.frostfall_reward_redeem_claims_v2' in def)=0 then
    raise exception 'FROSTFALL_REDEEM_PATCH_FAILED';
  end if;
end
$patch$;

do $enable$
begin
  update private.frostfall_redeem_config_v1
  set enabled=true
  where singleton;
  if not found then raise exception 'FROSTFALL_REDEEM_CONFIG_MISSING'; end if;
end
$enable$;

comment on table private.frostfall_reward_redeem_claims_v2 is
  'One-time linked-account ledger for Frostfall2026: 500 Frostbell Tokens/reputation plus 2 Aurora Chimes.';

commit;
