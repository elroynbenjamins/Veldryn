-- Disposable CI only, not a migration or production procedure.
\set ON_ERROR_STOP on
begin;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create schema private;
create table auth.users(id uuid primary key,is_anonymous boolean not null);
create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
create table private.account_erasure_write_fence_candidate(account_id uuid primary key references auth.users(id) on delete cascade,fenced boolean not null default false);
alter table private.account_erasure_write_fence_candidate enable row level security;
revoke all on private.account_erasure_write_fence_candidate from public,anon,authenticated,service_role;
\i docs/operations/apple-erasure-serialization-gate-candidate.sql
\i docs/operations/commerce-replay-retention-candidate.sql
\i backend/tests/fixtures/commerce-replay-retention-test.sql
rollback;
