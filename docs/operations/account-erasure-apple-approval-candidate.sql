-- Review only. Before fencing a pending deletion request, an operator issues
-- a fresh Apple reauthentication challenge for a specific account/session.
-- The authenticated host can consume it and record a verified approval only.
-- No automatic begin, fence, grant exchange, revocation or account deletion.
create table private.apple_erasure_approval_challenges_candidate(
 account_id uuid primary key references auth.users(id) on delete cascade,
 request_id uuid not null,
 session_id uuid not null,
 challenge_id uuid not null unique,
 apple_subject text not null check(length(apple_subject) between 1 and 512),
 raw_nonce text not null unique check(raw_nonce ~ '^[a-f0-9]{64}$'),
 issued_at timestamptz not null,
 expires_at timestamptz not null,
 consumed_at timestamptz,
 check(expires_at>issued_at and expires_at<=issued_at+interval '5 minutes'),
 check(consumed_at is null or (consumed_at>=issued_at and consumed_at<expires_at))
);
alter table private.apple_erasure_approval_challenges_candidate enable row level security;
revoke all on private.apple_erasure_approval_challenges_candidate from public,anon,authenticated,service_role;

-- Lock the pending intake row first, serializing withdrawal. No fencing
-- or writes to jobs occur here. Recheck Auth session and subject every time.
create function private.apple_erasure_approval_context_candidate(a uuid,s uuid,r uuid)
returns text language plpgsql volatile security invoker set search_path='' as $$
declare sub text;
begin
 perform 1 from private.online_account_deletion_requests_v1 where account_id=a and request_id=r and status='pending_review' for update;
 if not found or exists(select 1 from private.account_erasure_jobs_candidate where account_id=a) then return null;end if;
 perform 1 from auth.sessions where id=s and user_id=a and (not_after is null or not_after>clock_timestamp()) for share;
 if not found then return null;end if;
 begin
  select provider_id into strict sub from auth.identities where user_id=a and provider='apple' for share;
 exception when no_data_found or too_many_rows then return null;end;
 if sub is null or length(sub) not between 1 and 512 or sub ~ '[[:space:][:cntrl:]]' then return null;end if;
 return sub;
end $$;

-- Owner/operator only; never grant issuance to the HTTP role.
create function private.apple_erasure_issue_approval_candidate(a uuid,s uuid,r uuid,c uuid,n text)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare sub text;t timestamptz;q private.apple_erasure_approval_challenges_candidate%rowtype;
begin
 if c is null or n is null or n !~ '^[a-f0-9]{64}$' then return null;end if;
 sub:=private.apple_erasure_approval_context_candidate(a,s,r);
 if sub is null then return null;end if;
 select * into q from private.apple_erasure_approval_challenges_candidate where account_id=a for update;
 t:=clock_timestamp();
 if found then
  if q.expires_at>t then return null;end if;
  delete from private.apple_erasure_approval_challenges_candidate where account_id=a;
 end if;
 if exists(select 1 from private.account_erasure_approval_candidate where account_id=a and request_id=r and consumed_at is null and expires_at>t) then return null;end if;
 insert into private.apple_erasure_approval_challenges_candidate values(a,r,s,c,sub,n,t,t+interval '5 minutes',null);
 return jsonb_build_object('challengeId',c,'rawNonce',n,'expiresAt',t+interval '5 minutes');
end $$;

-- Request ID and subject are looked up internally, not passed from client.
create function private.apple_erasure_consume_approval_candidate(a uuid,s uuid,c uuid)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare q private.apple_erasure_approval_challenges_candidate%rowtype; r uuid;sub text;t timestamptz;
begin
 select request_id into r from private.apple_erasure_approval_challenges_candidate where account_id=a and session_id=s and challenge_id=c;
 if not found then return null;end if;
 sub:=private.apple_erasure_approval_context_candidate(a,s,r);
 if sub is null then return null;end if;
 select * into q from private.apple_erasure_approval_challenges_candidate where account_id=a and session_id=s and challenge_id=c and request_id=r for update;
 t:=clock_timestamp();
 if not found or q.apple_subject<>sub or q.expires_at<=t or q.consumed_at is not null then return null;end if;
 update private.apple_erasure_approval_challenges_candidate set consumed_at=t where account_id=a;
 return jsonb_build_object('accountId',a,'sessionId',s,'requestId',r,'challengeId',c,'subject',sub,'rawNonce',q.raw_nonce,'consumed',true);
end $$;

-- Trusted verifier only, after independently verifying Apple signature,
-- audience, issuer, fresh iat, exact server subject and nonce. The approval
-- expires within five minutes and begin remains a separate operator action.
create function private.apple_erasure_record_approval_candidate(a uuid,s uuid,r uuid,c uuid,expected_subject text)
returns boolean language plpgsql volatile security invoker set search_path='' as $$
declare sub text;q private.apple_erasure_approval_challenges_candidate%rowtype;t timestamptz;
begin
 sub:=private.apple_erasure_approval_context_candidate(a,s,r);
 if sub is null or sub is distinct from expected_subject then return false;end if;
 select * into q from private.apple_erasure_approval_challenges_candidate where account_id=a and session_id=s and request_id=r and challenge_id=c for update;
 t:=clock_timestamp();
 if not found or q.consumed_at is null or q.expires_at<=t or q.apple_subject<>sub then return false;end if;
 if exists(select 1 from private.account_erasure_approval_candidate where account_id=a and request_id=r and consumed_at is null and expires_at>t) then return false;end if;
 insert into private.account_erasure_approval_candidate(approval_id,account_id,request_id,session_id,verified_at,expires_at)
 values(c,a,r,s,t,least(q.expires_at,t+interval '5 minutes'));
 delete from private.apple_erasure_approval_challenges_candidate where account_id=a and challenge_id=c;
 return true;
end $$;
revoke all on function private.apple_erasure_approval_context_candidate(uuid,uuid,uuid),
 private.apple_erasure_issue_approval_candidate(uuid,uuid,uuid,uuid,text),
 private.apple_erasure_consume_approval_candidate(uuid,uuid,uuid),
 private.apple_erasure_record_approval_candidate(uuid,uuid,uuid,uuid,text)
 from public,anon,authenticated,service_role;

-- A verified client may read only the operator-issued, unconsumed challenge
-- for its exact live session. It cannot issue or extend a challenge.
create function private.apple_erasure_read_approval_challenge_candidate(a uuid,s uuid)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare q private.apple_erasure_approval_challenges_candidate%rowtype;r uuid;sub text;
begin
 select request_id into r from private.apple_erasure_approval_challenges_candidate where account_id=a and session_id=s;
 if not found then return null;end if;
 sub:=private.apple_erasure_approval_context_candidate(a,s,r);
 if sub is null then return null;end if;
 select * into q from private.apple_erasure_approval_challenges_candidate where account_id=a and session_id=s and request_id=r for share;
 if not found or q.apple_subject<>sub or q.expires_at<=clock_timestamp() or q.consumed_at is not null then return null;end if;
 return jsonb_build_object('challengeId',q.challenge_id,'rawNonce',q.raw_nonce,'expiresAt',q.expires_at);
end $$;
revoke all on function private.apple_erasure_read_approval_challenge_candidate(uuid,uuid) from public,anon,authenticated,service_role;
