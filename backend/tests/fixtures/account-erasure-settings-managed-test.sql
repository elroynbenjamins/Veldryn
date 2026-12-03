-- Managed rollback-only. Uses synthetic accounts, settings and prior proofs.
do $test$
declare a uuid:='d38e0000-1212-4c33-9abc-000000000131'; b uuid:='d38e0000-1212-4c33-9abc-000000000132'; s uuid:='d38e0000-1212-4c33-9abc-000000000133';
 r uuid:=gen_random_uuid(); t uuid:=gen_random_uuid(); j jsonb; denied boolean:=false; i integer;
begin
 if exists(select 1 from auth.users where id in(a,b)) or exists(select 1 from public.account_settings where account_id in(a,b)) or exists(select 1 from public.device_settings where account_id in(a,b)) then raise exception 'TEST_COLLISION';end if;
 insert into auth.users(id,is_anonymous) values(a,false),(b,false);
 insert into auth.sessions(id,user_id,not_after) values(s,a,null);
 insert into private.account_erasure_serial_gate_candidate(account_id) values(a),(b);
 insert into private.account_erasure_write_fence_candidate(account_id,fenced) values(a,false),(b,false);
 insert into public.account_settings(account_id,settings) values(a,'{"synthetic":1}'),(b,'{"synthetic":2}');
 insert into public.device_settings(account_id,device_install_id) values(a,'synthetic-a1'),(a,'synthetic-a2'),(b,'synthetic-b1');
 insert into private.account_erasure_jobs_candidate(account_id,request_id,approval_id,step_index,revision,state,lease_token,lease_until)
 values(a,r,gen_random_uuid(),4,9,'leased',t,clock_timestamp()+interval '60 seconds');
 begin perform private.erasure_remove_settings_candidate(a,r,9,t);exception when raise_exception then denied:=sqlerrm='ERASURE_FENCE_REQUIRED';end;
 if not denied then raise exception 'FENCE_BYPASS';end if;
 update private.account_erasure_write_fence_candidate set fenced=true where account_id=a;
 denied:=false;begin perform private.erasure_remove_settings_candidate(a,r,8,t);exception when raise_exception then denied:=sqlerrm='STALE_ERASURE_LEASE';end;
 if not denied then raise exception 'LEASE_BYPASS';end if;
 denied:=false;begin perform private.erasure_remove_settings_candidate(a,r,9,t);exception when raise_exception then denied:=sqlerrm='SESSIONS_STILL_PRESENT';end;
 if not denied then raise exception 'SESSION_BYPASS';end if;
 delete from auth.sessions where id=s and user_id=a;
 denied:=false;begin perform private.erasure_remove_settings_candidate(a,r,9,t);exception when raise_exception then denied:=sqlerrm='ERASURE_PRIOR_PROOF_REQUIRED';end;
 if not denied then raise exception 'PROOF_BYPASS';end if;
 for i in 0..3 loop
 insert into private.account_erasure_evidence_candidate(account_id,request_id,revision,step_index,decision,evidence_id) values(a,r,i,i,'verified',gen_random_uuid());
 end loop;
 -- Schema drift must abort without deleting either settings table.
 denied:=false;
 begin alter table public.device_settings add column synthetic_drift integer;
 perform private.erasure_remove_settings_candidate(a,r,9,t);
 exception when raise_exception then denied:=sqlerrm='ERASURE_SETTINGS_SCHEMA_DRIFT';end;
 if not denied or (select count(*) from public.account_settings where account_id=a)<>1 or (select count(*) from public.device_settings where account_id=a)<>2 then raise exception 'DRIFT_BYPASS';end if;
 j:=private.erasure_remove_settings_candidate(a,r,9,t);
 if j->>'accountSettingsRemoved'<>'1' or j->>'deviceSettingsRemoved'<>'2' then raise exception 'SETTINGS_COUNT';end if;
 j:=private.erasure_remove_settings_candidate(a,r,9,t);
 if j->>'accountSettingsRemoved'<>'0' or j->>'deviceSettingsRemoved'<>'0' then raise exception 'REPLAY';end if;
 if not exists(select 1 from public.account_settings where account_id=b and settings='{"synthetic":2}'::jsonb) or not exists(select 1 from public.device_settings where account_id=b and device_install_id='synthetic-b1') then raise exception 'OTHER_ACCOUNT_CHANGED';end if;
 if not exists(select 1 from private.account_erasure_jobs_candidate where account_id=a and step_index=4 and state='leased' and revision=9) then raise exception 'PREMATURE_ADVANCE';end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,'private.erasure_remove_settings_candidate(uuid,uuid,bigint,uuid)','EXECUTE')) then raise exception 'SETTINGS_ACL';end if;
end $test$;
select true as assertions_passed;
