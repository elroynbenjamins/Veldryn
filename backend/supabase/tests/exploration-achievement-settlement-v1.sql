-- Disposable/staging rollback transaction only; install candidate in same transaction, rollback afterwards.
do $test$
declare a uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); r jsonb; replay jsonb; st jsonb; rev bigint; wallet bigint; projected bigint; 
begin
 insert into auth.users(id,aud,role,created_at,updated_at) values(a,'authenticated','authenticated',now(),now());
 insert into public.characters(id,account_id,name,class_id,level,gold) values(c,a,'Scouting QA','BASTION',10,100);
 insert into public.character_wallets(character_id,gold) values(c,100) on conflict(character_id) do update set gold=100;
 insert into public.online_game_states(account_id,character_id,state,revision) values(a,c,jsonb_build_object('character',jsonb_build_object('id',c,'gold',100),'account','{}'::jsonb),0) on conflict(account_id) do update set character_id=excluded.character_id,state=excluded.state,revision=0;
 insert into public.account_exploration_v1(account_id,xp,level,retained_slots,source_character_ids,migrated_at,credited_discovery_ids) values(a,0,1,1,array[c],now(),array['SCOUT_GREENFIELDS','SCOUT_SILVERBROOK','SCOUT_IRONWOOD','SCOUT_OLD_MINES','SCOUT_KINGS_ROAD']);
 set local role service_role;
 begin perform public.achievement_claim_server_v1(a,'exploration2_asterfall_cartographer','scoutqa_locked',now());raise exception 'unexpected release';exception when raise_exception then if sqlerrm<>'SCOUTING_2_NOT_RELEASED' then raise;end if;end;
 reset role;
 update public.scouting_runtime_config_v1 set released=true where singleton;
 set local role service_role;
 begin perform public.achievement_claim_server_v1(a,'exploration2_sunscar_cartographer','scoutqa_early',now());raise exception 'incomplete allowed';exception when raise_exception then if sqlerrm<>'ACHIEVEMENT_INCOMPLETE' then raise;end if;end;
 r:=public.achievement_claim_server_v1(a,'exploration2_asterfall_cartographer','scoutqa_claim',now());
 if r#>>'{payout,gold}' is distinct from '500' or r->>'creditedCharacterId' is distinct from c::text or r->>'idempotentReplay' is distinct from 'false' then raise exception 'reward mismatch';end if;
 replay:=public.achievement_claim_server_v1(a,'exploration2_asterfall_cartographer','scoutqa_claim',now());
 if replay is distinct from (r||'{"idempotentReplay":true}'::jsonb) then raise exception 'replay mismatch';end if;
 begin perform public.achievement_claim_server_v1(a,'exploration2_asterfall_cartographer','scoutqa_again',now());raise exception 'duplicate reward';exception when raise_exception then if sqlerrm<>'ACHIEVEMENT_ALREADY_CLAIMED' then raise;end if;end;
 begin perform public.achievement_claim_server_v1(a,'exploration2_sunscar_cartographer','scoutqa_claim',now());raise exception 'conflicting request';exception when raise_exception then if sqlerrm<>'ACHIEVEMENT_NONCE_CONFLICT' then raise;end if;end;
 reset role;
 select state,revision into st,rev from public.online_game_states where account_id=a;
 select cw.gold into wallet from public.character_wallets cw where cw.character_id=c;
 select ch.gold into projected from public.characters ch where ch.id=c;
 if st#>>'{character,gold}' is distinct from '600' or not(coalesce(st#>'{account,unlockedTitleIds}','[]'::jsonb) ? 'asterfall_trailblazer') or rev<>1 or wallet<>600 or projected<>600 then raise exception 'persisted reward mismatch';end if;
 if (select count(*) from public.achievement_claims where account_id=a)<>1 then raise exception 'claim count mismatch';end if;
 if has_function_privilege('authenticated','public.achievement_claim_server_v1(uuid,text,text,timestamptz)','EXECUTE') or has_function_privilege('anon','public.achievement_claim_server_v1(uuid,text,text,timestamptz)','EXECUTE') then raise exception 'client exposure';end if;
end $test$;
