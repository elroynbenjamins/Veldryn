-- Synthetic, rollback-only contract for Regional Chests v2:
-- earn (first three clears per region per week), purchase, open and their safety checks.
begin;
set local statement_timeout='30s';
do $qa$
declare
 a uuid:=gen_random_uuid();
 c uuid:=gen_random_uuid();
 r uuid;
 i integer;
 snap jsonb;
 bought jsonb;
 opened jsonb;
 replay jsonb;
 balance bigint;
 rev bigint;
 week_start timestamptz:=((date_trunc('week',clock_timestamp() at time zone 'UTC'))::timestamp) at time zone 'UTC';
begin
 insert into auth.users(id,email) values(a,'chest-test-'||a::text||'@example.invalid');
 insert into public.characters(id,account_id,name,class_id) values(c,a,'Chest Tester','IRONWARDEN');
 insert into public.online_game_states(account_id,character_id,revision,state)
 values(a,c,1,jsonb_build_object('version',11,'account',jsonb_build_object('companionEssence',5),
 'character',jsonb_build_object('id',c::text,'gold',100),
 'inventory',jsonb_build_object('capacity',1,'stacks','[]'::jsonb),
 'bank',jsonb_build_object('capacity',3,'stacks',jsonb_build_array(jsonb_build_object('itemId','MOSS_FIBER','quantity',25)))));
 insert into public.expedition_wallets(account_id,expedition_marks) values(a,5000);
 update public.dungeon_shop_settings_v1 set enabled=true where singleton;

 -- Catalogue: chests released, the offers they replace retired.
 if (select count(*) from public.dungeon_shop_catalogue_v1 where grant_kind='regional_chest' and enabled and per_utc_week=3 and item_id<>'dshop_effect_gem_chest')<>3
 then raise exception 'chest offers not released';end if;
 if exists(select 1 from public.dungeon_shop_catalogue_v1 where enabled and item_id in
   ('dshop_moss_fiber_100','dshop_sunstone_ingot_100','dshop_companion_essence','dshop_bondstone'))
 then raise exception 'retired offers still released';end if;
 if (select count(*) from public.regional_chest_reward_table_v2() where region<>'EffectGem')<>25 then raise exception 'reward table size';end if;

 -- No clear yet: nothing earned, and the region gate blocks buying.
 snap:=public.regional_chest_snapshot_server_v2(a);
 if snap#>>'{ledger,Asterfall,earned}'<>'0' or snap->'inventory'<>'{}'::jsonb then raise exception 'empty snapshot: %',snap;end if;
 begin
   perform public.regional_chest_purchase_server_v2(a,'dshop_asterfall_chest','chest-test-buy-000');
   raise exception 'region gate not enforced';
 exception when raise_exception then
   if sqlerrm<>'dungeon_shop_region_locked' then raise;end if;
 end;

 -- Four Asterfall clears this week: only the first three earn a chest.
 for i in 1..4 loop
   insert into public.expedition_runs(expedition_id,tier,content_version,seed_hash,created_by,status) values('EXP_00'||(1+i%2),1,'chest-test','chest-test',a,'completed') returning id into r;
   insert into public.coop_reward_entitlements(run_id,recipient_account_id,entitlement_kind,reward_stage,period_date_key,period_week_key,reward_json,claimed_at)
   values(r,a,'participant','completion',current_date,week_start::date,'{}'::jsonb,week_start+make_interval(mins=>i));
   -- A second reward stage of the same run must not count as another clear.
   insert into public.coop_reward_entitlements(run_id,recipient_account_id,entitlement_kind,reward_stage,period_date_key,period_week_key,reward_json,claimed_at)
   values(r,a,'participant','bonus',current_date,week_start::date,'{}'::jsonb,week_start+make_interval(mins=>i));
 end loop;
 -- Not counted: last week's Sunscar clear, an unclaimed clear, an abandoned run, an echo assist.
 insert into public.expedition_runs(expedition_id,tier,content_version,seed_hash,created_by,status) values('EXP_003',1,'chest-test','chest-test',a,'completed') returning id into r;
 insert into public.coop_reward_entitlements(run_id,recipient_account_id,entitlement_kind,reward_stage,period_date_key,period_week_key,reward_json,claimed_at)
 values(r,a,'participant','completion',current_date,week_start::date,'{}'::jsonb,week_start-interval '1 hour');
 insert into public.expedition_runs(expedition_id,tier,content_version,seed_hash,created_by,status) values('EXP_005',1,'chest-test','chest-test',a,'completed') returning id into r;
 insert into public.coop_reward_entitlements(run_id,recipient_account_id,entitlement_kind,reward_stage,period_date_key,period_week_key,reward_json,claimed_at)
 values(r,a,'participant','completion',current_date,week_start::date,'{}'::jsonb,null);
 insert into public.expedition_runs(expedition_id,tier,content_version,seed_hash,created_by,status) values('EXP_005',1,'chest-test','chest-test',a,'abandoned') returning id into r;
 insert into public.coop_reward_entitlements(run_id,recipient_account_id,entitlement_kind,reward_stage,period_date_key,period_week_key,reward_json,claimed_at)
 values(r,a,'participant','completion',current_date,week_start::date,'{}'::jsonb,week_start+interval '5 minutes');
 insert into public.expedition_runs(expedition_id,tier,content_version,seed_hash,created_by,status) values('EXP_005',1,'chest-test','chest-test',a,'completed') returning id into r;
 insert into public.coop_reward_entitlements(run_id,recipient_account_id,entitlement_kind,reward_stage,period_date_key,period_week_key,reward_json,claimed_at)
 values(r,a,'echo_assistance','completion',current_date,week_start::date,'{}'::jsonb,week_start+interval '6 minutes');

 snap:=public.regional_chest_snapshot_server_v2(a);
 if snap#>>'{ledger,Asterfall,earned}'<>'3' or snap#>>'{inventory,Asterfall}'<>'3'
   or snap#>>'{ledger,Sunscar,earned}'<>'0' or snap#>>'{ledger,Frostmarch,earned}'<>'0'
   or snap->'inventory' ? 'Sunscar' or snap->'inventory' ? 'Frostmarch'
 then raise exception 'earned chests: %',snap;end if;
 snap:=public.regional_chest_snapshot_server_v2(a);
 if snap#>>'{inventory,Asterfall}'<>'3' then raise exception 'reconcile is not idempotent: %',snap;end if;

 -- Purchase: charged once, replay-safe, capped at three per week.
 bought:=public.regional_chest_purchase_server_v2(a,'dshop_asterfall_chest','chest-test-buy-001');
 if bought->>'status'<>'purchased' or bought->>'balance'<>'4700' then raise exception 'purchase: %',bought;end if;
 replay:=public.regional_chest_purchase_server_v2(a,'dshop_asterfall_chest','chest-test-buy-001');
 if replay->>'idempotentReplay'<>'true' or replay->>'balance'<>'4700' then raise exception 'purchase replay: %',replay;end if;
 perform public.regional_chest_purchase_server_v2(a,'dshop_asterfall_chest','chest-test-buy-002');
 perform public.regional_chest_purchase_server_v2(a,'dshop_asterfall_chest','chest-test-buy-003');
 begin
   perform public.regional_chest_purchase_server_v2(a,'dshop_asterfall_chest','chest-test-buy-004');
   raise exception 'weekly purchase cap not enforced';
 exception when raise_exception then
   if sqlerrm<>'dungeon_shop_weekly_limit' then raise;end if;
 end;
 select expedition_marks into balance from public.expedition_wallets where account_id=a;
 if balance<>4100 then raise exception 'marks after three purchases: %',balance;end if;
 snap:=public.regional_chest_snapshot_server_v2(a);
 if snap#>>'{inventory,Asterfall}'<>'6' or snap#>>'{ledger,Asterfall,purchased}'<>'3' then raise exception 'after purchases: %',snap;end if;
 if (public.dungeon_shop_snapshot_server_v1(a)#>>'{purchasesThisUtcWeek,dshop_asterfall_chest}')<>'3'
 then raise exception 'shop snapshot does not see chest purchases';end if;

 -- Open: both rolls settle, the chest is consumed, the revision moves once.
 opened:=public.regional_chest_open_server_v2(a,'Asterfall',
   '[{"kind":"bank","id":"MOSS_FIBER","quantity":60},{"kind":"account_resource","id":"companionEssence","quantity":30}]'::jsonb,
   'chest-test-open-001');
 if opened->>'status'<>'opened' or jsonb_array_length(opened->'rolls')<>2 then raise exception 'open: %',opened;end if;
 select revision into rev from public.online_game_states where account_id=a;
 if rev<>2 then raise exception 'revision after open: %',rev;end if;
 -- Inventory first: the free slot takes it, the Bank stack is left alone.
 if (select (state#>>'{inventory,stacks,0,quantity}')::bigint from public.online_game_states where account_id=a)<>60
   or (select state#>>'{inventory,stacks,0,itemId}' from public.online_game_states where account_id=a)<>'MOSS_FIBER'
   or (select (state#>>'{bank,stacks,0,quantity}')::bigint from public.online_game_states where account_id=a)<>25
 then raise exception 'inventory grant mismatch';end if;
 if (select (state#>>'{account,companionEssence}')::bigint from public.online_game_states where account_id=a)<>35
 then raise exception 'essence grant mismatch';end if;
 replay:=public.regional_chest_open_server_v2(a,'Asterfall','[{"kind":"bank","id":"WOLF_PELT","quantity":30},{"kind":"bank","id":"WOLF_PELT","quantity":30}]'::jsonb,'chest-test-open-001');
 if replay->>'status'<>'already_opened' or replay#>>'{rolls,0,id}'<>'MOSS_FIBER' then raise exception 'open replay: %',replay;end if;
 if (select revision from public.online_game_states where account_id=a)<>2 then raise exception 'replay granted again';end if;
 if (public.regional_chest_snapshot_server_v2(a)#>>'{inventory,Asterfall}')<>'5' then raise exception 'chest not consumed exactly once';end if;

 -- Forged or malformed rolls are rejected before anything is consumed.
 for i in 1..6 loop
   begin
     perform public.regional_chest_open_server_v2(a,'Asterfall',(array[
       '[{"kind":"bank","id":"MOSS_FIBER","quantity":101},{"kind":"bank","id":"MOSS_FIBER","quantity":50}]',
       '[{"kind":"bank","id":"SUNSTONE_INGOT","quantity":30},{"kind":"bank","id":"MOSS_FIBER","quantity":50}]',
       '[{"kind":"bank","id":"MOSS_FIBER","quantity":50}]',
       '[{"kind":"account_resource","id":"MOSS_FIBER","quantity":50},{"kind":"bank","id":"MOSS_FIBER","quantity":50}]',
       '[{"kind":"account_resource","id":"bondstones","quantity":2},{"kind":"bank","id":"MOSS_FIBER","quantity":50}]',
       '[{"kind":"bank","id":"MOSS_FIBER","quantity":"60"},{"kind":"bank","id":"MOSS_FIBER","quantity":50}]'
     ])[i]::jsonb,'chest-test-forged-00'||i);
     raise exception 'forged rolls accepted: case %',i;
   exception when raise_exception then
     if sqlerrm<>'invalid_chest_rolls' then raise;end if;
   end;
 end loop;

 -- Inventory (one slot) is full: new items fall back to the Bank's two free slots, a third does not fit.
 perform public.regional_chest_open_server_v2(a,'Asterfall',
   '[{"kind":"bank","id":"GREENWOOD_LOG","quantity":50},{"kind":"bound_material","id":"TEMPERING_DUST","quantity":5}]'::jsonb,'chest-test-open-002');
 begin
   perform public.regional_chest_open_server_v2(a,'Asterfall',
     '[{"kind":"account_resource","id":"bondstones","quantity":1},{"kind":"bank","id":"WOLF_PELT","quantity":30}]'::jsonb,'chest-test-open-003');
   raise exception 'full bank accepted';
 exception when raise_exception then
   if sqlerrm<>'regional_chest_bank_full' then raise;end if;
 end;
 if (public.regional_chest_snapshot_server_v2(a)#>>'{inventory,Asterfall}')<>'4' then raise exception 'full storage consumed a chest';end if;
 if (select state#>'{account}' ? 'bondstones' from public.online_game_states where account_id=a)
 then raise exception 'full bank still granted part of the chest';end if;
 if (select revision from public.online_game_states where account_id=a)<>3 then raise exception 'failed opens moved the revision';end if;
 if (select jsonb_array_length(state#>'{bank,stacks}') from public.online_game_states where account_id=a)<>3
   or (select jsonb_array_length(state#>'{inventory,stacks}') from public.online_game_states where account_id=a)<>1
 then raise exception 'Bank fallback mismatch';end if;
 -- A full inventory still merges into its existing stack.
 perform public.regional_chest_open_server_v2(a,'Asterfall',
   '[{"kind":"bank","id":"MOSS_FIBER","quantity":50},{"kind":"bank","id":"MOSS_FIBER","quantity":50}]'::jsonb,'chest-test-open-005');
 if (select (state#>>'{inventory,stacks,0,quantity}')::bigint from public.online_game_states where account_id=a)<>160
 then raise exception 'inventory stack merge mismatch';end if;

 -- Dungeon Candy: released, charged once, buff written by the server, one kind at a time.
 if (select count(*) from public.dungeon_shop_catalogue_v1 where grant_kind='timed_consumable' and enabled and per_utc_week=1 and price=200)<>3
 then raise exception 'candy offers not released';end if;
 bought:=public.dungeon_candy_purchase_server_v1(a,'dshop_candy_combat_xp','candy-test-buy-001');
 if bought->>'status'<>'purchased' or bought->>'balance'<>'3900' then raise exception 'candy purchase: %',bought;end if;
 if (select state#>>'{character,activeDungeonCandy,buffTarget}' from public.online_game_states where account_id=a)<>'combat_xp'
   or (select (state#>>'{character,activeDungeonCandy,percent}')::int from public.online_game_states where account_id=a)<>10
   or (select (state#>>'{character,activeDungeonCandy,remainingSeconds}')::int from public.online_game_states where account_id=a)<>18000
   or (select state#>>'{character,gold}' from public.online_game_states where account_id=a)<>'100'
 then raise exception 'candy buff mismatch';end if;
 rev:=(select revision from public.online_game_states where account_id=a);
 replay:=public.dungeon_candy_purchase_server_v1(a,'dshop_candy_combat_xp','candy-test-buy-001');
 if replay->>'idempotentReplay'<>'true' or (select revision from public.online_game_states where account_id=a)<>rev
 then raise exception 'candy replay: %',replay;end if;
 begin
   perform public.dungeon_candy_purchase_server_v1(a,'dshop_candy_combat_xp','candy-test-buy-002');
   raise exception 'candy weekly cap not enforced';
 exception when raise_exception then
   if sqlerrm<>'dungeon_shop_weekly_limit' then raise;end if;
 end;
 begin
   perform public.dungeon_candy_purchase_server_v1(a,'dshop_candy_skill_xp','candy-test-buy-003');
   raise exception 'second candy replaced the active one';
 exception when raise_exception then
   if sqlerrm<>'dungeon_candy_already_active' then raise;end if;
 end;
 -- Once the first has run out, another kind can be bought.
 update public.online_game_states set state=jsonb_set(state,'{character,activeDungeonCandy,lastUpdatedAtMs}','0'::jsonb) where account_id=a;
 perform public.dungeon_candy_purchase_server_v1(a,'dshop_candy_skill_xp','candy-test-buy-004');
 if (select state#>>'{character,activeDungeonCandy,buffTarget}' from public.online_game_states where account_id=a)<>'skill_xp'
 then raise exception 'expired candy not replaced';end if;
 select expedition_marks into balance from public.expedition_wallets where account_id=a;
 if balance<>3700 then raise exception 'marks after candy: %',balance;end if;
 begin
   perform public.dungeon_candy_purchase_server_v1(a,'dshop_asterfall_chest','candy-test-buy-005');
   raise exception 'candy function sold a chest';
 exception when raise_exception then
   if sqlerrm<>'invalid_dungeon_shop_request' then raise;end if;
 end;
 if has_function_privilege('authenticated','public.dungeon_candy_purchase_server_v1(uuid,text,text)','execute')
 then raise exception 'public candy RPC exposure';end if;

 -- No chest of that region: nothing happens.
 begin
   perform public.regional_chest_open_server_v2(a,'Sunscar',
     '[{"kind":"account_resource","id":"bondstones","quantity":1},{"kind":"account_resource","id":"bondstones","quantity":2}]'::jsonb,'chest-test-open-004');
   raise exception 'opened a chest that is not owned';
 exception when raise_exception then
   if sqlerrm<>'no_chest_available' then raise;end if;
 end;
 if (select state#>'{account}' ? 'bondstones' from public.online_game_states where account_id=a)
 then raise exception 'unowned chest granted rewards';end if;

 -- Effect Gem Chest: shop-only, one uniformly chosen Grade I gem.
 if (select count(distinct reward_id) from public.regional_chest_reward_table_v2() where region='EffectGem' and kind='bank' and min_qty=1 and max_qty=1 and reward_id ~ '^gem:effect2_[a-z_]+:g1)<>14
 then raise exception 'effect gem reward table mismatch';end if;
 -- The native chest is release-gated; enable only in this rolled-back fixture.
 update public.dungeon_shop_catalogue_v1 set enabled=false where item_id='dshop_effect_gem_chest';
 begin
   perform public.regional_chest_purchase_server_v2(a,'dshop_effect_gem_chest','gem-chest-locked-001');
   raise exception 'native chest release fence bypassed';
 exception when raise_exception then if sqlerrm<>'dungeon_shop_offer_unreleased' then raise;end if;end;
 update public.dungeon_shop_catalogue_v1 set enabled=true where item_id='dshop_effect_gem_chest';
 bought:=public.regional_chest_purchase_server_v2(a,'dshop_effect_gem_chest','gem-chest-buy-001');
 if bought->>'balance'<>'2700' then raise exception 'effect gem price mismatch';end if;
 replay:=public.regional_chest_purchase_server_v2(a,'dshop_effect_gem_chest','gem-chest-buy-001');
 if replay->>'idempotentReplay'<>'true' then raise exception 'effect gem purchase replay';end if;
 snap:=public.regional_chest_snapshot_server_v3(a);
 if snap#>>'{inventory,EffectGem}'<>'1' or snap#>>'{ledger,EffectGem,earned}'<>'0' or snap#>>'{ledger,EffectGem,purchased}'<>'1'
 then raise exception 'effect gem snapshot mismatch';end if;
 if public.regional_chest_snapshot_server_v2(a)->'inventory' ? 'EffectGem' then raise exception 'legacy snapshot incompatibility';end if;
 begin
   perform public.regional_chest_open_server_v2(a,'EffectGem','[{"kind":"bank","id":"gem:stat_might:g1","quantity":1}]','gem-chest-forged-001');
   raise exception 'stat gem accepted';
 exception when raise_exception then if sqlerrm<>'invalid_chest_rolls' then raise;end if;end;
 begin
   perform public.regional_chest_open_server_v2(a,'EffectGem','[{"kind":"bank","id":"gem:effect2_momentum:g2","quantity":1}]','gem-chest-forged-002');
   raise exception 'higher grade accepted';
 exception when raise_exception then if sqlerrm<>'invalid_chest_rolls' then raise;end if;end;
 begin
   perform public.regional_chest_open_server_v2(a,'EffectGem','[{"kind":"bank","id":"gem:effect_momentum:g1","quantity":1}]','gem-chest-legacy-001');
   raise exception 'legacy gem accepted';
 exception when raise_exception then if sqlerrm<>'invalid_chest_rolls' then raise;end if;end;
 begin
   perform public.regional_chest_open_server_v2(a,'EffectGem','[{"kind":"bank","id":"gem:effect2_momentum:g1","quantity":1}]','gem-chest-full-001');
   raise exception 'full storage accepted';
 exception when raise_exception then if sqlerrm<>'regional_chest_bank_full' then raise;end if;end;
 if public.regional_chest_snapshot_server_v3(a)#>>'{inventory,EffectGem}'<>'1' then raise exception 'failed open consumed chest';end if;
 update public.online_game_states set state=jsonb_set(state,'{inventory,capacity}','2'::jsonb) where account_id=a;
 opened:=public.regional_chest_open_server_v2(a,'EffectGem','[{"kind":"bank","id":"gem:effect2_momentum:g1","quantity":1}]','gem-chest-open-001');
 if opened->>'status'<>'opened' or opened#>>'{rolls,0,id}'<>'gem:effect2_momentum:g1' then raise exception 'effect gem open mismatch';end if;
 if (select state#>>'{inventory,stacks,1,itemId}' from public.online_game_states where account_id=a)<>'gem:effect2_momentum:g1' then raise exception 'gem not in inventory';end if;
 rev:=(select revision from public.online_game_states where account_id=a);
 replay:=public.regional_chest_open_server_v2(a,'EffectGem','[{"kind":"bank","id":"gem:effect2_execution:g1","quantity":1}]','gem-chest-open-001');
 if replay->>'status'<>'already_opened' or replay#>>'{rolls,0,id}'<>'gem:effect2_momentum:g1' or (select revision from public.online_game_states where account_id=a)<>rev
 then raise exception 'effect gem open replay mismatch';end if;
 perform public.regional_chest_purchase_server_v2(a,'dshop_effect_gem_chest','gem-chest-buy-002');
 perform public.regional_chest_purchase_server_v2(a,'dshop_effect_gem_chest','gem-chest-buy-003');
 begin
   perform public.regional_chest_purchase_server_v2(a,'dshop_effect_gem_chest','gem-chest-buy-004');
   raise exception 'effect gem weekly cap not enforced';
 exception when raise_exception then if sqlerrm<>'dungeon_shop_weekly_limit' then raise;end if;end;
 if (select expedition_marks from public.expedition_wallets where account_id=a)<>700 then raise exception 'effect gem wallet mismatch';end if;
 if has_function_privilege('authenticated','public.regional_chest_snapshot_server_v3(uuid)','execute') or has_function_privilege('anon','public.regional_chest_snapshot_server_v3(uuid)','execute') then raise exception 'public v3 snapshot exposure';end if;

 if has_function_privilege('authenticated','public.regional_chest_open_server_v2(uuid,text,jsonb,text)','execute')
   or has_function_privilege('anon','public.regional_chest_purchase_server_v2(uuid,text,text)','execute')
   or has_function_privilege('authenticated','public.regional_chest_snapshot_server_v2(uuid)','execute')
   or has_table_privilege('authenticated','public.regional_chest_inventory_v2','select')
 then raise exception 'public chest RPC or table exposure';end if;
end $qa$;
select 'PASS: Regional Chests v2 earn cap, purchase, open settlement, replay, forged rolls, full Bank and permissions' as result;
rollback;
)<>14
 then raise exception 'effect gem reward table mismatch';end if;
 bought:=public.regional_chest_purchase_server_v2(a,'dshop_effect_gem_chest','gem-chest-buy-001');
 if bought->>'balance'<>'2700' then raise exception 'effect gem price mismatch';end if;
 replay:=public.regional_chest_purchase_server_v2(a,'dshop_effect_gem_chest','gem-chest-buy-001');
 if replay->>'idempotentReplay'<>'true' then raise exception 'effect gem purchase replay';end if;
 snap:=public.regional_chest_snapshot_server_v3(a);
 if snap#>>'{inventory,EffectGem}'<>'1' or snap#>>'{ledger,EffectGem,earned}'<>'0' or snap#>>'{ledger,EffectGem,purchased}'<>'1'
 then raise exception 'effect gem snapshot mismatch';end if;
 if public.regional_chest_snapshot_server_v2(a)->'inventory' ? 'EffectGem' then raise exception 'legacy snapshot incompatibility';end if;
 begin
   perform public.regional_chest_open_server_v2(a,'EffectGem','[{"kind":"bank","id":"gem:stat_might:g1","quantity":1}]','gem-chest-forged-001');
   raise exception 'stat gem accepted';
 exception when raise_exception then if sqlerrm<>'invalid_chest_rolls' then raise;end if;end;
 begin
   perform public.regional_chest_open_server_v2(a,'EffectGem','[{"kind":"bank","id":"gem:effect2_momentum:g2","quantity":1}]','gem-chest-forged-002');
   raise exception 'higher grade accepted';
 exception when raise_exception then if sqlerrm<>'invalid_chest_rolls' then raise;end if;end;
 begin
   perform public.regional_chest_open_server_v2(a,'EffectGem','[{"kind":"bank","id":"gem:effect2_momentum:g1","quantity":1}]','gem-chest-full-001');
   raise exception 'full storage accepted';
 exception when raise_exception then if sqlerrm<>'regional_chest_bank_full' then raise;end if;end;
 if public.regional_chest_snapshot_server_v3(a)#>>'{inventory,EffectGem}'<>'1' then raise exception 'failed open consumed chest';end if;
 update public.online_game_states set state=jsonb_set(state,'{inventory,capacity}','2'::jsonb) where account_id=a;
 opened:=public.regional_chest_open_server_v2(a,'EffectGem','[{"kind":"bank","id":"gem:effect2_momentum:g1","quantity":1}]','gem-chest-open-001');
 if opened->>'status'<>'opened' or opened#>>'{rolls,0,id}'<>'gem:effect2_momentum:g1' then raise exception 'effect gem open mismatch';end if;
 if (select state#>>'{inventory,stacks,1,itemId}' from public.online_game_states where account_id=a)<>'gem:effect2_momentum:g1' then raise exception 'gem not in inventory';end if;
 rev:=(select revision from public.online_game_states where account_id=a);
 replay:=public.regional_chest_open_server_v2(a,'EffectGem','[{"kind":"bank","id":"gem:effect2_execution:g1","quantity":1}]','gem-chest-open-001');
 if replay->>'status'<>'already_opened' or replay#>>'{rolls,0,id}'<>'gem:effect2_momentum:g1' or (select revision from public.online_game_states where account_id=a)<>rev
 then raise exception 'effect gem open replay mismatch';end if;
 perform public.regional_chest_purchase_server_v2(a,'dshop_effect_gem_chest','gem-chest-buy-002');
 perform public.regional_chest_purchase_server_v2(a,'dshop_effect_gem_chest','gem-chest-buy-003');
 begin
   perform public.regional_chest_purchase_server_v2(a,'dshop_effect_gem_chest','gem-chest-buy-004');
   raise exception 'effect gem weekly cap not enforced';
 exception when raise_exception then if sqlerrm<>'dungeon_shop_weekly_limit' then raise;end if;end;
 if (select expedition_marks from public.expedition_wallets where account_id=a)<>700 then raise exception 'effect gem wallet mismatch';end if;
 if has_function_privilege('authenticated','public.regional_chest_snapshot_server_v3(uuid)','execute') or has_function_privilege('anon','public.regional_chest_snapshot_server_v3(uuid)','execute') then raise exception 'public v3 snapshot exposure';end if;

 if has_function_privilege('authenticated','public.regional_chest_open_server_v2(uuid,text,jsonb,text)','execute')
   or has_function_privilege('anon','public.regional_chest_purchase_server_v2(uuid,text,text)','execute')
   or has_function_privilege('authenticated','public.regional_chest_snapshot_server_v2(uuid)','execute')
   or has_table_privilege('authenticated','public.regional_chest_inventory_v2','select')
 then raise exception 'public chest RPC or table exposure';end if;
end $qa$;
select 'PASS: Regional Chests v2 earn cap, purchase, open settlement, replay, forged rolls, full Bank and permissions' as result;
rollback;
