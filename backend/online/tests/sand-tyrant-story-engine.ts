import {strict as assert} from 'node:assert';
import {createCharacter,newGame,previewSandTyrantBattle,sandTyrantPlayerSnapshot} from '../../../apps/mobile/src/core/game';
import type {GameState} from '../../../apps/mobile/src/core/types';
import {OnlineRegionalCombatRuntimeV1,resolveStoryBossReservationV1} from '../regional-combat';
import {REGIONAL_STORY_BOSS_BALANCE_VERSION,SAND_TYRANT_PRE_CALIBRATION_ENCOUNTER,simulateStoryBossBattle} from '../../../apps/mobile/src/core/story-boss';
import {createHash} from 'node:crypto';
import type {GameplayServices} from '../gameplay';
import {CONSTELLATION_POLICY_VERSION_V2} from '../../../apps/mobile/src/core/stat-tree-concept-v2';
import {combatTotalXpForLevelV2} from '../../src/server/progression/v2/combat-xp-curve';

// The live Sand Tyrant receipt resolves on the 2.0 story-boss engine, not the
// shared co-op engine: same reservation, cadence and reward pipeline, new fight.
let state=createCharacter(newGame(Date.UTC(2026,11,6,12)),'WAYFINDER','Tyrant Tester','male');
state={...state,character:{...state.character!,level:45,xp:1_000_000}} as GameState;
const reservations=new Map<string,any>(),results=new Map<string,any>(),settlements:Record<string,unknown>[]=[];
const tonicSpends:string[]=[];
const ids=['55555555-5555-4555-8555-555555555555','66666666-6666-4666-8666-666666666666','77777777-7777-4777-8777-777777777777','88888888-8888-4888-8888-888888888888','99999999-9999-4999-8999-999999999999','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','cccccccc-cccc-4ccc-8ccc-cccccccccccc','dddddddd-dddd-4ddd-8ddd-dddddddddddd','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444'];
let idIndex=0;
let treeNodes=['WAYFINDER:2:t1','WAYFINDER:2:t2'],gameVersion=7;
const services:GameplayServices={
 async authenticate(){return 'account-1';},
 async rpc<T>(name:string,args:Record<string,unknown>):Promise<T>{
  if(name==='load_online_game_server_v1')return {state,version:gameVersion,serverNow:Date.UTC(2026,11,6,12),characterId:state.character!.id,walletGold:0,guildMember:false,communityProgress:{}} as T;
  if(name==='regional_combat_access_server_v1')return {allowed:true} as T;
  if(name==='read_gameplay_tree_server_v2'){
   assert.deepEqual(args,{p_account_id:'account-1',p_character_id:state.character!.id,p_expected_version:gameVersion});
   return {accountId:'account-1',characterId:state.character!.id,gameRevision:gameVersion,buildRevision:gameVersion-6,classId:'WAYFINDER',policyVersion:CONSTELLATION_POLICY_VERSION_V2,nodes:treeNodes} as T;
  }
  if(name==='reserve_regional_combat_server_v1'||name==='reserve_regional_combat_with_tonic_server_v1'||name==='reserve_regional_combat_tree_server_v2'){
   const prior=[...reservations.values()].find(row=>row.requestId===String(args.p_request_id));
   if(prior){if(prior.requestHash!==String(args.p_request_hash))throw new Error('idempotency_key_conflict');return structuredClone(prior) as T;}
   if(name==='reserve_regional_combat_tree_server_v2')assert.equal(args.p_expected_version,gameVersion);
   if(name==='reserve_regional_combat_with_tonic_server_v1'||(name==='reserve_regional_combat_tree_server_v2'&&args.p_tonic_id!==null)){
    const id=String(args.p_tonic_id),stack=state.inventory.stacks.find(row=>row.itemId===id&&row.quantity>0);
    if(!stack)throw new Error('tonic_not_carried');
    state={...state,inventory:{...state.inventory,stacks:state.inventory.stacks.map(row=>row===stack?{...row,quantity:row.quantity-1}:row).filter(row=>row.quantity>0)}} as GameState;tonicSpends.push(id);
   }else assert.equal(args.p_tonic_id,name==='reserve_regional_combat_tree_server_v2'?null:undefined);
   const row={receiptId:String(args.p_receipt_id),requestId:String(args.p_request_id),requestHash:String(args.p_request_hash),accountId:'account-1',characterId:String(args.p_character_id),encounterId:String(args.p_encounter_id),zoneId:String(args.p_zone_id),kind:String(args.p_encounter_kind),contentId:String(args.p_content_id),serverSeed:String(args.p_server_seed),player:JSON.parse(JSON.stringify(args.p_player_definition)),createdAtMs:1};
   reservations.set(row.receiptId,row);return structuredClone(row) as T;
  }
  if(name==='load_regional_combat_server_v1'){const id=String(args.p_receipt_id);return {reservation:structuredClone(reservations.get(id)),result:results.get(id)?structuredClone(results.get(id)):null} as T;}
  if(name==='commit_regional_combat_result_server_v1'){const id=String(args.p_receipt_id),prior=results.get(id);if(prior)return {duplicate:true,result:structuredClone(prior)} as T;const result=JSON.parse(JSON.stringify(args.p_result));results.set(id,result);return {duplicate:false,result} as T;}
  if(name==='settle_regional_gem_source_server_v1'){settlements.push({...args});return {eligible:true,duplicate:false,sourceId:String(args.p_source_id),gemItemId:null,pityTriggered:false,duplicateRecipeDust:0,regionalCatalysts:0} as T;}
  throw new Error('unexpected_rpc:'+name);
 },
 randomId:()=>ids[idIndex++],
 randomRoll:()=>0.5,
};

async function main(){
 const runtime=new OnlineRegionalCombatRuntimeV1(services);
 const started=await runtime.start('account-1',{requestId:'tyrant-0001',characterId:state.character!.id,encounterId:'REGCOM_SUN_010_BOSS'});
 const frozen=reservations.get(started.receiptId);
 assert.equal(frozen.kind,'regional_boss');
 assert.ok(frozen.player.storyBossSnapshot,'The boss reservation freezes the 2.0 story-boss snapshot');
 assert.equal(frozen.player.storyBossSnapshot.classId,'WAYFINDER');
 assert.equal(frozen.player.storyBossBalanceVersion,REGIONAL_STORY_BOSS_BALANCE_VERSION,'New reservations pin the new balance rules');
 // An already reserved, unversioned story attempt must resolve against the exact old encounter.
 const beforeCalibration=structuredClone(frozen);
 delete beforeCalibration.player.storyBossBalanceVersion;
 const oldSeed='regional:'+frozen.serverSeed+':'+frozen.receiptId;
 const oldBattle=simulateStoryBossBattle(SAND_TYRANT_PRE_CALIBRATION_ENCOUNTER,beforeCalibration.player.storyBossSnapshot,oldSeed,'story');
 const oldResolution=resolveStoryBossReservationV1(beforeCalibration,oldSeed);
 assert.equal(oldResolution?.eventDigest,createHash('sha256').update(JSON.stringify(oldBattle.events)).digest('hex'));
 assert.equal(oldResolution?.victory,oldBattle.won);
 assert.throws(()=>resolveStoryBossReservationV1({...beforeCalibration,player:{...beforeCalibration.player,storyBossBalanceVersion:'unknown'}},oldSeed),/unknown_story_boss_balance_version/);
 assert.equal(frozen.player.storyBossSnapshot.currentHp,frozen.player.storyBossSnapshot.maxHp,'The fight starts at full health');

 const resolved=await runtime.resolve('account-1',started.receiptId);
 const expected=previewSandTyrantBattle(state,'regional:'+frozen.serverSeed+':'+frozen.receiptId);
 assert.equal(resolved.result.enemyName,'The Sand Tyrant');
 assert.equal(resolved.result.enemyMaxHp,expected.bossMaxHp,'Boss health comes from the 2.0 encounter, not the legacy 16,800');
 assert.equal(resolved.result.victory,expected.won);
 assert.equal(resolved.result.durationMs,expected.durationMs);
 assert.equal(resolved.result.enemyHp,expected.finalBossHp);
 assert.equal(resolved.result.playerHp,expected.finalPlayerHp);
 assert.equal(resolved.result.victory,false,'A novice-geared level 45 no longer beats the Sand Tyrant');
 assert.equal(resolved.result.reason,'wipe');
 assert.equal(settlements.length,0,'A defeat settles no reward');
 assert.ok(resolved.result.replayCues.length>0&&resolved.result.replayCues.length<=24);
 assert.ok(resolved.result.replayCues.some(cue=>cue.type==='cast'&&cue.actorName==='The Sand Tyrant'));
 assert.equal(resolved.result.replayCues.at(-1)?.type,'wipe');

 const replay=await runtime.resolve('account-1',started.receiptId);
 assert.equal(replay.duplicate,true);
 assert.equal(replay.result.eventDigest,resolved.result.eventDigest,'Replay returns the committed result');

 // A reservation made before the 2.0 resolver carries no story snapshot and still
 // resolves on the engine it was reserved for.
 const legacy=await runtime.start('account-1',{requestId:'tyrant-0002',characterId:state.character!.id,encounterId:'REGCOM_SUN_010_BOSS'});
 const legacyPlayer=reservations.get(legacy.receiptId).player;
 const damaged=structuredClone(reservations.get(legacy.receiptId));
 delete damaged.player.storyBossSnapshot;
 assert.throws(()=>resolveStoryBossReservationV1(damaged,oldSeed),/invalid_story_boss_reservation/);
 assert.throws(()=>resolveStoryBossReservationV1({...damaged,player:{...damaged.player,storyBossBalanceVersion:'unknown'}},oldSeed),/unknown_story_boss_balance_version/);
 const savedPlayer=structuredClone(legacyPlayer);
 delete legacyPlayer.storyBossSnapshot;
 await assert.rejects(runtime.resolve('account-1',legacy.receiptId),/invalid_story_boss_reservation/);
 assert.equal(results.has(legacy.receiptId),false,'Damaged versioned receipts cannot settle');
 assert.equal(settlements.length,0,'Damaged receipts cannot award rewards');
 // Only an authentic old receipt has neither the snapshot nor a version.
 delete legacyPlayer.storyBossBalanceVersion;
 assert.ok(savedPlayer.storyBossSnapshot);
 const legacyResolved=await runtime.resolve('account-1',legacy.receiptId);
 assert.equal(legacyResolved.result.enemyMaxHp,16800,'In-flight legacy reservations keep the legacy fight');

 // Ordinary Sunscar encounters are untouched.
 const patrol=await runtime.start('account-1',{requestId:'tyrant-0003',characterId:state.character!.id,encounterId:'REGCOM_SUN_006_STANDARD'});
 assert.equal(reservations.get(patrol.receiptId).player.storyBossSnapshot,undefined);
 assert.equal((await runtime.resolve('account-1',patrol.receiptId)).result.victory,true);
 assert.deepEqual(tonicSpends,[],'Attempts without a tonic spend nothing');

 // One buff tonic per attempt: frozen into the snapshot, spent with the reservation.
 state={...state,inventory:{...state.inventory,stacks:[...state.inventory.stacks,{itemId:'GREATER_WARD_TONIC',quantity:1}]}} as GameState;
 const plain=sandTyrantPlayerSnapshot(state);
 const tonicStart=await runtime.start('account-1',{requestId:'tyrant-0004',characterId:state.character!.id,encounterId:'REGCOM_SUN_010_BOSS',tonicId:'GREATER_WARD_TONIC'});
 assert.equal(tonicStart.tonicId,'GREATER_WARD_TONIC');
 assert.deepEqual(tonicSpends,['GREATER_WARD_TONIC'],'The reservation spends exactly one tonic');
 assert.equal(state.inventory.stacks.some(row=>row.itemId==='GREATER_WARD_TONIC'),false);
 const tonicFrozen=reservations.get(tonicStart.receiptId).player;
 assert.equal(tonicFrozen.storyBossTonicId,'GREATER_WARD_TONIC');
 assert.ok(Math.abs(tonicFrozen.storyBossSnapshot.incomingDamageMultiplier-plain.incomingDamageMultiplier*.9)<1e-9,'Greater Ward Tonic cuts incoming damage by 10% in the frozen snapshot');
 // Retrying the same request after the last tonic is gone returns the original attempt.
 const tonicRetry=await runtime.start('account-1',{requestId:'tyrant-0004',characterId:state.character!.id,encounterId:'REGCOM_SUN_010_BOSS',tonicId:'GREATER_WARD_TONIC'});
 assert.equal(tonicRetry.receiptId,tonicStart.receiptId);
 assert.deepEqual(tonicSpends,['GREATER_WARD_TONIC'],'A retry spends no second tonic');
 await assert.rejects(runtime.start('account-1',{requestId:'tyrant-0004',characterId:state.character!.id,encounterId:'REGCOM_SUN_010_BOSS'}),/idempotency_key_conflict/,'A retry cannot drop or swap the tonic');
 await assert.rejects(runtime.start('account-1',{requestId:'tyrant-0005',characterId:state.character!.id,encounterId:'REGCOM_SUN_010_BOSS',tonicId:'GREATER_WARD_TONIC'}),/tonic_not_carried/,'A tonic that is not carried cannot be brought');
 await assert.rejects(runtime.start('account-1',{requestId:'tyrant-0006',characterId:state.character!.id,encounterId:'REGCOM_SUN_010_BOSS',tonicId:'RIVERHEART_DRAUGHT'}),/invalid_tonic_selection/,'Healing potions are not boss tonics');
 await assert.rejects(runtime.start('account-1',{requestId:'tyrant-0007',characterId:state.character!.id,encounterId:'REGCOM_SUN_006_STANDARD',tonicId:'GREATER_WARD_TONIC'}),/invalid_tonic_selection/,'Only the regional boss accepts a tonic');
 assert.equal(reservations.size,4,'Refused tonic requests reserve nothing');
 // The authoritative host freezes the actual saved tree in a new receipt.
 state.character!.classSkills=[{skillId:'marksmanship',xp:combatTotalXpForLevelV2(25),level:1},{skillId:'tracking',xp:0,level:1}];
 let serial=0;
 const stableRuntime=new OnlineRegionalCombatRuntimeV1({...services,statTreeAuthorityFromMs:1,randomId:()=>`00000000-0000-4000-8000-${String(++serial).padStart(12,'0')}`});
 const request={requestId:'tyrant-tree-01',characterId:state.character!.id,encounterId:'REGCOM_SUN_010_BOSS'};
 const boosted=await stableRuntime.start('account-1',request);
 const boostedFrozen=structuredClone(reservations.get(boosted.receiptId));
 assert.ok(boostedFrozen.player.storyBossSnapshot.attack>sandTyrantPlayerSnapshot(state).attack);
 treeNodes=[];gameVersion++;
 const retryTree=await stableRuntime.start('account-1',request);
 assert.equal(retryTree.receiptId,boosted.receiptId);
 assert.deepEqual(reservations.get(boosted.receiptId),boostedFrozen);
 const reset=await stableRuntime.start('account-1',{...request,requestId:'tyrant-tree-02'});
 assert.equal(reservations.get(reset.receiptId).player.storyBossSnapshot.attack,sandTyrantPlayerSnapshot(state).attack);
 console.log('PASS: actual regional start freezes confirmed stats and preserves pre-reset receipts');
 console.log('PASS Sand Tyrant regional receipt resolves on the 2.0 story-boss engine, with one server-spent buff tonic per attempt');
}
main().catch(error=>{console.error(error);process.exit(1);});
