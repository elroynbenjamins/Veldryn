-- REVIEW ONLY. No Auth delete, no financial archive, no retention policy approval.
-- Minimize transient provider/grant and guild receipt data ONLY after the
-- corresponding verified worker journal entries exist. Does not advance job.
create function private.erasure_minimize_stage_receipts_candidate(a uuid,r uuid,v bigint,t uuid)
returns jsonb language plpgsql volatile security invoker
set search_path='' set row_security=off as $$
declare j private.account_erasure_jobs_candidate%rowtype;
 g private.account_erasure_apple_grants_candidate%rowtype;
 d private.erasure_guild_departure_receipts_candidate%rowtype;
 apple_removed bigint:=0; guild_removed bigint:=0;
begin
 if a is null or r is null or v is null or t is null then raise exception 'INVALID_ERASURE_LEASE';end if;
 perform 1 from private.account_erasure_serial_gate_candidate where account_id=a for update;
 if not found then raise exception 'ERASURE_GATE_MISSING';end if;
 perform 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced for share;
 if not found then raise exception 'ERASURE_FENCE_REQUIRED';end if;
 select * into j from private.account_erasure_jobs_candidate where account_id=a and request_id=r for update;
 if not found or j.state<>'leased' or j.step_index<>4 or j.revision is distinct from v
 or j.lease_token is distinct from t or j.lease_until<=clock_timestamp()
 then raise exception 'STALE_ERASURE_LEASE';end if;
 if not exists(select 1 from auth.users where id=a) then raise exception 'AUTH_ACCOUNT_REQUIRED';end if;
 if exists(select 1 from auth.sessions where user_id=a) then raise exception 'SESSIONS_STILL_PRESENT';end if;
 if (select count(distinct step_index) from private.account_erasure_evidence_candidate
 where account_id=a and request_id=r and step_index between 0 and 3
 and decision in ('verified','verified_effect'))<>4 then raise exception 'ERASURE_PRIOR_PROOF_REQUIRED';end if;
 select * into g from private.account_erasure_apple_grants_candidate where account_id=a for update;
 if found then
  if g.request_id is distinct from r or g.status<>'acknowledged' or g.envelope is not null or g.receipt_id is null
  or not exists(select 1 from private.account_erasure_evidence_candidate e
   where e.account_id=a and e.request_id=r and e.step_index=3 and e.decision='verified' and e.revision=g.reservation_revision)
  or not exists(select 1 from private.account_erasure_attempts_candidate x
   where x.account_id=a and x.request_id=r and x.step_index=3 and x.revision=g.reservation_revision and x.token=g.reservation_token and x.outcome='verified')
  then raise exception 'ERASURE_GRANT_REVIEW_REQUIRED';end if;
  -- The verified stage journal survives. No subject, envelope, reservation
  -- token or provider receipt ID should survive here by default.
  delete from private.account_erasure_apple_grants_candidate where account_id=a and request_id=r;
  get diagnostics apple_removed=row_count;
 end if;
 select * into d from private.erasure_guild_departure_receipts_candidate where account_id=a for update;
 if found then
  if d.request_id is distinct from r or exists(select 1 from public.guild_members where account_id=a)
  or exists(select 1 from public.guilds where owner_account_id=a)
  then raise exception 'ERASURE_GUILD_RECEIPT_REVIEW';end if;
  -- Stage 2 has been verified; the journal keeps evidence IDs only.
  -- Never touch receipts belonging to another erasure job (even if a was
  -- its successor); those must be resolved through their owning job.
  delete from private.erasure_guild_departure_receipts_candidate where account_id=a and request_id=r;
  get diagnostics guild_removed=row_count;
 end if;
 return jsonb_build_object('grantReceiptsRemoved',apple_removed,'guildReceiptsRemoved',guild_removed);
end $$;
revoke all on function private.erasure_minimize_stage_receipts_candidate(uuid,uuid,bigint,uuid) from public,anon,authenticated,service_role;
