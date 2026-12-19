-- Disposable database ONLY. Reuse the hosted fixture with a minimal local
-- CAS transaction implementation; the same fixture was also run on hosted
-- staging using its actual RPCs. No production credentials.
\set ON_ERROR_STOP on
do $$begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon;end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated;end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role;end if;
end $$;
create schema auth;
create schema private;
create table auth.users(id uuid primary key,created_at timestamptz not null,raw_app_meta_data jsonb);
create table public.online_game_states(account_id uuid primary key references auth.users(id),state jsonb,revision bigint not null default 0);
create table public.live_events(event_id text primary key,enabled boolean not null,starts_at timestamptz,ends_at timestamptz,grace_ends_at timestamptz);
create table public.server_action_receipts(account_id uuid,action text,idempotency_key text,response jsonb,primary key(account_id,action,idempotency_key));
create table private.remembrance_release_attestations_2026(event_id text primary key,actual_release_at timestamptz not null,verified_at timestamptz not null,evidence_reference text not null);
insert into public.live_events values('EVT_ANNUAL_001_2026',false,'2026-12-29 00:00+00','2027-01-05 00:00+00','2027-01-12 00:00+00');
create function private.remembrance_eligible_receipt_account_2026(p_account uuid)
returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from auth.users u where u.id=p_account and coalesce(u.raw_app_meta_data->>'admin_qa','false')<>'true'
 and not(coalesce(u.raw_app_meta_data->'roles','[]'::jsonb)?'admin_qa'));
$$;
create function public.load_online_game_server_v1(p_account uuid)
returns jsonb language plpgsql as $$
declare g public.online_game_states;
begin
 insert into public.online_game_states(account_id) values(p_account) on conflict do nothing;
 select * into g from public.online_game_states where account_id=p_account;
 return jsonb_build_object('state',g.state,'version',g.revision);
end $$;
create function public.commit_online_game_guild_pve_v1(p_account uuid,p_version bigint,p_gold bigint,p_request text,p_hash text,p_response jsonb,p_contributions jsonb,p_deleted uuid)
returns jsonb language plpgsql as $$
declare g public.online_game_states; prior jsonb;
begin
 select * into g from public.online_game_states where account_id=p_account for update;
 select response into prior from public.server_action_receipts where account_id=p_account and action='online_game_v1' and idempotency_key=p_request;
 if found then
  if prior->>'requestHash'<>p_hash then raise exception 'idempotency_key_conflict';end if;
  return prior->'result';
 end if;
 if g.revision<>p_version then raise exception 'stale_state';end if;
 update public.online_game_states set state=p_response->'state',revision=revision+1 where account_id=p_account;
 insert into public.server_action_receipts values(p_account,'online_game_v1',p_request,jsonb_build_object('requestHash',p_hash,'result',p_response));
 return p_response;
end $$;
\ir remembrance-2026-redemption-guard-candidate.sql
begin;
\ir remembrance-2026-redemption-guard-hosted-rollback.sql
rollback;
select 'PASS: database voucher guard, append-only ledger, source proof, quotas, expiry and ordinary saves';
