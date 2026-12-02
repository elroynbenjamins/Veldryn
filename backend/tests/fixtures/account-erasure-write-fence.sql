-- DISPOSABLE POSTGRES ONLY. Synthetic data, roles and JWT settings.
-- Do not apply to Supabase. No real Auth objects, grants or triggers.
create schema fence_fixture;
revoke all on schema fence_fixture from public;
create role fixture_player nologin;
create role fixture_gateway nologin;
create role fixture_worker nologin;
grant usage on schema fence_fixture to fixture_player,fixture_gateway,fixture_worker;
create table fence_fixture.accounts(
 id uuid primary key, fenced boolean not null default false
);
create table fence_fixture.sessions(
 id uuid primary key, account_id uuid not null references fence_fixture.accounts(id),
 not_after timestamptz
);
create table fence_fixture.wallet(
 account_id uuid primary key references fence_fixture.accounts(id), gold bigint not null check(gold>=0)
);
create table fence_fixture.approvals(
 account_id uuid primary key references fence_fixture.accounts(id), request_id uuid not null, approved boolean not null
);
revoke all on all tables in schema fence_fixture from public,fixture_player,fixture_gateway,fixture_worker;

-- Every protected write and the fence operation must acquire the same
-- account row lock in the SAME transaction as the mutation. Do not separate
-- this check into an Edge preflight RPC. Missing account fails closed.
create function fence_fixture.lock_open_account(p_actor uuid) returns void
language plpgsql volatile security definer set search_path='' as $$
declare v_fenced boolean;
begin
 select fenced into v_fenced from fence_fixture.accounts where id=p_actor for update;
 if not found then raise exception 'ACCOUNT_REQUIRED';end if;
 if v_fenced then raise exception 'ACCOUNT_WRITE_FENCED';end if;
end $$;
create function fence_fixture.assert_live_session(p_actor uuid,p_session uuid) returns void
language plpgsql volatile security definer set search_path='' as $$
begin
 -- Lock the matching session row so concurrent revocation waits for the
 -- transaction. The canonical order is account then session.
 perform 1 from fence_fixture.sessions where id=p_session and account_id=p_actor
 and (not_after is null or not_after>pg_catalog.clock_timestamp()) for key share;
 if not found then raise exception 'ACTIVE_SESSION_REQUIRED';end if;
end $$;

-- Stand-in for a gateway whose account/session have been derived from a
-- cryptographically verified token. The gateway must NOT pass body claims.
create function fence_fixture.gateway_credit(p_actor uuid,p_session uuid,p_gold bigint)
returns void language plpgsql volatile security definer set search_path='' as $$
begin
 perform fence_fixture.lock_open_account(p_actor);
 perform fence_fixture.assert_live_session(p_actor,p_session);
 if p_gold is null or p_gold<=0 then raise exception 'INVALID_CREDIT';end if;
 update fence_fixture.wallet set gold=gold+p_gold where account_id=p_actor;
 if not found then raise exception 'WALLET_REQUIRED';end if;
end $$;
-- Stand-in for a direct authenticated RPC. Only in this disposable database,
-- custom settings stand in for claims injected by PostgREST after JWT verification.
create function fence_fixture.player_credit(p_expected uuid,p_gold bigint)
returns void language plpgsql volatile security definer set search_path='' as $$
declare a uuid; s uuid;
begin
 begin
  a:=nullif(pg_catalog.current_setting('fixture.jwt_sub',true),'')::uuid;
  s:=nullif(pg_catalog.current_setting('fixture.jwt_session',true),'')::uuid;
 exception when invalid_text_representation then raise exception 'AUTH_REQUIRED';end;
 if a is null or s is null then raise exception 'AUTH_REQUIRED';end if;
 if p_expected is distinct from a then raise exception 'ACCOUNT_CHANGED';end if;
 perform fence_fixture.gateway_credit(a,s,p_gold);
end $$;
-- Approval is synthetic; a production worker must atomically consume a
-- fresh server-verified intake approval, not a caller-supplied UUID.
create function fence_fixture.activate_fence(p_actor uuid,p_request uuid)
returns void language plpgsql volatile security definer set search_path='' as $$
declare v_fenced boolean;
begin
 select fenced into v_fenced from fence_fixture.accounts where id=p_actor for update;
 if not found then raise exception 'ACCOUNT_REQUIRED';end if;
 perform 1 from fence_fixture.approvals where account_id=p_actor and request_id=p_request and approved for update;
 if not found then raise exception 'APPROVAL_REQUIRED';end if;
 update fence_fixture.accounts set fenced=true where id=p_actor and not fenced;
 -- Fixture-only session revocation. Real Supabase requires a verified Auth
 -- revocation integration, including refresh token and new sign-in behavior.
 delete from fence_fixture.sessions where account_id=p_actor;
end $$;
revoke all on all functions in schema fence_fixture from public,fixture_player,fixture_gateway,fixture_worker;
grant execute on function fence_fixture.gateway_credit(uuid,uuid,bigint) to fixture_gateway;
grant execute on function fence_fixture.player_credit(uuid,bigint) to fixture_player;
grant execute on function fence_fixture.activate_fence(uuid,uuid) to fixture_worker;
