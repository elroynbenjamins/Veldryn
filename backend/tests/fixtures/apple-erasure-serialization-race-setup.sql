\set ON_ERROR_STOP on
-- Use only the dedicated ephemeral veldryn_apple_gate_ci database.
create schema auth;
create schema private;
create table auth.users(id uuid primary key);
create table private.account_erasure_write_fence_candidate(
 account_id uuid primary key references auth.users(id),
 fenced boolean not null default false);
alter table private.account_erasure_write_fence_candidate enable row level security;
revoke all on private.account_erasure_write_fence_candidate
 from public,anon,authenticated,service_role;
\i docs/operations/apple-erasure-serialization-gate-candidate.sql
insert into auth.users(id) values
 ('11111111-2222-4333-8444-555555555555'),
 ('22222222-3333-4444-8555-666666666666'),
 ('33333333-4444-4555-8666-777777777777');
insert into private.account_erasure_write_fence_candidate(account_id,fenced) values
 ('11111111-2222-4333-8444-555555555555',false),
 ('22222222-3333-4444-8555-666666666666',false),
 ('33333333-4444-4555-8666-777777777777',false);
insert into private.account_erasure_serial_gate_candidate(account_id) values
 ('11111111-2222-4333-8444-555555555555'),
 ('22222222-3333-4444-8555-666666666666');
