-- Synthetic staging/CI test body. Requires installed candidate and gate/fence.
-- Run only inside a rollback-only transaction on an isolated test database.
-- Digests are synthetic test constants, NOT a production HMAC implementation.
do $test$
declare a uuid:='d38e0000-1212-4c33-9abc-000000000061'; b uuid:='d38e0000-1212-4c33-9abc-000000000062';
 sid uuid:='d38e0000-1212-4c33-9abc-000000000063';
 d bytea:=decode(repeat('ab',32),'hex'); link bytea:=decode(repeat('cd',32),'hex'); tx bytea:=decode(repeat('ef',32),'hex'); denied boolean; n bigint;
begin
 insert into auth.users(id,is_anonymous) values(a,false),(b,false);
 insert into auth.sessions(id,user_id,not_after) values(sid,a,null);
 insert into private.account_erasure_write_fence_candidate(account_id) values(a),(b);
 insert into private.account_erasure_serial_gate_candidate(account_id) values(a),(b);
 perform private.commerce_claim_identity_candidate(a,'google_play','purchase_token',d);
 perform private.commerce_claim_identity_candidate(a,'google_play','purchase_token',d);
 perform private.commerce_claim_identity_candidate(a,'google_play','purchase_token',link);
 perform private.commerce_claim_identity_candidate(a,'apple_sandbox','original_transaction',d);
 perform private.commerce_claim_identity_candidate(a,'apple_sandbox','transaction',tx);
 perform private.commerce_claim_identity_candidate(b,'apple_production','original_transaction',d);
 denied:=false;begin perform private.commerce_claim_identity_candidate(b,'google_play','purchase_token',d);exception when raise_exception then denied:=sqlerrm='COMMERCE_IDENTITY_UNAVAILABLE';end;
 if not denied then raise exception 'CROSS_ACCOUNT_REPLAY';end if;
 denied:=false;begin perform private.commerce_retire_identities_candidate(a);exception when raise_exception then denied:=sqlerrm='COMMERCE_RETIRE_FENCE_REQUIRED';end;
 if not denied then raise exception 'UNFENCED_RETIRE';end if;
 update private.account_erasure_write_fence_candidate set fenced=true where account_id=a;
 denied:=false;begin perform private.commerce_retire_identities_candidate(a);exception when raise_exception then denied:=sqlerrm='SESSIONS_STILL_PRESENT';end;
 if not denied then raise exception 'ACTIVE_SESSION_RETIRE';end if;
 delete from auth.sessions where id=sid and user_id=a;
 n:=private.commerce_retire_identities_candidate(a);
 if n<>4 or private.commerce_retire_identities_candidate(a)<>0 then raise exception 'RETIRE_COUNT_OR_REPLAY';end if;
 if (select count(*) from private.commerce_replay_registry_candidate where account_id is null and retired_at is not null)<>4 then raise exception 'RETIRE_SHAPE';end if;
 denied:=false;begin perform private.commerce_claim_identity_candidate(b,'google_play','purchase_token',link);exception when raise_exception then denied:=sqlerrm='COMMERCE_IDENTITY_UNAVAILABLE';end;
 if not denied then raise exception 'LINKED_TOKEN_REPLAY';end if;
 denied:=false;begin perform private.commerce_claim_identity_candidate(b,'apple_sandbox','original_transaction',d);exception when raise_exception then denied:=sqlerrm='COMMERCE_IDENTITY_UNAVAILABLE';end;
 if not denied then raise exception 'APPLE_CHAIN_REPLAY';end if;
 denied:=false;begin perform private.commerce_claim_identity_candidate(b,'apple_sandbox','transaction',tx);exception when raise_exception then denied:=sqlerrm='COMMERCE_IDENTITY_UNAVAILABLE';end;
 if not denied then raise exception 'APPLE_TRANSACTION_REPLAY';end if;
 if not exists(select 1 from private.commerce_replay_registry_candidate where account_id=b and scope='apple_production' and retired_at is null) then raise exception 'UNRELATED_BINDING_CHANGED';end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) x where has_table_privilege(x,'private.commerce_replay_registry_candidate','SELECT,INSERT,UPDATE,DELETE') or has_function_privilege(x,'private.commerce_claim_identity_candidate(uuid,text,text,bytea)','EXECUTE') or has_function_privilege(x,'private.commerce_retire_identities_candidate(uuid)','EXECUTE')) then raise exception 'CLIENT_PRIVILEGE_LEAK';end if;
end $test$;
select true as assertions_passed,count(*) filter(where retired_at is not null) as retired_identities,count(*) filter(where account_id is not null) as active_identities from private.commerce_replay_registry_candidate;
