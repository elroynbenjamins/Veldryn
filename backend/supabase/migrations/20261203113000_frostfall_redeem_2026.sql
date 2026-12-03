-- Additive, disabled until the gameplay Edge bundle has passed staging verification.
create table private.frostfall_redeem_config_v1 (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false
);
insert into private.frostfall_redeem_config_v1(singleton,enabled) values(true,false);
alter table private.frostfall_redeem_config_v1 enable row level security;
revoke all on private.frostfall_redeem_config_v1 from public,anon,authenticated;
create table private.frostfall_redeem_claims_v1 (
  account_id uuid primary key references auth.users(id) on delete cascade,
  starts_at timestamptz not null default statement_timestamp(),
  ends_at timestamptz not null,
  check(ends_at=starts_at+interval '72 hours')
);
alter table private.frostfall_redeem_claims_v1 enable row level security;
revoke all on private.frostfall_redeem_claims_v1 from public,anon,authenticated;
-- Preserve existing redemption behavior and ACLs; fail migration if the expected linked-account guard or code parser has drifted.
do $patch$
declare
  def text:=pg_get_functiondef('public.redeem_commerce_code_v1(text)'::regprocedure);
  anchor constant text:='  if v_normalized !~';
  patch constant text:=$body$
  if v_normalized='FROSTFALL2026' then
    if not exists(select 1 from private.frostfall_redeem_config_v1 where singleton and enabled) then
      raise exception 'REDEEM_CODE_NOT_ACTIVE';
    end if;
    insert into private.frostfall_redeem_claims_v1(account_id,starts_at,ends_at)
      values(v_uid,statement_timestamp(),statement_timestamp()+interval '72 hours')
      on conflict(account_id) do nothing;
    if not found then raise exception 'REDEEM_LIMIT_REACHED'; end if;
    return jsonb_build_object('grant','frostfall_2026','startsAt',statement_timestamp(),'endsAt',statement_timestamp()+interval '72 hours');
  end if;
$body$;
begin
  if position('LINK_ACCOUNT_REQUIRED' in def)=0 or position(anchor in def)=0
     or position('LINK_ACCOUNT_REQUIRED' in def)>position(anchor in def)
     or length(def)-length(replace(def,anchor,''))<>length(anchor)
     or position('FROSTFALL2026' in def)>0 then
    raise exception 'FROSTFALL_REDEEM_RPC_DRIFT';
  end if;
  execute replace(def,anchor,patch||anchor);
end $patch$;
-- Return the historic interval even after expiration for offline completions.
create function public.frostfall_redeem_window_server_v1(p_account_id uuid)
returns jsonb language sql stable security definer set search_path=''
as $$
 select jsonb_build_object('startsAt',starts_at,'endsAt',ends_at)
 from private.frostfall_redeem_claims_v1 where account_id=p_account_id
$$;
revoke all on function public.frostfall_redeem_window_server_v1(uuid) from public,anon,authenticated;
grant execute on function public.frostfall_redeem_window_server_v1(uuid) to service_role;
