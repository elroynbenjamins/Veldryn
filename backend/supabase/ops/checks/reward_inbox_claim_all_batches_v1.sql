-- A made-up player with 1,200 dungeon help rewards claims them all as the app does. Everything is rolled back by the caller.
do $check$
declare player uuid:=gen_random_uuid();hero uuid:=gen_random_uuid();runs uuid[];answer jsonb;started timestamptz;before_revision bigint;
begin
 insert into auth.users(id,email) values(player,'inbox-check-'||player||'@example.invalid');
 insert into public.characters(id,account_id,name,class_id) values(hero,player,'Inboxcheck','WAYFINDER');
 insert into public.character_wallets(character_id,gold) values(hero,10) on conflict(character_id) do update set gold=10;
 insert into public.online_game_states(account_id,character_id,revision,state) values(player,hero,1,jsonb_build_object('version',11,
  'character',jsonb_build_object('id',hero,'name','Inboxcheck','classId','WAYFINDER','gold',10,'xp',0),
  'inventory','{"capacity":30,"stacks":[]}'::jsonb,'bank','{"capacity":50,"stacks":[]}'::jsonb,'overflow','{"stacks":[],"expiresAtMs":null}'::jsonb,
  'activity',null,'currentRegionId','STARFALL','account','{}'::jsonb,'otherCharacters','[]'::jsonb))
  on conflict(account_id) do update set character_id=excluded.character_id,state=excluded.state;
 with made as (insert into public.expedition_runs(expedition_id,tier,content_version,seed_hash,created_by,coop_mode,phase,gem_reward_version)
  select 'EXP_001',1,'check','check-'||i,player,'qmode','completed',case when public.native_gem_reward_reservations_released_v2() then 2 else 1 end from generate_series(1,1200) i returning id) select array_agg(id) into runs from made;
 insert into public.coop_reward_entitlements(run_id,recipient_account_id,character_id,entitlement_kind,reward_stage,period_date_key,period_week_key,reward_json)
  select id,player,hero,'echo_assistance','final',current_date,date_trunc('week',current_date)::date,jsonb_build_object('marks',case when n<=1000 then 7 else 0 end)
  from unnest(runs) with ordinality as r(id,n);
 perform set_config('request.jwt.claim.sub',player::text,true),set_config('request.jwt.claims',jsonb_build_object('sub',player,'role','authenticated')::text,true);
 if auth.uid() is distinct from player then raise exception 'CHECK: not signed in';end if;
 answer:=public.reward_inbox_state_v1();
 if (answer->>'pendingCount')::integer<>1000 then raise exception 'CHECK: % listed instead of 1000',answer->>'pendingCount';end if;
 select revision into before_revision from public.online_game_states where account_id=player;
 started:=clock_timestamp();answer:=public.reward_inbox_claim_all_v1();
 if clock_timestamp()-started>interval '4 seconds' then raise exception 'CHECK: took %',clock_timestamp()-started;end if;
 if answer<>'{"claimed":1000,"blocked":0}'::jsonb then raise exception 'CHECK: answered %',answer;end if;
 if (select expedition_marks from public.expedition_wallets where account_id=player) is distinct from 7000 then raise exception 'CHECK: wrong Marks';end if;
 if (select sum(amount) from public.expedition_currency_ledger where account_id=player) is distinct from 7000 then raise exception 'CHECK: wrong ledger';end if;
 if (select revision from public.online_game_states where account_id=player)<>before_revision then raise exception 'CHECK: the save was written';end if;
 answer:=public.reward_inbox_claim_all_v1();
 if answer<>'{"claimed":0,"blocked":0}'::jsonb then raise exception 'CHECK: second time answered %',answer;end if;
 if has_function_privilege('anon','public.reward_inbox_claim_all_v1()','execute') or not has_function_privilege('authenticated','public.reward_inbox_claim_all_v1()','execute')
  or has_function_privilege('authenticated','private.reward_inbox_sync_v1(uuid)','execute') then raise exception 'CHECK: rights are wrong';end if;
end $check$;
