-- REVIEW-ONLY, NOT A DEPLOYED MIGRATION OR SAFE DROP-IN PATCH.
-- Purpose: give a restricted Apple settlement worker a row to lock WITHOUT
-- granting UPDATE on the account-deletion fence. The erasure BEGIN routine
-- MUST acquire the same gate in its transaction before updating the fence.
-- Until both paths adopt this protocol, commerce settlement MUST STAY OFF.
--
-- Note: the lock role below is NOT the fully privileged ledger writer.
-- Real role RLS, Auth selectors, signed evidence privileges, and grant
-- lifecycle require an independent security audit before activation.
create table private.account_erasure_serial_gate_candidate (
 account_id uuid primary key references auth.users(id) on delete restrict,
 lock_slot smallint not null default 0 check (lock_slot=0),
 created_at timestamptz not null default pg_catalog.clock_timestamp()
);
alter table private.account_erasure_serial_gate_candidate enable row level security;
revoke all on private.account_erasure_serial_gate_candidate
 from public,anon,authenticated,service_role;

create role veldryn_apple_settlement_lock_candidate
 nologin noinherit nobypassrls;
grant usage on schema private to veldryn_apple_settlement_lock_candidate;
-- FOR UPDATE requires UPDATE privilege. Restrict it to a column whose ONLY
-- valid value is zero; role cannot change the gate's account identifier.
grant select(account_id,lock_slot),update(lock_slot)
 on private.account_erasure_serial_gate_candidate
 to veldryn_apple_settlement_lock_candidate;
create policy apple_serial_gate_select_candidate
 on private.account_erasure_serial_gate_candidate
 for select to veldryn_apple_settlement_lock_candidate using(true);
create policy apple_serial_gate_lock_candidate
 on private.account_erasure_serial_gate_candidate
 for update to veldryn_apple_settlement_lock_candidate
 using(true) with check(lock_slot=0);

-- The writer needs a READ-ONLY fence snapshot after locking the gate.
-- It does not get INSERT/UPDATE/DELETE on the fence, nor Auth user mutation.
grant select(account_id,fenced) on private.account_erasure_write_fence_candidate
 to veldryn_apple_settlement_lock_candidate;
create policy apple_settlement_fence_read_candidate
 on private.account_erasure_write_fence_candidate
 for select to veldryn_apple_settlement_lock_candidate using(true);

-- A restricted role may call this *guard*; not the existing settlement SQL.
-- The gate must be provisioned by a trusted account-creation/erasure process.
-- Missing gate or fence fails closed (never invents a row for a client).
create function private.apple_settlement_account_guard_candidate(p_account uuid)
returns void language plpgsql volatile security invoker
set search_path='' as $$
declare v_slot smallint;v_fenced boolean;
begin
 if p_account is null then raise exception 'INVALID_APPLE_ACCOUNT';end if;
 select lock_slot into v_slot
 from private.account_erasure_serial_gate_candidate
 where account_id=p_account for update;
 if not found or v_slot is distinct from 0
 then raise exception 'APPLE_SERIAL_GATE_MISSING';end if;
 select fenced into v_fenced
 from private.account_erasure_write_fence_candidate
 where account_id=p_account;
 if not found or v_fenced is distinct from false
 then raise exception 'APPLE_ACCOUNT_FENCED';end if;
end $$;
revoke all on function private.apple_settlement_account_guard_candidate(uuid)
 from public,anon,authenticated,service_role;
grant execute on function private.apple_settlement_account_guard_candidate(uuid)
 to veldryn_apple_settlement_lock_candidate;

-- Privilege note: actual Apple ledger functions have intentionally NOT been
-- granted to this identity. A worker cannot settle purchases with this role
-- alone and cannot disable an account-erasure fence. A trusted deletion
-- coordinator must acquire the same lock before fenced=true, under READ
-- COMMITTED isolation, and retain the lock to COMMIT for correct ordering.
