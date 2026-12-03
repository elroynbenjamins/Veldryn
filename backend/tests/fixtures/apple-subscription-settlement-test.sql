-- DISPOSABLE CI ONLY. Reuse permanent settlement fixture and real candidate SQL.
\set ON_ERROR_STOP on
\ir apple-permanent-settlement-test.sql
create table private.supporter_badge_progress_v2(
 account_id uuid primary key,verified_since timestamptz,coverage_until timestamptz,last_verified_at timestamptz,
 credited_seconds numeric(20,3),last_checkpoint_at timestamptz,accruing boolean
);
\ir ../../../docs/operations/apple-supporter-badge-candidate.sql
\ir ../../../docs/operations/apple-subscription-settlement-candidate.sql
do $$
declare a uuid:='00000000-0000-4000-8000-000000000002'; s uuid:='00000000-0000-4000-8000-000000000012'; t uuid:='00000000-0000-4000-8000-000000000022';
 n bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 q1 bigint;q2 bigint;q3 bigint;q4 bigint;observed timestamptz;r jsonb;e record;
begin
 delete from private.account_erasure_serial_gate_candidate where account_id=a;
 begin
 perform private.apple_allocate_subscription_request_candidate(a,s,t,'901');
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'APPLE_SERIAL_GATE_MISSING' then raise;end if;end;
 insert into private.account_erasure_serial_gate_candidate(account_id) values(a);
 update auth.users set is_anonymous=true where id=a;
 begin
 perform private.apple_allocate_subscription_request_candidate(a,s,t,'901');
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'APPLE_LINKED_ACCOUNT_REQUIRED' then raise;end if;end;
 update auth.users set is_anonymous=false where id=a;
 q1:=private.apple_allocate_subscription_request_candidate(a,s,t,'901');
 observed:=clock_timestamp();
 r:=private.apple_commit_subscription_candidate(a,s,t,'901',q1,'901',n-10000,n,n+3600000,null,n,1,null,false,false,observed);
 if r->>'disposition'<>'delivered' or r ? 'durablyCommitted' then raise exception 'delivery';end if;
 select * into e from private.commerce_entitlements_v1(a);
 if not e.supporter then raise exception 'Apple not active';end if;
 if not exists(select 1 from private.supporter_badge_progress_v2 where account_id=a and accruing) then raise exception 'badge not accruing';end if;
 r:=private.apple_commit_subscription_candidate(a,s,t,'901',q1,'901',n-10000,n,n+3600000,null,n,1,null,false,false,observed);
 if r->>'disposition'<>'already_delivered' then raise exception 'replay';end if;
 q2:=private.apple_allocate_subscription_request_candidate(a,s,t,'901');
 observed:=clock_timestamp();
 r:=private.apple_commit_subscription_candidate(a,s,t,'901',q2,'901',n-10000,n+1,n+3600000,null,n+1,4,n+7200000,true,true,observed);
 if r->>'disposition'<>'delivered' then raise exception 'grace';end if;
 if not exists(select 1 from private.apple_commerce_projection_candidate where account_id=a and supporter_expires_at=to_timestamp((n+7200000)::double precision/1000)) then raise exception 'grace projection';end if;
 begin
 perform private.apple_commit_subscription_candidate(a,s,t,'901',q1,'901',n-10000,n,n+3600000,null,n,1,null,false,false,observed);
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'STALE_SUBSCRIPTION_SEQUENCE' then raise;end if;end;
 -- Existing promotional lifetime coverage must survive the Apple refund.
 insert into private.commerce_promo_entitlements_v1(account_id,vip,vip_plus,supporter_lifetime,supporter_expires_at) values(a,false,false,true,null);
 q3:=private.apple_allocate_subscription_request_candidate(a,s,t,'901');
 observed:=clock_timestamp();
 r:=private.apple_commit_subscription_candidate(a,s,t,'901',q3,'901',n-10000,n+2,n+3600000,n,n+2,5,null,false,false,observed);
 if r->>'disposition'<>'not_entitled' then raise exception 'refund';end if;
 select * into e from private.commerce_entitlements_v1(a);
 if not e.supporter or not exists(select 1 from private.supporter_badge_progress_v2 where account_id=a and accruing and coverage_until is null) then raise exception 'promo lost';end if;
 q4:=private.apple_allocate_subscription_request_candidate(a,s,t,'901');
 begin
 perform private.apple_commit_subscription_candidate(a,s,t,'901',q4,'901',n-10000,n+3,n+3600000,null,n+3,1,null,false,true,clock_timestamp());
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'REVOCATION_CONFLICT' then raise;end if;end;
 if not exists(select 1 from private.apple_subscription_snapshot_candidate where original_transaction_id='901' and status=5 and sequence_id=q3) then raise exception 'refund tombstone lost';end if;
end $$;
do $$begin
 if has_function_privilege('authenticated','private.apple_allocate_subscription_request_candidate(uuid,uuid,uuid,text)','execute')
 or has_function_privilege('service_role','private.apple_commit_subscription_candidate(uuid,uuid,uuid,text,bigint,text,bigint,bigint,bigint,bigint,bigint,integer,bigint,boolean,boolean,timestamptz)','execute')
 or has_table_privilege('authenticated','private.apple_subscription_snapshot_candidate','insert')
 or has_table_privilege('service_role','private.apple_subscription_requests_candidate','update')
 or not (select relrowsecurity from pg_class where oid='private.apple_subscription_snapshot_candidate'::regclass) then raise exception 'UNSAFE_GRANTS';end if;
 begin
 perform private.apple_allocate_subscription_request_candidate('00000000-0000-4000-8000-000000000001',null,null,'1');
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'APPLE_ACCOUNT_FENCED' then raise;end if;end;
end $$;
