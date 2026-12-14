-- REVIEW ONLY. No hosted route, migration or grants. Requires reviewed begin,
-- approval, fence and grant vault candidates. The host verifies Auth before
-- invoking these private functions, never accepts account/session from JSON.
create table private.apple_erasure_challenges_candidate(
 account_id uuid primary key references private.account_erasure_jobs_candidate(account_id) on delete restrict,
 request_id uuid not null,
 session_id uuid not null,
 challenge_id uuid not null unique,
 revision bigint not null check(revision>=0),
 apple_subject text not null check(length(apple_subject) between 1 and 512),
 raw_nonce text not null unique check(raw_nonce ~ '^[a-f0-9]{64}$'),
 issued_at timestamptz not null,
 expires_at timestamptz not null,
 consumed_at timestamptz,
 captured_at timestamptz,
 check(expires_at>issued_at and expires_at<=issued_at+interval '5 minutes'),
 check(consumed_at is null or (consumed_at>=issued_at and consumed_at<expires_at)),
 check(captured_at is null or (consumed_at is not null and captured_at>=consumed_at))
);
alter table private.apple_erasure_challenges_candidate enable row level security;
revoke all on private.apple_erasure_challenges_candidate from public,anon,authenticated,service_role;

-- Lock order: fence -> job -> approval -> session -> provider identity -> challenge.
-- Returns the exact server-owned Apple subject and job revision.
create function private.apple_erasure_challenge_context_candidate(a uuid,s uuid)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare j private.account_erasure_jobs_candidate%rowtype;
 subject text;
begin
 perform 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced for share;
 if not found then return null;end if;
 select * into j from private.account_erasure_jobs_candidate where account_id=a for update;
 if not found or j.state<>'blocked' or j.step_index<>0 then return null;end if;
 perform 1 from private.account_erasure_approval_candidate
 where approval_id=j.approval_id and account_id=a and request_id=j.request_id and session_id=s and consumed_at is not null for share;
 if not found then return null;end if;
 perform 1 from auth.sessions where id=s and user_id=a and (not_after is null or not_after>clock_timestamp()) for share;
 if not found then return null;end if;
 begin
  select provider_id into strict subject from auth.identities where user_id=a and provider='apple' for share;
 exception when no_data_found or too_many_rows then return null;end;
 if subject is null or length(subject) not between 1 and 512 or subject ~ '[[:space:][:cntrl:]]' then return null;end if;
 return jsonb_build_object('requestId',j.request_id,'revision',j.revision,'subject',subject);
end $$;

-- Nonce and challenge ID generated from cryptographic randomness by trusted host.
-- An expired unused challenge can be replaced; an already-consumed challenge
-- must be reconciled explicitly, not overwritten after an ambiguous exchange.
create function private.apple_erasure_issue_challenge_candidate(a uuid,s uuid,c uuid,n text)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare ctx jsonb; prior private.apple_erasure_challenges_candidate%rowtype; t timestamptz;
begin
 if c is null or n is null or n !~ '^[a-f0-9]{64}$' then return null;end if;
 ctx:=private.apple_erasure_challenge_context_candidate(a,s);
 if ctx is null then return null;end if;
 if exists(select 1 from private.account_erasure_apple_grants_candidate where account_id=a) then return null;end if;
 select * into prior from private.apple_erasure_challenges_candidate where account_id=a for update;
 t:=clock_timestamp();
 if found then
  if prior.consumed_at is not null or prior.expires_at>t then return null;end if;
  delete from private.apple_erasure_challenges_candidate where account_id=a;
 end if;
 insert into private.apple_erasure_challenges_candidate(account_id,request_id,session_id,challenge_id,revision,apple_subject,raw_nonce,issued_at,expires_at)
 values(a,(ctx->>'requestId')::uuid,s,c,(ctx->>'revision')::bigint,ctx->>'subject',n,t,t+interval '5 minutes');
 return jsonb_build_object('challengeId',c,'rawNonce',n,'expiresAt',t+interval '5 minutes');
end $$;

create function private.apple_erasure_consume_challenge_candidate(a uuid,s uuid,c uuid)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare ctx jsonb; q private.apple_erasure_challenges_candidate%rowtype; t timestamptz;
begin
 ctx:=private.apple_erasure_challenge_context_candidate(a,s);
 if ctx is null then return null;end if;
 select * into q from private.apple_erasure_challenges_candidate where account_id=a and session_id=s and challenge_id=c for update;
 if not found then return null;end if;
 t:=clock_timestamp();
 if q.consumed_at is not null or q.expires_at<=t or q.request_id<>(ctx->>'requestId')::uuid
 or q.revision<>(ctx->>'revision')::bigint or q.apple_subject<>ctx->>'subject' then return null;end if;
 update private.apple_erasure_challenges_candidate set consumed_at=t where account_id=a;
 return jsonb_build_object('consumed',true,'challengeId',c,'accountId',a,'sessionId',s,'requestId',q.request_id,'revision',q.revision,'subject',q.apple_subject,'rawNonce',q.raw_nonce);
end $$;

-- Only trusted verified exchange + seal code may call this function. Same
-- transaction commits vault and capture acknowledgment, never plaintext grant.
create function private.apple_erasure_persist_challenge_grant_candidate(a uuid,s uuid,c uuid,r uuid,v bigint,sub text,e jsonb)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare ctx jsonb; q private.apple_erasure_challenges_candidate%rowtype;
begin
 ctx:=private.apple_erasure_challenge_context_candidate(a,s);
 if ctx is null then return null;end if;
 select * into q from private.apple_erasure_challenges_candidate where account_id=a and session_id=s and challenge_id=c for update;
 if not found or q.consumed_at is null or q.captured_at is not null
 or q.expires_at<=clock_timestamp()
 or q.request_id is distinct from r or q.revision is distinct from v or q.apple_subject is distinct from sub
 or q.request_id<>(ctx->>'requestId')::uuid or q.revision<>(ctx->>'revision')::bigint or q.apple_subject<>ctx->>'subject'
 then return null;end if;
 perform private.apple_erasure_capture_grant_candidate(a,r,sub,e);
 update private.apple_erasure_challenges_candidate set captured_at=clock_timestamp() where account_id=a;
 return jsonb_build_object('committed',true,'accountId',a,'requestId',r,'challengeId',c);
end $$;

-- Readback after a lost capture response. Never expose the grant, subject,
-- nonce or provider token; a consumed but uncommitted challenge stays blocked.
create function private.apple_erasure_challenge_receipt_candidate(a uuid,s uuid,c uuid)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare ctx jsonb; q private.apple_erasure_challenges_candidate%rowtype;
begin
 ctx:=private.apple_erasure_challenge_context_candidate(a,s);
 if ctx is null then return null;end if;
 select * into q from private.apple_erasure_challenges_candidate where account_id=a and session_id=s and challenge_id=c for share;
 if not found or q.request_id<>(ctx->>'requestId')::uuid or q.revision<>(ctx->>'revision')::bigint
 or q.apple_subject<>ctx->>'subject' then return null;end if;
 if q.captured_at is not null and exists(select 1 from private.account_erasure_apple_grants_candidate g
 where g.account_id=a and g.request_id=q.request_id and g.apple_subject=q.apple_subject and g.status='sealed' and g.envelope is not null)
 then return jsonb_build_object('committed',true,'accountId',a,'requestId',q.request_id,'challengeId',c);end if;
 return null;
end $$;

revoke all on function private.apple_erasure_challenge_receipt_candidate(uuid,uuid,uuid),
 private.apple_erasure_challenge_context_candidate(uuid,uuid),
 private.apple_erasure_issue_challenge_candidate(uuid,uuid,uuid,text),
 private.apple_erasure_consume_challenge_candidate(uuid,uuid,uuid),
 private.apple_erasure_persist_challenge_grant_candidate(uuid,uuid,uuid,uuid,bigint,text,jsonb)
 from public,anon,authenticated,service_role;

-- Durable per-account/action fixed window. Counts committed before any
-- provider call, survives edge restarts and concurrent requests. Context
-- check also ensures an approved live session; no rows for strangers.
create table private.apple_erasure_attempts_candidate(
 account_id uuid not null references private.account_erasure_jobs_candidate(account_id) on delete cascade,
 action text not null check(action in ('issue','capture','receipt')),
 window_start timestamptz not null,
 attempts integer not null check(attempts between 1 and 30),
 primary key(account_id,action)
);
alter table private.apple_erasure_attempts_candidate enable row level security;
revoke all on private.apple_erasure_attempts_candidate from public,anon,authenticated,service_role;

create function private.apple_erasure_reserve_attempt_candidate(a uuid,s uuid,op text)
returns text language plpgsql volatile security invoker set search_path='' as $$
declare ctx jsonb; bucket timestamptz; max_attempts integer; n integer;
begin
 max_attempts:=case op when 'issue' then 5 when 'capture' then 5 when 'receipt' then 30 else null end;
 if max_attempts is null then return 'denied';end if;
 ctx:=private.apple_erasure_challenge_context_candidate(a,s);
 if ctx is null then return 'denied';end if;
 bucket:=to_timestamp(floor(extract(epoch from clock_timestamp())/300)*300);
 insert into private.apple_erasure_attempts_candidate as current_attempt(account_id,action,window_start,attempts)
 values(a,op,bucket,1)
 on conflict(account_id,action) do update
 set window_start=excluded.window_start,
 attempts=case when current_attempt.window_start<excluded.window_start then 1 else current_attempt.attempts+1 end
 where current_attempt.window_start<excluded.window_start or
 (current_attempt.window_start=excluded.window_start and current_attempt.attempts<max_attempts)
 returning attempts into n;
 if not found then return 'limited';end if;
 return 'allowed';
end $$;
revoke all on function private.apple_erasure_reserve_attempt_candidate(uuid,uuid,text) from public,anon,authenticated,service_role;

-- Explicit owner-operated recovery only; never grant to the HTTP capture role.
-- The old challenge has expired and cannot commit even if its exchange returns
-- late. No grant may exist. Keep the job blocked and preserve rate counters.
-- The next attempt needs a new nonce, challenge ID and Apple authorization code.
-- This does not certify provider revocation or that the old exchange had no effect.
create function private.apple_erasure_reset_expired_capture_candidate(a uuid,s uuid,r uuid,c uuid,v bigint)
returns boolean language plpgsql volatile security invoker set search_path='' as $$
declare ctx jsonb; q private.apple_erasure_challenges_candidate%rowtype;
begin
 if a is null or s is null or r is null or c is null or v is null then return false;end if;
 ctx:=private.apple_erasure_challenge_context_candidate(a,s);
 if ctx is null or (ctx->>'requestId')::uuid is distinct from r or (ctx->>'revision')::bigint is distinct from v then return false;end if;
 select * into q from private.apple_erasure_challenges_candidate where account_id=a and session_id=s and request_id=r and challenge_id=c for update;
 if not found or q.revision is distinct from v or q.apple_subject is distinct from ctx->>'subject'
 or q.consumed_at is null or q.captured_at is not null or q.expires_at>clock_timestamp() then return false;end if;
 if exists(select 1 from private.account_erasure_apple_grants_candidate where account_id=a) then return false;end if;
 delete from private.apple_erasure_challenges_candidate where account_id=a and challenge_id=c;
 return found;
end $$;
revoke all on function private.apple_erasure_reset_expired_capture_candidate(uuid,uuid,uuid,uuid,bigint) from public,anon,authenticated,service_role;
