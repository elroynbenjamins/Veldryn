import {strict as assert} from 'node:assert';
import {createCharacter,newGame,previewSandTyrantBattle} from '../../../apps/mobile/src/core/game';
import type {GameState} from '../../../apps/mobile/src/core/types';
import {OnlineRegionalCombatRuntimeV1} from '../regional-combat';
import type {GameplayServices} from '../gameplay';

// The live Sand Tyrant receipt resolves on the 2.0 story-boss engine, not the
// shared co-op engine: same reservation, cadence and reward pipeline, new fight.
let state=createCharacter(newGame(Date.UTC(2026,11,6,12)),'WAYFINDER','Tyrant Tester','male');
state={...state,character:{...state.character!,level:45,xp:1_000_000}} as GameState;
const reservations=new Map<string,any>(),results=new Map<string,any>(),settlements:Record<string,unknown>[]=[];
const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444'];
let idIndex=0;
const services:GameplayServices={
 async authenticate(){return 'account-1';},
 async rpc<T>(name:string,args:Record<string,unknown>):Promise<T>{
  if(name==='load_online_game_server_v1')return {state,version:7,serverNow:Date.UTC(2026,11,6,12),characterId:state.character!.id,walletGold:0,guildMember:false,communityProgress:{}} as T;
  if(name==='regional_combat_access_server_v1')return {allowed:true} as T;
  if(name==='reserve_regional_combat_server_v1'){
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
 delete reservations.get(legacy.receiptId).player.storyBossSnapshot;
 const legacyResolved=await runtime.resolve('account-1',legacy.receiptId);
 assert.equal(legacyResolved.result.enemyMaxHp,16800,'In-flight legacy reservations keep the legacy fight');

 // Ordinary Sunscar encounters are untouched.
 const patrol=await runtime.start('account-1',{requestId:'tyrant-0003',characterId:state.character!.id,encounterId:'REGCOM_SUN_006_STANDARD'});
 assert.equal(reservations.get(patrol.receiptId).player.storyBossSnapshot,undefined);
 assert.equal((await runtime.resolve('account-1',patrol.receiptId)).result.victory,true);
 console.log('PASS Sand Tyrant regional receipt resolves on the 2.0 story-boss engine');
}
main().catch(error=>{console.error(error);process.exit(1);});
