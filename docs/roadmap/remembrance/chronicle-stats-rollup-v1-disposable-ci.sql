\set ON_ERROR_STOP on
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create schema private;
create table auth.users(id uuid primary key,created_at timestamptz not null,raw_app_meta_data jsonb);
\ir chronicle-stats-rollup-v1-candidate.sql
begin;
\ir chronicle-stats-rollup-v1-rehearsal.sql
select 'PASS: raw/daily/monthly conservation, replay, period reads, privacy and retention';
