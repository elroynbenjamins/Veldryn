const assert=require('node:assert/strict');
const {readFileSync,mkdtempSync,rmSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {PGlite}=require('@electric-sql/pglite');
const {reserveSaveProcessing,settleSaveProcessing,beginSaveGather,claimSaveGather,reviewSaveCharacterSwitchQA,SAVE_GATHERING_RELEASED,SAVE_PROCESSING_RELEASED}=require('../.equipment-v2-foundation-build/backend/src/server/equipment/equipment-crafting-v2-training-save-sql.js');
const {professionTotalXpForLevelV2}=require('../.equipment-v2-foundation-build/backend/src/server/progression/v2/character-progression.js');
const dir=mkdtempSync(join(tmpdir(),'eq2-save-processing-'));
const p={accountId:'account',characterId:'hero'},recipeId='SMELT_EQ2_GLASSBOUND_ALLOY_BAR',skill=professionTotalXpForLevelV2(34);
const state={character:{id:'hero',gold:1000,equipment:{weapon:'copy-01'}},inventory:{capacity:4,stacks:[{itemId:'SUNSTONE_ORE',quantity:1},{itemId:'EQ2_GLASSBOUND_DUST',quantity:4},{itemId:'SUNSTONE_ORE',quantity:1,instanceId:'physical-copy'}]},bank:{capacity:4,gold:9999,stacks:[{itemId:'SUNSTONE_ORE',quantity:5},{itemId:'EQ2_GLASSBOUND_DUST',quantity:3}]},overflow:{stacks:[{itemId:'EQ2_GLASSBOUND_DUST',quantity:500}]},activity:null,otherCharacters:[{character:{id:'alt',gold:33},inventory:{stacks:[]}}],account:{premiumCurrencyBalance:120,entitlements:{vip:true},craftedGearInstances:[{id:'copy-01',quality:0}],equipmentCraftingQueue:[{id:'old-forge-job'}]},unknownField:{keep:true}};
async function main(){
 let db=new PGlite(dir);
 const sql=(q,a)=>db.query(q,a),read=async()=>({save:(await sql("select state,revision::text from eq2_save_qa.saves where account_id='account'")).rows[0],wallet:(await sql("select gold::text,smithing_xp::text,tailoring_xp::text,overall_xp::text from eq2_save_qa.wallets where character_id='hero'")).rows[0]});
 const start=(id='job-one',revision=7,batches=2,now=1000)=>reserveSaveProcessing(db,p,{requestId:id,recipeId,batches,expectedRevision:revision},now);
 const settle=(kind='cancel',revision=8,now=129000,id='job-one')=>settleSaveProcessing(db,p,id,kind,revision,now);
 try{
  assert.equal(SAVE_PROCESSING_RELEASED,false);
  await db.exec(readFileSync(join(__dirname,'fixtures/eq2-save-processing/disposable-ledger.sql'),'utf8'));
  await db.exec("insert into eq2_save_qa.accounts values('account'),('foreign');insert into eq2_save_qa.characters values('hero','account'),('alt','account'),('other','foreign')");
  await sql("insert into eq2_save_qa.saves values('account','hero',7,$1::jsonb)",[JSON.stringify(state)]);
  await sql("insert into eq2_save_qa.wallets(character_id,gold,smithing_xp,tailoring_xp,overall_xp) values('hero',1000,$1,20,30)",[skill]);
  const original=await read();
  // Switch preflight is read-only and requires complete relational ownership.
  const switchReview=(revision=7,target='alt')=>db.transaction(tx=>reviewSaveCharacterSwitchQA(tx,p,target,revision));
  const idleRoster=structuredClone(state);idleRoster.otherCharacters[0].activity=null;
  await sql("update eq2_save_qa.saves set state=$1::jsonb where account_id='account'",[JSON.stringify(idleRoster)]);
  const idleBefore=await read();
  const idle=await switchReview();
  assert.equal(idle.activityDrained,true);assert.equal(idle.authorizesSwitch,false);assert.equal(idle.releaseEnabled,false);
  assert.deepEqual(await read(),idleBefore);
  await assert.rejects(()=>switchReview(6),/stale_revision/);
  await assert.rejects(()=>switchReview(7,'other'),/foreign_switch_target/);
  await assert.rejects(()=>switchReview(7,'hero'),/invalid_switch_request/);
  const busyRoster=structuredClone(idleRoster);
  busyRoster.activity={kind:'combat'};
  busyRoster.otherCharacters[0].activity={kind:'faith'};
  busyRoster.otherCharacters[0].character.activityQueue=[{kind:'exploration',targetId:'existing-route'}];
  await sql("update eq2_save_qa.saves set state=$1::jsonb where account_id='account'",[JSON.stringify(busyRoster)]);
  const busyBefore=await read(),busy=await switchReview();
  assert.equal(busy.activityDrained,false);
  assert.deepEqual(busy.blockers.map(b=>[b.characterId,b.reason]),[['alt','legacy_activity_not_drained'],['alt','legacy_queue_not_drained'],['hero','legacy_activity_not_drained']]);
  assert.deepEqual(await read(),busyBefore);
  const duplicate=structuredClone(idleRoster);duplicate.otherCharacters.push(duplicate.otherCharacters[0]);
  await sql("update eq2_save_qa.saves set state=$1::jsonb where account_id='account'",[JSON.stringify(duplicate)]);
  await assert.rejects(()=>switchReview(),/invalid_switch_roster/);
  await sql("update eq2_save_qa.saves set state=$1::jsonb where account_id='account'",[JSON.stringify(idleRoster)]);
  await sql("insert into eq2_save_qa.activity_queues values('hero',$1::jsonb),('alt',$2::jsonb)",[JSON.stringify({active:{entry:{id:'outgoing'}},pending:[]}),JSON.stringify({active:null,pending:[{id:'incoming'}]})]);
  const queued=await switchReview();
  assert.deepEqual(queued.blockers.map(b=>[b.characterId,b.reason]),[['alt','pending_entries'],['hero','active_child']]);
  await sql("delete from eq2_save_qa.activity_queues where character_id in ('hero','alt')");
  await sql("insert into eq2_save_qa.jobs(account_id,character_id,request_id,job) values('account','hero','switch-held','{}')");
  assert.deepEqual((await switchReview()).blockers,[{characterId:'hero',lane:'processing',reason:'settlement_required'}]);
  await sql("delete from eq2_save_qa.jobs where request_id='switch-held'");
  assert.equal((await switchReview()).activityDrained,true);
  await sql("update eq2_save_qa.saves set state=$1::jsonb where account_id='account'",[JSON.stringify(state)]);
  assert.deepEqual(await read(),original);
  // The actual global queue remains the only owner of existing work.
  const legacyQueue=structuredClone(state);
  legacyQueue.character.activityQueue=[{kind:'gathering',targetId:'GREENFIELDS_COPPER_OUTCROP',goal:{kind:'item_quantity',value:100}},{kind:'combat',targetId:'MONSTER',goal:{kind:'session_kills',value:10}}];
  await sql("update eq2_save_qa.saves set state=$1::jsonb where account_id='account'",[JSON.stringify(legacyQueue)]);
  const legacyBefore=await read();
  await assert.rejects(()=>start(),/legacy_queue_not_drained/);
  assert.deepEqual(await read(),legacyBefore);
  await sql("update eq2_save_qa.saves set state=$1::jsonb where account_id='account'",[JSON.stringify(state)]);
  assert.deepEqual(await read(),original);
  // A parked QA lane must drain before active-character work can start.
  // Empty parked queues are harmless; foreign accounts never block this one.
  await sql("insert into eq2_save_qa.activity_queues values('alt',$1::jsonb),('other',$2::jsonb)",[JSON.stringify({active:null,pending:[]}),JSON.stringify({active:{entry:{id:'foreign'}},pending:[]})]);
  for(const [q,reason] of [
   [{active:null,pending:[{id:'parked'}]},/parked_queue_not_drained/],
   [{active:{entry:{id:'parked'}},pending:[]},/parked_queue_not_drained/],
   [{pending:[]},/parked_queue_invalid/],
   [{active:null,pending:null},/parked_queue_invalid/],
  ]){
   await sql("update eq2_save_qa.activity_queues set state=$1::jsonb where character_id='alt'",[JSON.stringify(q)]);
   await assert.rejects(()=>start(),reason);assert.deepEqual(await read(),original);
  }
  await sql("update eq2_save_qa.activity_queues set state=$1::jsonb where character_id='alt'",[JSON.stringify({active:null,pending:[]})]);
  for(const [insert,remove] of [
   ["insert into eq2_save_qa.jobs(account_id,character_id,request_id,job) values('account','alt','parked','{}')","delete from eq2_save_qa.jobs where character_id='alt'"],
   ["insert into eq2_save_qa.gather_runs(account_id,character_id,activity_id,start_revision,run,status) values('account','alt','parked',0,'{}','active')","delete from eq2_save_qa.gather_runs where character_id='alt'"],
   ["insert into eq2_save_qa.assembly_jobs(account_id,character_id,request_id,job_text,job_digest,status) values('account','alt','parked','{}',repeat('0',64),'reserved')","delete from eq2_save_qa.assembly_jobs where character_id='alt'"],
  ]){
   await sql(insert);
   await assert.rejects(()=>start(),/parked_activity_not_drained/);assert.deepEqual(await read(),original);
   await sql(remove);
  }
  await sql("delete from eq2_save_qa.activity_queues where character_id in ('alt','other')");
  await assert.rejects(()=>start('stale',6),/stale_revision/);
  await assert.rejects(()=>start('unaffordable',7,3),/insufficient_material/);
  await assert.rejects(()=>reserveSaveProcessing(db,{accountId:'foreign',characterId:'hero'},{requestId:'foreign',recipeId,batches:1,expectedRevision:7},1000),/foreign_character/);
  assert.deepEqual(await read(),original);
  // A failure after save and wallet updates must roll them both back.
  await db.exec("create function eq2_save_qa.reject_job() returns trigger language plpgsql as $$begin raise exception 'fixture job failure'; end$$;create trigger reject_job before insert on eq2_save_qa.jobs for each row execute function eq2_save_qa.reject_job()");
  await assert.rejects(()=>start(),/fixture job failure/);assert.deepEqual(await read(),original);
  await db.exec('drop trigger reject_job on eq2_save_qa.jobs;drop function eq2_save_qa.reject_job()');
  const starts=await Promise.all(Array.from({length:16},()=>start()));
  assert.equal(starts.filter(x=>!x.replayed).length,1);
  const reserved=await read();
  assert.equal(reserved.save.revision,'8');assert.equal(reserved.wallet.gold,'520');
  assert.deepEqual(reserved.save.state.inventory.stacks,[{itemId:'SUNSTONE_ORE',quantity:1,instanceId:'physical-copy'}]);
  assert.deepEqual(reserved.save.state.bank.stacks,[{itemId:'SUNSTONE_ORE',quantity:2},{itemId:'EQ2_GLASSBOUND_DUST',quantity:1}]);
  for(const key of ['overflow','otherCharacters','account','unknownField','activity'])assert.deepEqual(reserved.save.state[key],state[key]);
  assert.equal(reserved.save.state.bank.gold,9999);
  await assert.rejects(()=>start('another',8,1),/active_job/);
  await assert.rejects(()=>start('job-one',7,1),/request_collision/);
  await assert.rejects(()=>settle('claim',8,129000),/not_ready/);
  await assert.rejects(()=>settle('cancel',7),/stale_revision/);
  // Full inventory at cancellation: no material, gold, receipt or XP change.
  const full=structuredClone(reserved.save.state);full.inventory.capacity=1;
  await sql("update eq2_save_qa.saves set state=$1::jsonb where account_id='account'",[JSON.stringify(full)]);
  const blocked=await read();await assert.rejects(()=>settle(),/storage_full/);assert.deepEqual(await read(),blocked);
  await sql("update eq2_save_qa.saves set state=$1::jsonb where account_id='account'",[JSON.stringify(reserved.save.state)]);
  const stops=await Promise.all(Array.from({length:16},()=>settle()));
  assert.equal(stops.filter(x=>!x.replayed).length,1);
  const end=await read();assert.equal(end.save.revision,'9');assert.equal(end.wallet.gold,'760');assert.equal(end.wallet.smithing_xp,String(skill+370));assert.equal(end.wallet.tailoring_xp,'20');
  assert.deepEqual(end.save.state.inventory.stacks,[{itemId:'SUNSTONE_ORE',quantity:1,instanceId:'physical-copy'},{itemId:'EQ2_GLASSBOUND_DUST',quantity:1},{itemId:'EQ2_GLASSBOUND_ALLOY_BAR',quantity:1}]);
  assert.deepEqual(end.save.state.bank.stacks,[{itemId:'SUNSTONE_ORE',quantity:4},{itemId:'EQ2_GLASSBOUND_DUST',quantity:3}]);
  assert.equal(stops[0].terminal.completed,1);assert.equal(stops[0].terminal.refunded,1);
  await assert.rejects(()=>settle('claim',8,257000),/terminal_collision/);
  await db.close();db=new PGlite(dir);
  assert.equal((await settle()).replayed,true);assert.deepEqual(await read(),end);
  // A new one-batch reservation can be claimed exactly once at finish.
  const second=await start('job-two',9,1,130000);
  assert.equal(second.job.outputPerBatch,1);
  const claims=await Promise.all(Array.from({length:16},()=>settle('claim',10,258000,'job-two')));
  assert.equal(claims.filter(x=>!x.replayed).length,1);
  const claimed=await read();
  assert.equal(claimed.save.revision,'11');assert.equal(claimed.wallet.gold,'520');
  assert.equal(claimed.wallet.smithing_xp,String(skill+740));assert.equal(claimed.wallet.tailoring_xp,'20');
  assert.equal(claimed.save.state.inventory.stacks.find(x=>x.itemId==='EQ2_GLASSBOUND_ALLOY_BAR').quantity,2);
  assert.deepEqual(claimed.save.state.account,state.account);
  // Gather missing dust and spend it directly from the same saved inventory.
  const key='save-backed-gather-fixture-key',node='EQ2_GLASSBOUND_DUST_SEAM',activityId='dust-run';
  const begin=(revision=11,id=activityId)=>beginSaveGather(db,p,{activityId:id,nodeId:node,expectedRevision:revision},259000,key);
  const gather=(saveRev,runRev,stop,now)=>claimSaveGather(db,p,activityId,saveRev,runRev,stop,now,key);
  assert.equal(SAVE_GATHERING_RELEASED,false);
  await assert.rejects(()=>begin(),/route_unavailable/);
  await sql("insert into eq2_save_qa.gather_access values('hero',$1,true)",[node]);
  await assert.rejects(()=>begin(),/profession_level/);
  await sql("update eq2_save_qa.wallets set mining_xp=$1 where character_id='hero'",[skill]);
  const equipped=structuredClone(claimed.save.state);equipped.character.equippedToolIds={mining:'COPPER_PICKAXE'};
  await sql("update eq2_save_qa.saves set state=$1::jsonb where account_id='account'",[JSON.stringify(equipped)]);
  await assert.rejects(()=>begin(),/tool_conversion_required/);
  await sql("update eq2_save_qa.saves set state=$1::jsonb where account_id='account'",[JSON.stringify(claimed.save.state)]);
  const startsGather=await Promise.all(Array.from({length:16},()=>begin()));
  assert.equal(startsGather.filter(x=>!x.replayed).length,1);
  assert.equal(startsGather[0].saveRevision,12);
  await assert.rejects(()=>start('blocked-processing',12,1,260000),/active_gathering/);
  await assert.rejects(()=>begin(12,'other-gather'),/active_gathering/);
  await assert.rejects(()=>gather(11,0,false,379000),/stale_revision/);
  const startRun=startsGather[0].run;
  const fullGather=structuredClone(claimed.save.state);fullGather.inventory.capacity=fullGather.inventory.stacks.length;
  await sql("update eq2_save_qa.saves set state=$1::jsonb where account_id='account'",[JSON.stringify(fullGather)]);
  const blockedGather=await read();
  await assert.rejects(()=>gather(12,0,false,379000),/storage_full/);
  assert.deepEqual(await read(),blockedGather);
  await sql("update eq2_save_qa.saves set state=$1::jsonb where account_id='account'",[JSON.stringify(claimed.save.state)]);
  const parts=await Promise.all(Array.from({length:16},()=>gather(12,0,false,439000)));
  assert.equal(parts.filter(x=>!x.replayed).length,1);
  assert.equal(parts[0].receipt.result.actions,1);assert.equal(parts[0].receipt.result.next.remainderMs,60000);
  await assert.rejects(()=>gather(12,0,true,439000),/gather_receipt_collision/);
  const stop=await gather(13,1,true,499000);assert.equal(stop.receipt.result.actions,1);
  const {calculateTrainingGatherReceipt}=require('../.equipment-v2-foundation-build/backend/src/server/equipment/equipment-crafting-v2-training-gathering.js');
  const whole=calculateTrainingGatherReceipt(startRun,true,499000,key),quantity=parts[0].receipt.result.quantity+stop.receipt.result.quantity;
  assert.equal(quantity,whole.quantity);assert.equal(whole.actions,2);
  const gathered=await read();assert.equal(gathered.save.revision,'14');
  assert.equal(gathered.save.state.inventory.stacks.find(x=>x.itemId==='EQ2_GLASSBOUND_DUST').quantity,quantity);
  assert.equal((await sql("select mining_xp::text from eq2_save_qa.wallets where character_id='hero'")).rows[0].mining_xp,String(skill+whole.professionXp));
  assert.equal(gathered.wallet.overall_xp,String(Number(claimed.wallet.overall_xp)+whole.overallXp));
  assert.deepEqual(gathered.save.state.account,state.account);
  await db.close();db=new PGlite(dir);
  assert.equal((await gather(13,1,true,499000)).replayed,true);assert.deepEqual(await read(),gathered);
  const third=await start('from-gathered-stock',14,1,500000);
  assert.equal(third.job.funding.find(x=>x.itemId==='EQ2_GLASSBOUND_DUST').inventory,Math.min(3,quantity));
  await assert.rejects(()=>begin(15,'blocked-gather'),/active_job/);
  await settle('claim',15,628000,'from-gathered-stock');
  const final=await read();assert.equal(final.save.revision,'16');
  assert.equal(final.save.state.inventory.stacks.find(x=>x.itemId==='EQ2_GLASSBOUND_ALLOY_BAR').quantity,3);
  assert.deepEqual(final.save.state.account,state.account);
  console.log('PASS: saved gathering stock feeds crafting, split-claim invariance, storage rollback, route/skill/tool gates, shared activity exclusion and persistent receipts');
  // Duration-only queue uses the same saved stock; a blocked head never
  // retroactively receives time after new resources become available.
  const {enqueueSaveActivity,advanceSaveQueue,editSaveQueue,prepareSaveCharacterSwitchQA,executeSaveCharacterSwitchQA,SAVE_QUEUE_PRESETS,SAVE_QUEUE_RELEASED}=require('../.equipment-v2-foundation-build/backend/src/server/equipment/equipment-crafting-v2-training-save-queue.js');
  assert.equal(SAVE_QUEUE_RELEASED,false);assert.deepEqual(SAVE_QUEUE_PRESETS,[7200,14400,28800]);
  // Explicit switch preparation settles outgoing manual work atomically,
  // but does not change active character or erase parked/queued legacy work.
  const readyRoster=structuredClone(final.save.state);readyRoster.otherCharacters[0].activity=null;readyRoster.inventory.capacity=20;
  await sql("update eq2_save_qa.saves set state=$1::jsonb where account_id='account'",[JSON.stringify(readyRoster)]);
  const switchRun=await beginSaveGather(db,p,{activityId:'switch-gather',nodeId:node,expectedRevision:16},629000,key);
  const switchRequest={requestId:'switch-prepare',targetCharacterId:'alt',expectedRevision:switchRun.saveRevision,confirmStop:true};
  const prepare=(request=switchRequest,now=869000)=>prepareSaveCharacterSwitchQA(db,p,request,now,key);
  const switchBefore=await read();
  await assert.rejects(()=>prepare({...switchRequest,confirmStop:false}),/invalid_switch_request/);
  await assert.rejects(()=>prepare({...switchRequest,expectedRevision:16}),/stale_revision/);
  await sql("insert into eq2_save_qa.activity_queues values('hero',$1::jsonb)",[JSON.stringify({active:null,pending:[{id:'preserve'}]})]);
  await assert.rejects(()=>prepare(),/switch_ownership_blocked/);
  await sql("delete from eq2_save_qa.activity_queues where character_id='hero'");
  assert.deepEqual(await read(),switchBefore);
  await db.exec("create function eq2_save_qa.reject_switch_receipt() returns trigger language plpgsql as $$begin raise exception 'fixture switch receipt failure'; end$$;create trigger reject_switch_receipt before insert on eq2_save_qa.switch_prepare_receipts for each row execute function eq2_save_qa.reject_switch_receipt()");
  await assert.rejects(()=>prepare(),/fixture switch receipt failure/);assert.deepEqual(await read(),switchBefore);
  assert.equal((await sql("select status from eq2_save_qa.gather_runs where activity_id='switch-gather'")).rows[0].status,'active');
  await db.exec("drop trigger reject_switch_receipt on eq2_save_qa.switch_prepare_receipts;drop function eq2_save_qa.reject_switch_receipt()");
  const prepared=await Promise.all(Array.from({length:16},()=>prepare()));
  assert.equal(prepared.filter(x=>!x.replayed).length,1);
  assert.equal(prepared[0].receipt.activityDrained,true);assert.equal(prepared[0].receipt.authorizesSwitch,false);
  assert.deepEqual(prepared[0].receipt.settled,{lane:'gathering',runId:'switch-gather',outcome:'stop_and_claim'});
  const switched=await read();assert.equal(switched.save.revision,'18');assert.equal(switched.save.state.character.id,'hero');
  assert.deepEqual(switched.save.state.otherCharacters,readyRoster.otherCharacters);
  assert.equal((await sql("select status from eq2_save_qa.gather_runs where activity_id='switch-gather'")).rows[0].status,'stopped');
  await assert.rejects(()=>prepare({...switchRequest,expectedRevision:18}),/switch_request_collision/);
  assert.deepEqual((await prepare(switchRequest,999000)).receipt,prepared[0].receipt);
  assert.deepEqual(await read(),switched);
  // Complete canonical snapshots: character-owned fields move, shared fields stay.
  const complete=structuredClone(switched.save.state);
  Object.assign(complete,{skills:[],quests:[],currentRegionId:'SUNSCAR',unlockedMonsterIds:['MOSS_RAT'],exploredRouteIds:['SCOUT_IRONWOOD'],defeatedBossIds:['FALLEN_KNIGHT'],outOfCombatSinceMs:900000});
  Object.assign(complete.otherCharacters[0],{inventory:{capacity:4,stacks:[]},overflow:{stacks:[],expiresAtMs:null},skills:[],quests:[],currentRegionId:'GREENFIELDS',unlockedMonsterIds:['MOSS_RAT'],exploredRouteIds:[],defeatedBossIds:[]});
  await sql("update eq2_save_qa.saves set state=$1::jsonb where account_id='account'",[JSON.stringify(complete)]);
  await sql("insert into eq2_save_qa.wallets(character_id,gold,smithing_xp,tailoring_xp,overall_xp) values('alt',33,0,0,0)");
  const live=await beginSaveGather(db,p,{activityId:'atomic-switch-gather',nodeId:node,expectedRevision:18},900000,key);
  const atomicRequest={requestId:'atomic-switch',targetCharacterId:'alt',expectedRevision:live.saveRevision,confirmStop:true};
  const execute=(req=atomicRequest)=>executeSaveCharacterSwitchQA(db,p,req,1140000,key);
  const atomicBefore=await read();
  await sql("update eq2_save_qa.wallets set gold=34 where character_id='alt'");
  await assert.rejects(()=>execute(),/switch_target_wallet_drift/);
  assert.deepEqual(await read(),atomicBefore);
  assert.equal((await sql("select status from eq2_save_qa.gather_runs where activity_id='atomic-switch-gather'")).rows[0].status,'active');
  await sql("update eq2_save_qa.wallets set gold=33 where character_id='alt'");
  await db.exec("create function eq2_save_qa.reject_switch_execute() returns trigger language plpgsql as $$begin raise exception 'fixture atomic switch failure'; end$$;create trigger reject_switch_execute before insert on eq2_save_qa.switch_execute_receipts for each row execute function eq2_save_qa.reject_switch_execute()");
  await assert.rejects(()=>execute(),/fixture atomic switch failure/);assert.deepEqual(await read(),atomicBefore);
  await db.exec("drop trigger reject_switch_execute on eq2_save_qa.switch_execute_receipts;drop function eq2_save_qa.reject_switch_execute()");
  const executions=await Promise.all(Array.from({length:16},()=>execute()));
  assert.equal(executions.filter(x=>!x.replayed).length,1);
  const afterSwitch=await read(),receipt=executions[0].receipt;
  assert.equal(receipt.saveRevision,21);assert.equal(afterSwitch.save.revision,'21');
  assert.equal(afterSwitch.save.state.character.id,'alt');assert.equal(afterSwitch.save.state.character.gold,33);
  assert.equal(afterSwitch.save.state.currentRegionId,'GREENFIELDS');assert.deepEqual(afterSwitch.save.state.defeatedBossIds,[]);
  assert.equal(afterSwitch.save.state.otherCharacters[0].character.id,'hero');
  assert.equal(afterSwitch.save.state.otherCharacters[0].currentRegionId,'SUNSCAR');
  assert.deepEqual(afterSwitch.save.state.otherCharacters[0].defeatedBossIds,['FALLEN_KNIGHT']);
  assert.equal(afterSwitch.save.state.otherCharacters[0].outOfCombatSinceMs,900000);
  assert.equal(afterSwitch.save.state.outOfCombatSinceMs,undefined);
  for(const field of ['account','bank','unknownField'])assert.deepEqual(afterSwitch.save.state[field],complete[field]);
  assert.deepEqual((await execute()).receipt,receipt);assert.deepEqual(await read(),afterSwitch);
  await assert.rejects(()=>execute({...atomicRequest,expectedRevision:21}),/switch_request_collision/);
  const back=await executeSaveCharacterSwitchQA(db,{accountId:'account',characterId:'alt'},{requestId:'switch-back',targetCharacterId:'hero',expectedRevision:21,confirmStop:true},1140000,key);
  assert.equal(back.receipt.saveRevision,22);assert.equal((await read()).save.state.character.id,'hero');
  // Legacy seasonal claims are assigned to the outgoing character only.
  const legacySeasonal=structuredClone((await read()).save.state);
  const oldClaim='DAILY_2026-12-03_0',deletedClaim='WEEKLY_2026-W48_1',altClaim='MONTHLY_2026-12_0';
  Object.assign(legacySeasonal.account,{seasonalContractProgress:{daily:{key:'2026-12-03',counts:{gathering:12}}},seasonalContractClaimIds:[oldClaim],seasonalContractRewardChoices:{[oldClaim]:'gold'}});
  await sql("update eq2_save_qa.saves set state=$1::jsonb where account_id='account'",[JSON.stringify(legacySeasonal)]);
  const seasonRequest={requestId:'seasonal-switch',targetCharacterId:'alt',expectedRevision:22,confirmStop:true};
  const seasonSwitch=await executeSaveCharacterSwitchQA(db,p,seasonRequest,1150000,key);
  const seasonAfter=await read();
  assert.equal(seasonSwitch.receipt.saveRevision,23);
  assert.deepEqual(seasonAfter.save.state.account.seasonalContractClaimIds,[]);
  assert.deepEqual(seasonAfter.save.state.otherCharacters[0].character.personalSeasonal.claimIds,[oldClaim]);
  assert.deepEqual(seasonAfter.save.state.account.personalSeasonalClaimLedger,{[oldClaim]:['hero']});
  assert.equal(seasonAfter.save.state.account.premiumCurrencyBalance,legacySeasonal.account.premiumCurrencyBalance);
  // A migrated roster retains deleted-character claim history and distinct
  // reward choices. A forged/wrong-owner claim fails without a save write.
  const migrated=structuredClone(seasonAfter.save.state);
  const altPersonal={progress:{monthly:{key:'2026-12',counts:{combat:17}}},claimIds:[altClaim],rewardChoices:{[altClaim]:'materials'}};
  migrated.character.personalSeasonal=altPersonal;
  Object.assign(migrated.account,{seasonalContractProgress:altPersonal.progress,seasonalContractClaimIds:altPersonal.claimIds,seasonalContractRewardChoices:altPersonal.rewardChoices,personalSeasonalClaimLedger:{[oldClaim]:['hero'],[deletedClaim]:['deleted-hero'],[altClaim]:['hero']}});
  await sql("update eq2_save_qa.saves set state=$1::jsonb where account_id='account'",[JSON.stringify(migrated)]);
  const seasonBack={requestId:'seasonal-back',targetCharacterId:'hero',expectedRevision:23,confirmStop:true};
  const returnSeason=()=>executeSaveCharacterSwitchQA(db,{accountId:'account',characterId:'alt'},seasonBack,1160000,key);
  const forgedBefore=await read();await assert.rejects(()=>returnSeason(),/switch_seasonal_claim_owner_drift/);assert.deepEqual(await read(),forgedBefore);
  migrated.account.personalSeasonalClaimLedger[altClaim]=['alt'];
  await sql("update eq2_save_qa.saves set state=$1::jsonb where account_id='account'",[JSON.stringify(migrated)]);
  const seasonBackResult=await returnSeason(),seasonRestored=await read();
  assert.equal(seasonBackResult.receipt.saveRevision,24);
  assert.deepEqual(seasonRestored.save.state.account.seasonalContractClaimIds,[oldClaim]);
  assert.deepEqual(seasonRestored.save.state.account.seasonalContractRewardChoices,{[oldClaim]:'gold'});
  assert.deepEqual(seasonRestored.save.state.otherCharacters[0].character.personalSeasonal,altPersonal);
  assert.deepEqual(seasonRestored.save.state.account.personalSeasonalClaimLedger,migrated.account.personalSeasonalClaimLedger);
  assert.deepEqual((await returnSeason()).receipt,seasonBackResult.receipt);
  // A queued child settles once; its pending tail parks and resumes without
  // receiving elapsed time while the other character was active.
  const queueAt=1200000,queueKey='switch-queue-fixture-secret';
  await enqueueSaveActivity(db,p,{id:'switch-queue-active',kind:'gathering',targetId:node,durationSeconds:7200},0,queueAt);
  await enqueueSaveActivity(db,p,{id:'switch-queue-tail',kind:'gathering',targetId:node,durationSeconds:7200},1,queueAt);
  const startedQueue=(await advanceSaveQueue(db,p,'switch-queue-start',2,queueAt+120000,queueKey)).receipt;
  assert.equal(startedQueue.state.active.entry.id,'switch-queue-active');
  const queueSwitch={requestId:'park-queue-switch',targetCharacterId:'alt',expectedRevision:startedQueue.saveRevision,confirmStop:true};
  const park=(req=queueSwitch)=>executeSaveCharacterSwitchQA(db,p,req,queueAt+240000,queueKey);
  const parked=await Promise.all(Array.from({length:16},()=>park()));
  assert.equal(parked.filter(x=>!x.replayed).length,1);
  assert.deepEqual(parked[0].receipt.parkedQueueIds,['switch-queue-tail']);
  assert.equal(parked[0].receipt.settled.lane,'gathering');
  const parkedState=(await sql("select state from eq2_save_qa.activity_queues where character_id='hero'")).rows[0].state;
  assert.equal(parkedState.active,null);assert.equal(parkedState.parkedAtMs,queueAt+240000);
  assert.deepEqual(parkedState.pending.map(e=>e.id),['switch-queue-tail']);
  await assert.rejects(()=>advanceSaveQueue(db,p,'parked-advance',parkedState.revision,queueAt+360000,queueKey),/inactive_character/);
  const returnAt=queueAt+172800000;
  const resumed=await executeSaveCharacterSwitchQA(db,{accountId:'account',characterId:'alt'},{requestId:'resume-queue-switch',targetCharacterId:'hero',expectedRevision:parked[0].receipt.saveRevision,confirmStop:true},returnAt,queueKey);
  assert.deepEqual(resumed.receipt.resumedQueueIds,['switch-queue-tail']);
  const resumedState=(await sql("select state from eq2_save_qa.activity_queues where character_id='hero'")).rows[0].state;
  assert.equal(resumedState.parkedAtMs,undefined);assert.equal(resumedState.lastAdvancedAtMs,returnAt);
  assert.equal(resumedState.active,null);
  const resumeAt=returnAt+60000;
  const resumedRun=(await advanceSaveQueue(db,p,'resume-queue-advance',resumedState.revision,resumeAt,queueKey)).receipt;
  assert.deepEqual(resumedRun.completed,[]);assert.equal(resumedRun.state.active.entry.id,'switch-queue-tail');
  assert.equal(resumedRun.state.active.endsAtMs,resumeAt+7200000);
  // External services share ownership without granting rewards themselves.
  const {beginExternalActivityQA,closeExternalActivityQA,EXTERNAL_ACTIVITY_RELEASED}=require('../.equipment-v2-foundation-build/backend/src/server/equipment/equipment-crafting-v2-external-activity-save-sql.js');
  assert.equal(EXTERNAL_ACTIVITY_RELEASED,false);
  const ep={accountId:'external-account',characterId:'external-hero'};
  const externalState={character:{id:ep.characterId,gold:1000},activity:null,otherCharacters:[{character:{id:'external-alt',gold:0},activity:null}],inventory:{capacity:4,stacks:[]},bank:{capacity:4,stacks:[]}};
  await sql("insert into eq2_save_qa.accounts(id) values($1)",[ep.accountId]);
  await sql("insert into eq2_save_qa.characters values($1,$2),('external-alt',$2)",[ep.characterId,ep.accountId]);
  await sql("insert into eq2_save_qa.saves values($1,$2,0,$3::jsonb)",[ep.accountId,ep.characterId,JSON.stringify(externalState)]);
  await sql("insert into eq2_save_qa.wallets(character_id,gold,smithing_xp,tailoring_xp,overall_xp) values($1,1000,0,0,0)",[ep.characterId]);
  let externalRev=0;
  for(const lane of ['combat','faith','exploration']){
   const activityId='external-'+lane,completionId='done-'+lane,rev=externalRev;
   const beginExternal=()=>beginExternalActivityQA(db,ep,activityId,lane,rev,2000000);
   const started=await Promise.all(Array.from({length:16},()=>beginExternal()));
   assert.equal(started.filter(x=>!x.replayed).length,1);assert.equal(started[0].lease.start_revision,String(rev+1));
   await assert.rejects(()=>beginExternalActivityQA(db,ep,'conflicting-'+lane,'combat',rev+1,2000001),/external_activity_active/);
   await assert.rejects(()=>reserveSaveProcessing(db,ep,{requestId:'blocked-'+lane,recipeId,batches:1,expectedRevision:rev+1},2000001),/external_activity_active/);
   await assert.rejects(()=>enqueueSaveActivity(db,ep,{id:'blocked-queue-'+lane,kind:'gathering',targetId:node,durationSeconds:7200},0,2000001),/external_activity_active/);
   const externalReview=await db.transaction(tx=>reviewSaveCharacterSwitchQA(tx,ep,'external-alt',rev+1));
   assert.deepEqual(externalReview.blockers,[{characterId:ep.characterId,lane,reason:'external_completion_required'}]);
   const closeExternal=(revision=rev+1)=>closeExternalActivityQA(db,ep,activityId,completionId,revision,2000100);
   await assert.rejects(()=>closeExternal(),/missing_completion/);
   await sql("insert into eq2_save_qa.external_activity_completions values($1,$2,$3,$4,$5,2000050,'completed')",[completionId,activityId,ep.accountId,ep.characterId,lane]);
   await assert.rejects(()=>closeExternal(rev+2),/stale_revision/);
   assert.equal((await sql("select status from eq2_save_qa.external_activity_leases where activity_id=$1",[activityId])).rows[0].status,'active');
   const closed=await Promise.all(Array.from({length:16},()=>closeExternal()));
   assert.equal(closed.filter(x=>!x.replayed).length,1);
   externalRev=rev+2;
   assert.equal(closed[0].lease.close_revision,String(externalRev));
   assert.equal((await db.transaction(tx=>reviewSaveCharacterSwitchQA(tx,ep,'external-alt',externalRev))).activityDrained,true);
  }
  const externalEnd=(await sql("select state,revision::text from eq2_save_qa.saves where account_id=$1",[ep.accountId])).rows[0];
  assert.equal(externalEnd.revision,'6');assert.deepEqual(externalEnd.state,externalState);
  const qp={accountId:'queue-account',characterId:'queue-hero'},qKey='queue-owned-fixture-secret',t=1000000;
  const qs={character:{id:qp.characterId,gold:66},inventory:{capacity:6,stacks:[]},bank:{capacity:6,gold:10000,stacks:[]},overflow:{stacks:[]},activity:null,otherCharacters:[],account:{entitlements:{vip:true},premiumCurrencyBalance:42}};
  await sql("insert into eq2_save_qa.accounts(id,queue_capacity) values($1,3)",[qp.accountId]);
  await sql("insert into eq2_save_qa.characters values($1,$2)",[qp.characterId,qp.accountId]);
  await sql("insert into eq2_save_qa.saves values($1,$2,1,$3::jsonb)",[qp.accountId,qp.characterId,JSON.stringify(qs)]);
  await sql("insert into eq2_save_qa.wallets(character_id,gold,smithing_xp,tailoring_xp,overall_xp) values($1,66,0,0,0)",[qp.characterId]);
  await sql("insert into eq2_save_qa.gather_access values($1,'EQ2_GATHER_NODE_MOSS_FIBER',true)",[qp.characterId]);
  const enqueue=(id,kind,targetId,durationSeconds,rev,now=t)=>enqueueSaveActivity(db,qp,{id,kind,targetId,durationSeconds},rev,now);
  const advance=(id,rev,now)=>advanceSaveQueue(db,qp,id,rev,now,qKey);
  const qread=async()=> (await sql("select state,revision::text from eq2_save_qa.saves where account_id=$1",[qp.accountId])).rows[0];
  const moss='EQ2_GATHER_NODE_MOSS_FIBER',weave='WEAVE_EQ2_MOSS_CLOTH';
  await enqueue('gather-2h','gathering',moss,7200,0);
  await enqueue('weave-4h','processing',weave,14400,1);
  await enqueue('blocked-8h','processing',weave,28800,2);
  assert.equal((await enqueue('gather-2h','gathering',moss,7200,0)).replayed,true);
  await assert.rejects(()=>enqueue('too-many','gathering',moss,7200,3),/queue_full/);
  await assert.rejects(()=>beginSaveGather(db,qp,{activityId:'direct',nodeId:moss,expectedRevision:1},t,qKey),/queue_managed/);
  const readyAt=t+7200000+64000;
  const advances=await Promise.all(Array.from({length:16},()=>advance('advance-first',3,readyAt)));
  assert.equal(advances.filter(x=>!x.replayed).length,1);
  const first=advances[0].receipt;
  assert.deepEqual(first.completed,['gather-2h','weave-4h']);
  assert.equal(first.state.active,null);assert.equal(first.state.pending[0].id,'blocked-8h');assert.match(first.state.blocked,/insufficient_gold/);
  const q1=await qread();assert.equal(q1.state.character.gold,0);
  assert.equal(q1.state.inventory.stacks.find(x=>x.itemId==='EQ2_MOSS_CLOTH').quantity,2);
  assert.deepEqual(q1.state.account,qs.account);
  await db.close();db=new PGlite(dir);
  assert.equal((await advance('advance-first',3,readyAt)).replayed,true);
  assert.deepEqual(await qread(),q1);
  await assert.rejects(()=>advance('advance-first',4,readyAt),/request_collision/);
  // Trusted external replenishment fixture: same account lock assumed.
  await sql("update eq2_save_qa.saves set state=jsonb_set(state,'{character,gold}','33'),revision=revision+1 where account_id=$1",[qp.accountId]);
  await sql("update eq2_save_qa.wallets set gold=33 where character_id=$1",[qp.characterId]);
  const retryAt=readyAt+3600000;
  const retry=(await advance('retry-head',4,retryAt)).receipt;
  assert.deepEqual(retry.completed,[]);assert.equal(retry.state.active.endsAtMs,retryAt+32000);
  await assert.rejects(()=>settleSaveProcessing(db,qp,retry.state.active.runId,'claim',retry.saveRevision,retryAt+32000),/queue_managed/);
  const done=(await advance('finish-head',5,retryAt+32000)).receipt;
  assert.deepEqual(done.completed,['blocked-8h']);
  assert.equal((await qread()).state.inventory.stacks.find(x=>x.itemId==='EQ2_MOSS_CLOTH').quantity,3);
  const later=retryAt+32000;
  await enqueue('custom-30h','gathering',moss,108000,6,later);
  await enqueue('tail','processing',weave,7200,7,later);
  const capped=(await advance('offline-cap',8,later+48*3600000)).receipt;
  assert.equal(capped.discardedMs,86400000);assert.deepEqual(capped.interrupted,['custom-30h']);
  assert.equal(capped.state.active,null);assert.equal(capped.state.pending[0].id,'tail');
  // Pending edits do not reserve stock. An original entry ID is permanent.
  const afterCap=later+48*3600000;
  const edit=(id,rev,operation,now=afterCap)=>editSaveQueue(db,qp,id,rev,operation,now,qKey);
  const beforeEdit=await qread();
  const resized=await edit('resize-tail',9,{kind:'duration',entryId:'tail',durationSeconds:14400});
  assert.equal(resized.receipt.state.pending[0].durationSeconds,14400);
  assert.deepEqual(await qread(),beforeEdit);
  assert.equal((await edit('resize-tail',9,{kind:'duration',entryId:'tail',durationSeconds:14400})).replayed,true);
  await assert.rejects(()=>edit('resize-tail',9,{kind:'duration',entryId:'tail',durationSeconds:7200}),/request_collision/);
  await assert.rejects(()=>advance('resize-tail',9,afterCap),/request_collision/);
  await assert.rejects(()=>edit('advance-first',3,{kind:'remove',entryId:'tail'}),/request_collision/);
  await enqueue('new-gather','gathering',moss,7200,10,afterCap);
  await assert.rejects(()=>edit('bad-order',11,{kind:'reorder',entryIds:['tail','tail']}),/invalid_order/);
  await assert.rejects(()=>edit('bad-order',11,{kind:'reorder',entryIds:['new-gather','unknown']}),/invalid_order/);
  await assert.rejects(()=>edit('late-edit',11,{kind:'remove',entryId:'tail'},afterCap+1),/advance_required/);
  const moved=await edit('move-gather',11,{kind:'reorder',entryIds:['new-gather','tail']});
  assert.deepEqual(moved.receipt.state.pending.map(x=>x.id),['new-gather','tail']);
  const removes=await Promise.all(Array.from({length:16},()=>edit('remove-gather',12,{kind:'remove',entryId:'new-gather'})));
  assert.equal(removes.filter(x=>!x.replayed).length,1);assert.deepEqual(removes[0].receipt.removed,['new-gather']);
  assert.deepEqual(await qread(),beforeEdit);
  assert.equal((await enqueue('new-gather','gathering',moss,7200,10,afterCap)).replayed,true);
  // Replenishment fixture: three affordable batches, cancel after one.
  await sql("update eq2_save_qa.saves set state=jsonb_set(state,'{character,gold}','99'),revision=revision+1 where account_id=$1",[qp.accountId]);
  await sql("update eq2_save_qa.wallets set gold=99 where character_id=$1",[qp.characterId]);
  await enqueue('after-cancel','gathering',moss,7200,13,afterCap);
  const running=(await advance('start-cancellable',14,afterCap)).receipt;
  assert.equal(running.state.active.entry.id,'tail');assert.equal(running.state.active.endsAtMs,afterCap+96000);
  assert.equal((await qread()).state.character.gold,0);
  await assert.rejects(()=>edit('wrong-child',15,{kind:'cancel-active',entryId:'after-cancel'},afterCap+32000),/active_entry_mismatch/);
  await assert.rejects(()=>edit('resize-active',15,{kind:'duration',entryId:'tail',durationSeconds:7200}),/pending_entry_not_found/);
  const cancels=await Promise.all(Array.from({length:16},()=>edit('cancel-tail',15,{kind:'cancel-active',entryId:'tail'},afterCap+32000)));
  assert.equal(cancels.filter(x=>!x.replayed).length,1);
  const cancelled=cancels[0].receipt;
  assert.deepEqual(cancelled.cancelled,['tail']);assert.equal(cancelled.state.active,null);
  assert.equal(cancelled.state.pending[0].id,'after-cancel');
  const qc=await qread();assert.equal(qc.state.character.gold,66);
  assert.equal(qc.state.inventory.stacks.find(x=>x.itemId==='EQ2_MOSS_CLOTH').quantity,4);
  await db.close();db=new PGlite(dir);
  assert.equal((await edit('cancel-tail',15,{kind:'cancel-active',entryId:'tail'},afterCap+32000)).replayed,true);
  assert.deepEqual(await qread(),qc);
  const endTime=afterCap+32000;
  const following=(await advance('start-following',16,endTime)).receipt;
  assert.equal(following.state.active.entry.id,'after-cancel');
  const atFinish=following.state.active.endsAtMs;
  const finished=(await edit('cancel-at-finish',17,{kind:'cancel-active',entryId:'after-cancel'},atFinish)).receipt;
  assert.deepEqual(finished.completed,['after-cancel']);assert.deepEqual(finished.cancelled,[]);
  assert.equal(finished.state.active,null);
  assert.deepEqual((await qread()).state.account,qs.account);
  console.log('PASS: immutable active terms, pending duration/reorder/remove, cross-operation receipt collisions, partial cancellation/refund, restart, exact finish claim');
  console.log('PASS: duration presets, trusted capacity, saved gathering funds queued processing, blocked head starts at retry time, direct claims blocked, 16 retries, restart and single offline cap');
  // Exact saved tool proof freezes legacy speed/XP, not a converted roll.
  const tp={accountId:'tool-account',characterId:'tool-hero'},tk='legacy-tool-fixture-secret';
  const roll={id:'legacy-copy',itemId:'COPPER_PICKAXE',ownerCharacterId:tp.characterId,rarity:'rare',quality:0,bonus:{stat:'xp',basisPoints:240},sourceReceiptKey:'legacy-receipt',createdAtMs:5};
  const ts={character:{id:tp.characterId,gold:100,equippedToolIds:{mining:'COPPER_PICKAXE'},equippedToolIdsByTier:{mining:{1:'COPPER_PICKAXE'}},equippedToolInstanceIdsByTier:{mining:{1:roll.id}}},inventory:{capacity:6,stacks:[]},bank:{capacity:6,stacks:[]},overflow:{stacks:[]},otherCharacters:[],activity:null,account:{craftedGatheringToolInstances:[roll]}};
  await sql("insert into eq2_save_qa.accounts(id) values($1)",[tp.accountId]);
  await sql("insert into eq2_save_qa.characters values($1,$2)",[tp.characterId,tp.accountId]);
  await sql("insert into eq2_save_qa.saves values($1,$2,1,$3::jsonb)",[tp.accountId,tp.characterId,JSON.stringify(ts)]);
  await sql("insert into eq2_save_qa.wallets(character_id,gold,smithing_xp,tailoring_xp,overall_xp,mining_xp) values($1,100,0,0,0,$2)",[tp.characterId,skill]);
  await sql("insert into eq2_save_qa.gather_access values($1,$2,true)",[tp.characterId,node]);
  const startTool=(rev=1,id='tool-run',now=1000)=>beginSaveGather(db,tp,{activityId:id,nodeId:node,expectedRevision:rev},now,tk);
  await assert.rejects(()=>startTool(),/tool_conversion_required/);
  await sql("insert into eq2_save_qa.gather_tool_proofs values($1,'mining',1,'COPPER_PICKAXE',$2,$3::jsonb)",[tp.characterId,roll.id,JSON.stringify({...roll,quality:1})]);
  await assert.rejects(()=>startTool(),/tool_conversion_required/);
  await sql("update eq2_save_qa.gather_tool_proofs set source_roll=$2::jsonb where character_id=$1",[tp.characterId,JSON.stringify(roll)]);
  const toolStart=await startTool();
  assert.equal(toolStart.run.cycleMs,108984);assert.equal(toolStart.run.bonuses.xpBps,240);
  assert.deepEqual(toolStart.run.legacyToolEffects.tools[0].sourceRoll,roll);
  // A later equipment change does not change accepted run terms.
  const changed=structuredClone(ts);changed.character.equippedToolIds={};changed.character.equippedToolIdsByTier={};changed.character.equippedToolInstanceIdsByTier={};
  await sql("update eq2_save_qa.saves set state=$2::jsonb,revision=revision+1 where account_id=$1",[tp.accountId,JSON.stringify(changed)]);
  const toolClaim=await claimSaveGather(db,tp,'tool-run',3,0,true,109984,tk);
  assert.equal(toolClaim.receipt.result.actions,1);assert.equal(toolClaim.receipt.result.professionXp,122);
  assert.equal(toolClaim.receipt.result.next.cycleMs,108984);
  const rare=structuredClone(ts);rare.account.craftedGatheringToolInstances[0].bonus={stat:'rarity',basisPoints:350};
  await sql("update eq2_save_qa.saves set state=$2::jsonb,revision=revision+1 where account_id=$1",[tp.accountId,JSON.stringify(rare)]);
  await sql("update eq2_save_qa.gather_tool_proofs set source_roll=$2::jsonb where character_id=$1",[tp.characterId,JSON.stringify(rare.account.craftedGatheringToolInstances[0])]);
  await assert.rejects(()=>startTool(5,'rare-run',200000),/rare_tool_authority_required/);
  // Match every pinned training source to the authored JSON and review odds.
  const {TRAINING_RARE_SOURCES,TRAINING_RARE_CATALOGUE_BLOB,freezeTrainingRareTerms}=require('../.equipment-v2-foundation-build/backend/src/server/equipment/equipment-crafting-v2-training-rare.js');
  const {TRAINING_GATHER_SOURCES}=require('../.equipment-v2-foundation-build/backend/src/server/equipment/equipment-crafting-v2-training-gathering.js');
  const catalogue=JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname,'../../docs/2-0/gathering-v2-resource-families-review-v1.json'),'utf8'));
  const {rareDiscoveryBasisPoints}=await import('../../tools/gathering-v2-resource-review.mjs');
  assert.equal(TRAINING_RARE_SOURCES.length,15);assert.equal(TRAINING_GATHER_SOURCES.length,15);
  for(const s of TRAINING_GATHER_SOURCES){
   const target=catalogue.resources.find(x=>x.source.candidateNodeId===s.nodeId);
   const item=catalogue.resources.find(x=>x.skill===target.skill&&x.tier===target.tier&&x.source.kind==='bonus_discovery');
   for(const bps of [0,200,350,500,2000]){
    const terms=freezeTrainingRareTerms(s,bps);
    assert.equal(terms.itemId,item.itemId);assert.equal(terms.chanceBps,rareDiscoveryBasisPoints(target,item,10000,bps));
   }
  }
  await sql("insert into eq2_save_qa.gather_rare_sources values($1,'WRONG_RARE',$2)",[node,TRAINING_RARE_CATALOGUE_BLOB]);
  await assert.rejects(()=>startTool(5,'rare-run',200000),/rare_registration_mismatch/);
  await sql("update eq2_save_qa.gather_rare_sources set item_id='EQ2_GATHER_SOLAR_DIAMOND' where node_id=$1",[node]);
  const rareStart=await startTool(5,'rare-run',200000);
  assert.equal(rareStart.run.rareTerms.chanceBps,155);assert.equal(rareStart.run.rareTerms.toolRareBps,350);
  const endRare=200000+86400000,halfRare=200000+43200000;
  const totalRare=calculateTrainingGatherReceipt(rareStart.run,true,endRare,tk);
  const half=calculateTrainingGatherReceipt(rareStart.run,false,halfRare,tk);
  const rest=calculateTrainingGatherReceipt(half.next,true,endRare,tk);
  const {createHmac}=require('node:crypto');
  let independent=0;
  for(let i=0;i<totalRare.actions;i++){
   const k=JSON.stringify([tp.accountId,tp.characterId,'rare-run',node,200000,i,'rare']);
   if(createHmac('sha256',tk).update(k).digest().readUInt32BE(0)/4294967296<155/10000)independent++;
  }
  assert.ok(independent>0);assert.equal(totalRare.rare.quantity,independent);
  assert.equal(half.rare.quantity+rest.rare.quantity,independent);
  const tr=async()=> (await sql("select state,revision::text from eq2_save_qa.saves where account_id=$1",[tp.accountId])).rows[0];
  const beforeRare=await tr();
  // One slot allows the base material but not a positive rare discovery.
  await sql("update eq2_save_qa.saves set state=jsonb_set(state,'{inventory,capacity}','1') where account_id=$1",[tp.accountId]);
  const blockedRare=await tr();
  await assert.rejects(()=>claimSaveGather(db,tp,'rare-run',6,0,true,endRare,tk),/storage_full/);
  assert.deepEqual(await tr(),blockedRare);
  assert.equal((await sql("select count(*)::text from eq2_save_qa.gather_receipts where account_id=$1 and activity_id='rare-run'",[tp.accountId])).rows[0].count,'0');
  await sql("update eq2_save_qa.saves set state=$2::jsonb where account_id=$1",[tp.accountId,JSON.stringify(beforeRare.state)]);
  const rareClaims=await Promise.all(Array.from({length:16},()=>claimSaveGather(db,tp,'rare-run',6,0,true,endRare,tk)));
  assert.equal(rareClaims.filter(x=>!x.replayed).length,1);
  assert.equal(rareClaims[0].receipt.result.rare.quantity,independent);
  const afterRare=await tr();assert.equal(afterRare.revision,'7');
  assert.equal(afterRare.state.inventory.stacks.find(x=>x.itemId==='EQ2_GATHER_SOLAR_DIAMOND').quantity,independent);
  assert.deepEqual(afterRare.state.account,beforeRare.state.account);
  await db.close();db=new PGlite(dir);
  assert.equal((await claimSaveGather(db,tp,'rare-run',6,0,true,endRare,tk)).replayed,true);assert.deepEqual(await tr(),afterRare);
  console.log('PASS: exact 15-source rare policy parity, registration mismatch, deterministic split and duplicate claims, atomic rare inventory rollback and restart');
  console.log('PASS: save-backed exact reservation, Gold mirror, multi-input refund, physical copy preservation, rollback and durable replay');
 }finally{await db.close();rmSync(dir,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
