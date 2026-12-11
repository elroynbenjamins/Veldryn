-- Disposable PostgreSQL only. No hosted credentials.
\set ON_ERROR_STOP on
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create schema private;
create table auth.users(id uuid primary key,created_at timestamptz not null,raw_app_meta_data jsonb);
create table public.server_action_receipts(account_id uuid not null references auth.users(id),action text not null,idempotency_key text not null,response jsonb not null,created_at timestamptz not null,primary key(account_id,action,idempotency_key));
create table public.online_game_states(account_id uuid primary key references auth.users(id),character_id uuid,state jsonb,revision bigint not null default 0,updated_at timestamptz not null default now());
\ir chronicle-2026-storage-candidate.sql
select private.backfill_remembrance_2026();
\ir ../../../backend/supabase/migrations/20261210120500_realm_activity_daily_v1.sql
\ir remembrance-2026-extended-capture-candidate.sql
begin;
\ir remembrance-2026-extended-capture-rehearsal.sql
select 'PASS: extended Chronicle capture, real triggers, historical backfill and private ACL';
