-- Outer rollback transaction: gameplay fence, Apple serial gate, deferred reward candidate.
-- Managed rollback-only; isolated copies, no live completion trigger.
create schema erasure_party_reward_fixture;
create table erasure_party_reward_fixture.party_contract_instances_v16 (like public.party_contract_instances_v16 including defaults including constraints including indexes);
create table erasure_party_reward_fixture.party_contract_member_progress_v16 (like public.party_contract_member_progress_v16 including defaults including constraints including indexes);
create table erasure_party_reward_fixture.party_contract_reward_entitlements_v16 (like public.party_contract_reward_entitlements_v16 including defaults including constraints including indexes);
create table erasure_party_reward_fixture.deferred (like private.erasure_deferred_party_rewards_candidate including defaults including constraints including indexes);
alter table erasure_party_reward_fixture.deferred add foreign key(instance_id) references erasure_party_reward_fixture.party_contract_instances_v16(id) on delete restrict,add foreign key(account_id) references auth.users(id) on delete restrict;
do $fixture$
declare p regprocedure; def text;
begin
 foreach p in array array['public.create_party_contract_rewards_v16(uuid,text,jsonb)'::regprocedure,'private.erasure_deliver_deferred_party_reward_candidate(uuid,uuid,text)'::regprocedure] loop
 def:=pg_get_functiondef(p);
 def:=replace(def,'FUNCTION public.create_party_contract_rewards_v16','FUNCTION erasure_party_reward_fixture.create_party_contract_rewards_v16');
 def:=replace(def,'FUNCTION private.erasure_deliver_deferred_party_reward_candidate','FUNCTION erasure_party_reward_fixture.erasure_deliver_deferred_party_reward_candidate');
 def:=replace(def,'public.party_contract_','erasure_party_reward_fixture.party_contract_');
 def:=replace(def,'private.erasure_deferred_party_rewards_candidate','erasure_party_reward_fixture.deferred');
 def:=replace(def,'SET search_path TO ''public''','SET search_path TO ''''');
 if position('public.party_contract_' in def)>0 or position('private.erasure_deferred_party_rewards_candidate' in def)>0 then raise exception 'FIXTURE_REMAP';end if;
 execute def;
 end loop;
 revoke all on function erasure_party_reward_fixture.create_party_contract_rewards_v16(uuid,text,jsonb),erasure_party_reward_fixture.erasure_deliver_deferred_party_reward_candidate(uuid,uuid,text) from public,anon,authenticated,service_role;
end $fixture$;
insert into auth.users(id,is_anonymous) values('d38e0000-1212-4c33-9abc-000000000261',false),('d38e0000-1212-4c33-9abc-000000000262',false),('d38e0000-1212-4c33-9abc-000000000263',false),('d38e0000-1212-4c33-9abc-000000000264',false);
insert into private.account_erasure_serial_gate_candidate(account_id) values('d38e0000-1212-4c33-9abc-000000000261'),('d38e0000-1212-4c33-9abc-000000000262'),('d38e0000-1212-4c33-9abc-000000000263');
insert into private.account_erasure_write_fence_candidate(account_id,fenced) values('d38e0000-1212-4c33-9abc-000000000261',false),('d38e0000-1212-4c33-9abc-000000000262',true),('d38e0000-1212-4c33-9abc-000000000263',false);
do $test$
declare i uuid:=gen_random_uuid(); j uuid:=gen_random_uuid(); party uuid:=gen_random_uuid(); denied boolean:=false; n int;
begin
 insert into erasure_party_reward_fixture.party_contract_instances_v16(id,assignment_key,party_id,definition_id,definition_version,cadence,season_key,status,starts_at,ends_at,total_target_points,minimum_personal_points)
 values(i,'synthetic-a',party,'synthetic',1,'weekly','synthetic-one','completed',now()-interval '1 day',now()+interval '1 day',100,10),(j,'synthetic-b',party,'synthetic',1,'weekly','synthetic-two','completed',now()-interval '1 day',now()+interval '1 day',100,10);
 insert into erasure_party_reward_fixture.party_contract_member_progress_v16(instance_id,account_id,normalized_points)
 values(i,'d38e0000-1212-4c33-9abc-000000000261',20),(i,'d38e0000-1212-4c33-9abc-000000000262',20),(i,'d38e0000-1212-4c33-9abc-000000000263',5),(j,'d38e0000-1212-4c33-9abc-000000000261',20),(j,'d38e0000-1212-4c33-9abc-000000000264',20);
 n:=erasure_party_reward_fixture.create_party_contract_rewards_v16(i,'completion','{"gold":500}');
 if n<>1 or (select count(*) from erasure_party_reward_fixture.deferred where instance_id=i and account_id='d38e0000-1212-4c33-9abc-000000000262' and reward_json='{"gold":500}'::jsonb)<>1 or (select count(*) from erasure_party_reward_fixture.party_contract_reward_entitlements_v16 where instance_id=i and account_id='d38e0000-1212-4c33-9abc-000000000261')<>1 then raise exception 'FANOUT';end if;
 if erasure_party_reward_fixture.create_party_contract_rewards_v16(i,'completion','{"gold":500}')<>0 then raise exception 'REPLAY';end if;
 begin perform erasure_party_reward_fixture.create_party_contract_rewards_v16(i,'completion','{"gold":999}');exception when raise_exception then denied:=sqlerrm='ERASURE_REWARD_PAYLOAD_CONFLICT';end;
 if not denied then raise exception 'PAYLOAD_BYPASS';end if;
 if erasure_party_reward_fixture.erasure_deliver_deferred_party_reward_candidate(i,'d38e0000-1212-4c33-9abc-000000000262','completion') then raise exception 'FENCED_DELIVERY';end if;
 denied:=false;
 begin perform erasure_party_reward_fixture.create_party_contract_rewards_v16(j,'completion','{"gold":500}');exception when raise_exception then denied:=sqlerrm='ERASURE_REWARD_GATE_REQUIRED';end;
 if not denied or exists(select 1 from erasure_party_reward_fixture.party_contract_reward_entitlements_v16 where instance_id=j) then raise exception 'PARTIAL_FANOUT';end if;
 -- Fixture-only reopening to test retry; candidate provides no reopen operation.
 update private.account_erasure_write_fence_candidate set fenced=false where account_id='d38e0000-1212-4c33-9abc-000000000262';
 delete from erasure_party_reward_fixture.party_contract_member_progress_v16 where instance_id=i and account_id='d38e0000-1212-4c33-9abc-000000000262';
 if not erasure_party_reward_fixture.erasure_deliver_deferred_party_reward_candidate(i,'d38e0000-1212-4c33-9abc-000000000262','completion') or erasure_party_reward_fixture.erasure_deliver_deferred_party_reward_candidate(i,'d38e0000-1212-4c33-9abc-000000000262','completion') then raise exception 'RETRY';end if;
 if (select count(*) from erasure_party_reward_fixture.party_contract_reward_entitlements_v16 where instance_id=i and reward_json='{"gold":500}'::jsonb)<>2 or exists(select 1 from erasure_party_reward_fixture.deferred) then raise exception 'FINAL_ALLOCATIONS';end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) x where has_table_privilege(x,'private.erasure_deferred_party_rewards_candidate','SELECT,INSERT,UPDATE,DELETE') or has_function_privilege(x,'private.erasure_deliver_deferred_party_reward_candidate(uuid,uuid,text)','EXECUTE')) then raise exception 'ACL';end if;
end $test$;
select true as assertions_passed,2 as entitled_players,1 as deferred_then_delivered;
