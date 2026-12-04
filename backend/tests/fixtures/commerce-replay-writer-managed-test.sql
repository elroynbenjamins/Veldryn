-- Managed rollback-only rehearsal body; not a standalone migration.
do $test$
declare a uuid:='d38e0000-1212-4c33-9abc-000000000071'; b uuid:='d38e0000-1212-4c33-9abc-000000000072'; sess uuid:='d38e0000-1212-4c33-9abc-000000000073'; token uuid:=gen_random_uuid(); token_b uuid:=gen_random_uuid(); result jsonb; denied boolean:=false; n bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint; g text:='synthetic-replay-google-20261203-071'; l text:='synthetic-replay-google-20261203-072';
begin
 insert into auth.users(id,is_anonymous) values(a,false),(b,false);
 insert into auth.sessions(id,user_id,not_after) values(sess,a,null);
 insert into private.account_erasure_write_fence_candidate(account_id) values(a),(b);
 insert into private.account_erasure_serial_gate_candidate(account_id) values(a),(b);
 insert into private.apple_account_bindings_candidate(account_id,app_account_token) values(a,token),(b,token_b);
 begin perform public.google_play_record_purchase_v1(a,g,'vip','in-app','PURCHASED',true);exception when raise_exception then denied:=sqlerrm='COMMERCE_REPLAY_KEY_UNAVAILABLE';end;
 if not denied then raise exception 'MISSING_KEY_BYPASS';end if;
 insert into private.commerce_replay_key_candidate(key_material) values(decode(repeat('a1',32),'hex'));
 perform public.google_play_record_purchase_v1(a,g,'vip','in-app','PURCHASED',true);
 perform public.google_play_record_purchase_v1(a,g,'vip','in-app','PURCHASED',true);
 denied:=false;begin perform public.google_play_record_purchase_v1(a,l,'vip','in-app','PURCHASED',true,p_linked_purchase_token=>'unknown-synthetic-link');exception when raise_exception then denied:=sqlerrm='COMMERCE_LINK_UNAVAILABLE';end;
 if not denied then raise exception 'UNKNOWN_LINK_BYPASS';end if;
 perform public.google_play_record_purchase_v1(a,l,'vip','in-app','PURCHASED',true,p_linked_purchase_token=>g);
 result:=private.apple_commit_permanent_settlement_candidate(a,sess,token,'Sandbox','vipplus','8701','8701',n-10000,n-5000,null);
 if result->>'disposition' is distinct from 'delivered' then raise exception 'APPLE_DELIVERY';end if;
 if (select count(*) from private.commerce_replay_registry_candidate where account_id=a)<>4 then raise exception 'REGISTRY_COUNT';end if;
 begin
 perform public.google_play_record_purchase_v1(a,'synthetic-rollback-only','vip','in-app','PURCHASED',true);
 raise exception 'FORCE_TEST_ROLLBACK';
 exception when raise_exception then if sqlerrm<>'FORCE_TEST_ROLLBACK' then raise;end if;end;
 if exists(select 1 from private.commerce_replay_registry_candidate where identity_digest=private.commerce_identity_digest_candidate('google_play','purchase_token','synthetic-rollback-only')) or exists(select 1 from private.google_play_purchases_v1 where purchase_token='synthetic-rollback-only') then raise exception 'ATOMICITY_FAILED';end if;
 update private.account_erasure_write_fence_candidate set fenced=true where account_id=a;
 delete from auth.sessions where id=sess and user_id=a;
 if private.commerce_retire_identities_candidate(a)<>4 then raise exception 'RETIRE_COUNT';end if;
 -- Simulate approved removal only of synthetic historical rows.
 delete from private.google_play_purchases_v1 where account_id=a;
 delete from private.apple_transactions_candidate where account_id=a;
 delete from private.apple_original_chains_candidate where account_id=a;
 denied:=false;begin perform public.google_play_record_purchase_v1(b,g,'vip','in-app','PURCHASED',true);exception when raise_exception then denied:=sqlerrm='COMMERCE_IDENTITY_UNAVAILABLE';end;
 if not denied then raise exception 'RETIRED_GOOGLE_REPLAY';end if;
 denied:=false;begin perform private.apple_record_verified_fact_candidate(b,token_b,'Sandbox','vipplus','8702','8701',n-10000,n-5000,null,null);exception when raise_exception then denied:=sqlerrm='COMMERCE_IDENTITY_UNAVAILABLE';end;
 if not denied then raise exception 'RETIRED_APPLE_CHAIN_REPLAY';end if;
 if exists(select 1 from private.apple_original_chains_candidate where account_id=b) or exists(select 1 from private.google_play_purchases_v1 where account_id=b) then raise exception 'FAILED_CLAIM_LEFT_ROW';end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) r where has_table_privilege(r,'private.commerce_replay_key_candidate','SELECT') or has_function_privilege(r,'private.commerce_identity_digest_candidate(text,text,text)','EXECUTE') or has_function_privilege(r,'private.commerce_replay_guard_row_candidate()','EXECUTE')) then raise exception 'KEY_OR_TRIGGER_EXPOSED';end if;
end $test$;
select true as assertions_passed,count(*) filter(where retired_at is not null) as retired_identities from private.commerce_replay_registry_candidate;
