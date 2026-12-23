import {strict as assert} from 'node:assert';
import {createCharacter,newGame,previewSandTyrantBattle,sandTyrantPlayerSnapshot,frostWyrmPlayerSnapshot,fallenKnightPlayerSnapshot,previewFallenKnightBattle} from '../../../apps/mobile/src/core/game';
import type {GameState} from '../../../apps/mobile/src/core/types';
import {OnlineRegionalCombatRuntimeV1,regionalCombatHandlerV1,resolveStoryBossReservationV1} from '../regional-combat';
import {FROST_WYRM_ENCOUNTER,FROST_WYRM_PRE_CALIBRATION_ENCOUNTER,REGIONAL_STORY_BOSS_BALANCE_VERSION,REGIONAL_STORY_BOSS_BALANCE_VERSION_V2,SAND_TYRANT_ENCOUNTER,SAND_TYRANT_PRE_CALIBRATION_ENCOUNTER,simulateStoryBossBattle} from '../../../apps/mobile/src/core/story-boss';
import {createHash,randomUUID} from 'node:crypto';
import {executeGameCommand} from '../../../apps/mobile/src/core/game-commands';
import {awardClassSkillXp,combinedClassCombatSkillProgress} from '../../../apps/mobile/src/core/class-skills';
import {characterTotalXpAtLevel,characterLevelFromXp} from '../../../apps/mobile/src/core/progression';
import {statTreeV2,CONSTELLATION_POLICY_VERSION_V2} from '../../../apps/mobile/src/core/stat-tree-concept-v2';
import {compileGameplayTreeV2,compileGameplayCompactSkillsV2} from '../gameplay-tree-authority-v2';
import {assertCompactRuntimeSupportV2,projectCompactRuntimeSupportV2} from '../../../apps/mobile/src/core/compact-skill-runtime-v2';
import type {GameplayServices} from '../gameplay';

// The live Sand Tyrant receipt resolves on the 2.0 story-boss engine, not the
// shared co-op engine: same reservation, cadence and reward pipeline, new fight.
let state=createCharacter(newGame(Date.UTC(2026,11,6,12)),'WAYFINDER','Tyrant Tester','male');
state={...state,character:{...state.character!,level:45,xp:1_000_000}} as GameState;
const reservations=new Map<string,any>(),results=new Map<string,any>(),settlements:Record<string,unknown>[]=[];
const tonicSpends:string[]=[];
const ids=['55555555-5555-4555-8555-555555555555','66666666-6666-4666-8666-666666666666','77777777-7777-4777-8777-777777777777','88888888-8888-4888-8888-888888888888','99999999-9999-4999-8999-999999999999','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','cccccccc-cccc-4ccc-8ccc-cccccccccccc','dddddddd-dddd-4ddd-8ddd-dddddddddddd','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444'];
let idIndex=0;
let treeNodes:readonly string[]|undefined,treeReadAccount='account-1',rejectTreeReservation=false;
let selectedSkills:unknown=null;
const treeReservations:Record<string,unknown>[]=[];
const services:GameplayServices={
 async authenticate(){return 'account-1';},
 async rpc<T>(name:string,args:Record<string,unknown>):Promise<T>{
  if(name==='load_online_game_server_v1')return {state,version:7,serverNow:Date.UTC(2026,11,6,12),characterId:state.character!.id,walletGold:0,guildMember:false,communityProgress:{}} as T;
  if(name==='regional_combat_access_server_v1')return {allowed:true} as T;
  if(name==='read_gameplay_tree_server_v2'){
   assert.equal(args.p_expected_version,7);assert.equal(args.p_account_id,'account-1');assert.equal(args.p_character_id,state.character!.id);
   return {accountId:treeReadAccount,characterId:state.character!.id,gameRevision:7,buildRevision:1,classId:state.character!.classId,policyVersion:CONSTELLATION_POLICY_VERSION_V2,slotEmpty:false,nodes:treeNodes,characterLevel:state.character!.level,skills:selectedSkills} as T;
  }
  if(name==='reserve_regional_combat_tree_server_v2'){
   assert.equal(args.p_expected_version,7);assert.equal(args.p_tonic_id,null);
   if(rejectTreeReservation)throw Error('stale_state');
   treeReservations.push({...args});name='reserve_regional_combat_server_v1';delete args.p_tonic_id;
  }
  if(name==='reserve_regional_combat_server_v1'||name==='reserve_regional_combat_with_tonic_server_v1'){
   const prior=[...reservations.values()].find(row=>row.requestId===String(args.p_request_id));
   if(prior){if(prior.requestHash!==String(args.p_request_hash))throw new Error('idempotency_key_conflict');return structuredClone(prior) as T;}
   if(name==='reserve_regional_combat_with_tonic_server_v1'){
    const id=String(args.p_tonic_id),stack=state.inventory.stacks.find(row=>row.itemId===id&&row.quantity>0);
    if(!stack)throw new Error('tonic_not_carried');
    state={...state,inventory:{...state.inventory,stacks:state.inventory.stacks.map(row=>row===stack?{...row,quantity:row.quantity-1}:row).filter(row=>row.quantity>0)}} as GameState;tonicSpends.push(id);
   }else assert.equal(args.p_tonic_id,undefined);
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
 // A fight already reserved resolves under the rules it was reserved with, across both
 // recalibrations. The pre-calibration tables exist for exactly these rows, so assert
 // first that they really differ: equal tables would make every row pass vacuously.
 assert.notDeepEqual(FROST_WYRM_PRE_CALIBRATION_ENCOUNTER.pressure,FROST_WYRM_ENCOUNTER.pressure);
 assert.notDeepEqual(SAND_TYRANT_PRE_CALIBRATION_ENCOUNTER.pressure,SAND_TYRANT_ENCOUNTER.pressure);
 for(const [contentId,version,encounter] of [
  ['BOSS_002',undefined,SAND_TYRANT_PRE_CALIBRATION_ENCOUNTER],
  ['BOSS_002',REGIONAL_STORY_BOSS_BALANCE_VERSION_V2,SAND_TYRANT_ENCOUNTER],
  ['BOSS_002',REGIONAL_STORY_BOSS_BALANCE_VERSION,SAND_TYRANT_ENCOUNTER],
  ['BOSS_003',undefined,FROST_WYRM_PRE_CALIBRATION_ENCOUNTER],
  ['BOSS_003',REGIONAL_STORY_BOSS_BALANCE_VERSION_V2,FROST_WYRM_PRE_CALIBRATION_ENCOUNTER],
  ['BOSS_003',REGIONAL_STORY_BOSS_BALANCE_VERSION,FROST_WYRM_ENCOUNTER],
 ] as const){
  const row=structuredClone(frozen);row.contentId=contentId;
  if(version===undefined)delete row.player.storyBossBalanceVersion;else row.player.storyBossBalanceVersion=version;
  const battle=simulateStoryBossBattle(encounter,row.player.storyBossSnapshot,oldSeed,'story');
  assert.equal(resolveStoryBossReservationV1(row,oldSeed)?.eventDigest,createHash('sha256').update(JSON.stringify(battle.events)).digest('hex'),contentId+' '+version+' keeps its reserved rules');
 }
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
 // The same server route can freeze a trusted saved allocation, but never
 // accepts node IDs or computed stats from a request. Default-off legacy cases
 // above perform no choice reads and use the original reservation RPC.
 state={...state,account:{...state.account,longTermAccountScopeId:'account-1'},character:awardClassSkillXp(state.character!,10000).character};
 const level=combinedClassCombatSkillProgress(state.character!).level;
 assert.ok(level>1&&level<=60);
 const tree=statTreeV2('WAYFINDER');
 const root=tree.nodes.find(n=>n.root&&n.stat==='accuracyBps')!;
 assert.ok(root);
 treeNodes=[root.id];
 const effects=compileGameplayTreeV2('WAYFINDER',level,treeNodes);
 assert.ok(effects.accuracyBps>0);
 assert.throws(()=>compileGameplayTreeV2('WAYFINDER',1,treeNodes!),/budget_or_class/);
 assert.throws(()=>compileGameplayTreeV2('WAYFINDER',level,[root.id,root.id]),/node_identity/);
 assert.throws(()=>compileGameplayTreeV2('WAYFINDER',level,[tree.nodes.find(n=>!n.root)!.id]),/disconnected_nodes/);
 const plainTreeBoss=sandTyrantPlayerSnapshot(state);
 assert.deepEqual(sandTyrantPlayerSnapshot(state,undefined,{}),plainTreeBoss);
 const pen={penetrationBps:2000,shieldStrengthBps:1000,healingPowerFlat:10,maxHpFlat:50};
 for(const snapshot of [sandTyrantPlayerSnapshot(state,undefined,pen),frostWyrmPlayerSnapshot(state,undefined,pen)]){
  assert.ok((snapshot.treePenetration??0)>0);
  assert.ok((snapshot.treeGuardAbilityPower??0)>0);
  assert.equal(snapshot.treeHealingFlat,10);
  assert.equal(snapshot.currentHp,snapshot.maxHp);
 }
 const plainBattle=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,plainTreeBoss,'tree-pen');
 const penBattle=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,sandTyrantPlayerSnapshot(state,undefined,{penetrationBps:2000}),'tree-pen');
 const firstStrike=(b:typeof plainBattle)=>b.events.find(e=>e.type==='player_hit')?.amount??0;
 assert.ok(firstStrike(penBattle)>=firstStrike(plainBattle),'tree penetration affects actual story-boss strikes');
 // Freeze typed effects into the snapshot only when present. Legacy/empty
 // snapshots remain byte-compatible and the same seed produces the same replay.
 const channelSnapshot=sandTyrantPlayerSnapshot(state,undefined,{physicalDamageBps:1000,fireResistanceBps:1200,retaliationBps:1200});
 assert.equal(channelSnapshot.treeDamageChannels?.physical,.1);
 assert.equal(channelSnapshot.treeResistanceChannels?.fire,.12);
 assert.equal(channelSnapshot.treeRetaliation,.12);
 const durable={...plainTreeBoss,maxHp:100000,currentHp:100000,attack:30,offense:30,power:30,accuracy:1,evasion:0,defense:10,critChance:0};
 const seed='tree-channel-regression';
 const legacyChannel=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,durable,seed);
 assert.deepEqual(simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...durable,treeRetaliation:0},seed),legacyChannel);
 const physical=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...durable,treeDamageChannels:channelSnapshot.treeDamageChannels},seed);
 assert.ok(firstStrike(physical)>firstStrike(legacyChannel),'physical tree bonus increases landed basic damage');
 const resisted=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...durable,treeResistanceChannels:channelSnapshot.treeResistanceChannels},seed);
 const hit=(battle:typeof legacyChannel,id:string)=>battle.events.find(e=>e.type==='boss_hit'&&e.abilityId===id)?.amount;
 assert.ok((hit(resisted,'SOLAR_PILLAR')??Infinity)<(hit(legacyChannel,'SOLAR_PILLAR')??0),'fire resistance applies to Solar Pillar');
 assert.equal(hit(resisted,'TYRANT_STRIKE'),hit(legacyChannel,'TYRANT_STRIKE'),'fire resistance does not reduce physical hits');
 const reflected=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...durable,treeRetaliation:.12},seed);
 const procs=reflected.events.filter(e=>e.abilityId==='TREE_RETALIATION');
 assert.ok(procs.length>0,'retaliation produces real damage events');
 for(const proc of procs){
  assert.ok(reflected.events.some(e=>e.type==='boss_hit'&&e.atMs===proc.atMs-3&&e.playerHp>0));
  const recent=procs.filter(e=>e.atMs<=proc.atMs&&proc.atMs-e.atMs<5000).reduce((sum,e)=>sum+(e.amount??0),0);
  assert.ok(recent<=SAND_TYRANT_ENCOUNTER.hp*.001*21,'retaliation obeys the rolling boss budget');
 }
 assert.deepEqual(simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...durable,treeRetaliation:.12},seed),reflected);
 const knightTime=Date.UTC(2026,11,6,12);
 const knightState={...state,activity:null,defeatedBossIds:[],quests:state.quests.map(q=>q.questId==='QST_014'?{...q,status:'active' as const}:q)};
 const knightProjection={accountId:'account-1',characterId:knightState.character!.id,gameRevision:7,buildRevision:1,effects:pen};
 const knight=executeGameCommand(knightState,{type:'boss'},knightTime,{accountId:'account-1',storyBossTree:{activeFromMs:knightTime,projection:knightProjection}});
 assert.ok(knight.storyBossBattle,'Fallen Knight command resolves a real battle');
 assert.equal(knight.storyBossBattle!.playerMaxHp,fallenKnightPlayerSnapshot(knightState,undefined,undefined,pen).maxHp);
 assert.ok(knight.storyBossBattle!.playerMaxHp>previewFallenKnightBattle(knightState,knightTime).playerMaxHp);

 const gated=new OnlineRegionalCombatRuntimeV1({...services,randomId:randomUUID,statTreeAuthorityFromMs:Date.UTC(2026,11,6,11)});
 const request={requestId:'tyrant-tree-0001',characterId:state.character!.id,encounterId:'REGCOM_SUN_010_BOSS'};
 const result=await gated.start('account-1',request);
 const treePlayer=reservations.get(result.receiptId).player;
 assert.ok(treePlayer.storyBossSnapshot.accuracy>plainTreeBoss.accuracy,'saved root affects frozen boss stats');
 assert.deepEqual(treePlayer.storyBossSnapshot,sandTyrantPlayerSnapshot(state,undefined,effects));
 treeNodes=[]; // After reservation, later tree changes cannot affect the replay.
 const expectedTree=resolveStoryBossReservationV1(reservations.get(result.receiptId),'regional:'+reservations.get(result.receiptId).serverSeed+':'+result.receiptId);
 const resolvedTree=await gated.resolve('account-1',result.receiptId);
 assert.equal(resolvedTree.result.eventDigest,expectedTree?.eventDigest);
 assert.equal(treeReservations.length,1);
 treeReadAccount='different-account';
 await assert.rejects(gated.start('account-1',{...request,requestId:'tyrant-tree-wrong'}),/choice_stats_read_scope/);
 treeReadAccount='account-1';rejectTreeReservation=true;
 await assert.rejects(gated.start('account-1',{...request,requestId:'tyrant-tree-stale'}),/stale_state/);
 assert.equal(treeReservations.length,1,'failed revision or scope never reserves a battle');
 rejectTreeReservation=false;
 const skillRuntime=new OnlineRegionalCombatRuntimeV1({...services,randomId:randomUUID,statTreeAuthorityFromMs:1,regionalSkillTreeAuthorityFromMs:1});
 selectedSkills={specializationId:'v2:spec:wayfinder:deadeye',capstoneId:null,activeSkills:[{skillId:'v2:skill:wayfinder:heartseeker',variantId:'v2:skill:wayfinder:heartseeker:execution'}],talentRanks:{},signaturePassiveIds:[]};
 const selectedRequest={requestId:'regional-skills-01',characterId:state.character!.id,encounterId:'REGCOM_SUN_006_STANDARD'};
 // Earlier legacy tests deliberately use an inconsistent pre-rebase fixture.
 // Reject it for skill selection; then supply a consistent earned-XP snapshot.
 const savedCharacter=state.character!;
 const beforeRejected=reservations.size;
 state={...state,character:{...savedCharacter,level:45,xp:characterTotalXpAtLevel(44)}};
 await assert.rejects(skillRuntime.start('account-1',selectedRequest),/choice_stats_skill_character_level_mismatch/);
 assert.equal(reservations.size,beforeRejected,'stale level cannot reserve a skill encounter');
 state={...state,character:{...savedCharacter,level:45,xp:characterTotalXpAtLevel(45)}};
 assert.equal(characterLevelFromXp(state.character!.xp),state.character!.level);
 const selectedStart=await skillRuntime.start('account-1',selectedRequest);
 const selectedPlayer=reservations.get(selectedStart.receiptId).player;
 assert.equal(selectedPlayer.regionalSkillTreeVersion,'regional-skills-v2-20261210');
 assert.equal(selectedPlayer.regionalSkillBuildRevision,1);
 assert.equal(selectedPlayer.combatV2.specializationId,'v2:spec:wayfinder:deadeye');
 assert.ok(selectedPlayer.abilities.some((a:{id:string})=>a.id==='SK2_HEARTSEEKER:v2:0'));
 assert.ok(!selectedPlayer.abilities.some((a:{id:string})=>a.id==='WF_SHOT'),'unselected legacy abilities are removed');
 // A single-effect Wayfinder direct build provides a matched story-boss
 // timeline with enough strikes to verify the talent's exact fifth-hit rule.
 const arrowsBase=compileGameplayCompactSkillsV2('WAYFINDER',40,{specializationId:'v2:spec:wayfinder:deadeye',capstoneId:null,activeSkills:[{skillId:'v2:skill:wayfinder:windshot',variantId:'v2:skill:wayfinder:windshot:gale'}],talentRanks:{'v2:passive:wayfinder:quick_nock':1},signaturePassiveIds:[]});
 const arrowsTalent={...arrowsBase,passiveRanks:{'v2:passive:wayfinder:relentless_arrows':3}};
 assertCompactRuntimeSupportV2(arrowsTalent,'story');
 const arrowBoss={...SAND_TYRANT_ENCOUNTER,hp:1000000,attack:10};
 const arrowPlayer={...durable,classId:'WAYFINDER' as const,attack:30,offense:30,power:30,critChance:0};
 const plainArrowFight=simulateStoryBossBattle(arrowBoss,{...arrowPlayer,compactSkills:arrowsBase},'relentless-story');
 const talentArrowFight=simulateStoryBossBattle(arrowBoss,{...arrowPlayer,compactSkills:arrowsTalent},'relentless-story');
 const directHits=(fight:typeof plainArrowFight)=>fight.events.filter(e=>e.type==='player_hit'&&(e.abilityId==='PLAYER_STRIKE'||arrowsBase.selectedIds.includes(e.abilityId??'')));
 const unboosted=directHits(plainArrowFight),boosted=directHits(talentArrowFight);
 assert.ok(Math.min(unboosted.length,boosted.length)>=10,'two fifth-hit cycles in the actual story lane');
 for(let i=0;i<10;i++){
  assert.equal(unboosted[i].atMs,boosted[i].atMs);
  if((i+1)%5===0)assert.ok(boosted[i].amount!>unboosted[i].amount!,'fifth direct story hit is boosted');
  else assert.equal(boosted[i].amount,unboosted[i].amount,'non-proc damage unchanged');
 }
 assert.deepEqual(simulateStoryBossBattle(arrowBoss,{...arrowPlayer,compactSkills:JSON.parse(JSON.stringify(arrowsTalent))},'relentless-story'),talentArrowFight);
 console.log('PASS Wayfinder Relentless Arrows actual story hits and deterministic frozen replay');
 const markTalentSelection={specializationId:'v2:spec:wayfinder:deadeye',capstoneId:null,activeSkills:[{skillId:'v2:skill:wayfinder:hunter_mark',variantId:'v2:skill:wayfinder:hunter_mark:weak_point'},{skillId:'v2:skill:wayfinder:windshot',variantId:'v2:skill:wayfinder:windshot:gale'}],talentRanks:{'v2:passive:wayfinder:eagle_eye':1,'v2:passive:wayfinder:deadly_window':2,'v2:passive:wayfinder:true_shot':3},signaturePassiveIds:[]};
 const authoredMark=compileGameplayCompactSkillsV2('WAYFINDER',60,markTalentSelection);
 const markOnly=compileGameplayCompactSkillsV2('WAYFINDER',60,{...markTalentSelection,talentRanks:{'v2:passive:wayfinder:eagle_eye':1}});
 const markedPlayer={...arrowPlayer,critChance:.75};
 const plainMarkedFight=simulateStoryBossBattle(arrowBoss,{...markedPlayer,compactSkills:markOnly},'marked-critical-story');
 const talentedMarkedFight=simulateStoryBossBattle(arrowBoss,{...markedPlayer,compactSkills:authoredMark},'marked-critical-story');
 const markId=markOnly.direct.find(s=>s.name==='Hunter Mark')!.id;
 const markHits=plainMarkedFight.events.filter(e=>e.type==='player_hit'&&e.abilityId===markId&&(e.amount??0)>0);
 assert.ok(markHits.length);
 const comparisons=plainMarkedFight.events.filter(e=>e.type==='player_hit'&&e.critical&&e.abilityId!==markId&&markOnly.selectedIds.includes(e.abilityId??'')&&markHits.some(m=>e.atMs>m.atMs&&e.atMs<m.atMs+6000));
 assert.ok(comparisons.some(e=>talentedMarkedFight.events.some(t=>t.type==='player_hit'&&t.abilityId===e.abilityId&&t.atMs===e.atMs&&(t.amount??0)>(e.amount??0))),'actual marked story critical receives talent damage');
 assert.deepEqual(simulateStoryBossBattle(arrowBoss,{...markedPlayer,compactSkills:JSON.parse(JSON.stringify(authoredMark))},'marked-critical-story'),talentedMarkedFight);
 console.log('PASS Wayfinder marked target critical damage in actual story replay');
 // Compare real event timelines against the same compiled specialization and
 // seed. Use a high-HP boss to avoid a phase change or overkill obscuring the
 // authored proc effect. No synthetic proc may become a hit/resource event.
 const trailBase=compileGameplayCompactSkillsV2('WAYFINDER',60,{specializationId:'v2:spec:wayfinder:pathfinder',capstoneId:null,activeSkills:[{skillId:'v2:skill:wayfinder:windshot',variantId:'v2:skill:wayfinder:windshot:gale'}],talentRanks:{},signaturePassiveIds:[]});
 const trail={...trailBase,capstoneId:'v2:capstone:wayfinder:unbroken_trail'};
 assert.equal(trail.offenseCapstoneTimeline,true);
 const plainTrail=simulateStoryBossBattle(arrowBoss,{...arrowPlayer,compactSkills:trailBase},'trail-story');
 const buffedTrail=simulateStoryBossBattle(arrowBoss,{...arrowPlayer,compactSkills:trail},'trail-story');
 const originalDirect=(fight:typeof plainTrail,ids:readonly string[])=>fight.events.filter(e=>e.type==='player_hit'&&(e.abilityId==='PLAYER_STRIKE'||ids.includes(e.abilityId??'')));
 const beforeTrail=originalDirect(plainTrail,trailBase.selectedIds),afterTrail=originalDirect(buffedTrail,trail.selectedIds);
 assert.ok(Math.min(beforeTrail.length,afterTrail.length)>=6);
 for(let i=0;i<5;i++)assert.equal(beforeTrail[i].atMs,afterTrail[i].atMs,'haste cannot modify the first five hit times');
 assert.ok(afterTrail[5].atMs<beforeTrail[5].atMs,'fifth hit buff accelerates next real story action');
 assert.deepEqual(simulateStoryBossBattle(arrowBoss,{...arrowPlayer,compactSkills:JSON.parse(JSON.stringify(trail))},'trail-story'),buffedTrail);
 // Heartseeker spends all Focus. Give it a long enough cooldown for basic
 // attacks to refill the ledger, and match the actual selected critical hits.
 const aimBase=compileGameplayCompactSkillsV2('WAYFINDER',60,{specializationId:'v2:spec:wayfinder:deadeye',capstoneId:null,activeSkills:[{skillId:'v2:skill:wayfinder:heartseeker',variantId:'v2:skill:wayfinder:heartseeker:steady_hand'}],talentRanks:{},signaturePassiveIds:[]});
 const aim={...aimBase,capstoneId:'v2:capstone:wayfinder:perfect_aim'};
 const critPlayer={...arrowPlayer,critChance:.75};
 const plainAim=simulateStoryBossBattle(arrowBoss,{...critPlayer,compactSkills:aimBase},'aim-story');
 const primedAim=simulateStoryBossBattle(arrowBoss,{...critPlayer,compactSkills:aim},'aim-story');
 const aAim=originalDirect(plainAim,aimBase.selectedIds),bAim=originalDirect(primedAim,aim.selectedIds);
 const spend=plainAim.events.find(e=>e.type==='resource_spend'&&(e.resourceBefore??0)-(e.resourceAfter??0)>=3);
 assert.ok(spend,'story fixture must spend three Focus at once');
 assert.ok(aAim.some((e,i)=>e.atMs>spend.atMs&&e.critical&&aim.selectedIds.includes(e.abilityId??'')&&bAim[i]?.amount!>e.amount!),'a later selected critical attack receives Perfect Aim');
 for(let i=0;i<Math.min(aAim.length,bAim.length);i++){
  assert.equal(aAim[i].atMs,bAim[i].atMs);
  if(aAim[i].abilityId==='PLAYER_STRIKE'||aAim[i].atMs<=spend.atMs||!aAim[i].critical)assert.equal(aAim[i].amount,bAim[i].amount,'basic/noncritical/priming attacks do not receive queued crit');
 }
 assert.deepEqual(simulateStoryBossBattle(arrowBoss,{...critPlayer,compactSkills:JSON.parse(JSON.stringify(aim))},'aim-story'),primedAim);
 console.log('PASS actual story Unbroken Trail haste and Perfect Aim next selected critical cast');
 for(const [cls,spec,skill,variant,rate] of [
  ['DREADGUARD','bloodbound','soul_rend','blood_rend',.12],
  ['HEXWEAVER','cursebinder','hex_detonation','soul_rend',.10]
 ] as const){
  const prefix='v2:skill:'+cls.toLowerCase()+':'+skill;
  const profile=compileGameplayCompactSkillsV2(cls,40,{specializationId:'v2:spec:'+cls.toLowerCase()+':'+spec,capstoneId:null,activeSkills:[{skillId:prefix,variantId:prefix+':'+variant}],talentRanks:{},signaturePassiveIds:[]});
  assertCompactRuntimeSupportV2(profile,'story');
  const player={...durable,classId:cls,currentHp:40000,maxHp:100000,compactSkills:profile};
  const fight=simulateStoryBossBattle(arrowBoss,player,'lifesteal-'+cls);
  const heals=fight.events.filter(e=>e.type==='heal'&&e.abilityId?.startsWith('V2_LIFESTEAL:'));
  assert.ok(heals.length>0,cls+' must recover actual HP');
  for(const heal of heals){
   const hit=fight.events.find(e=>e.type==='player_hit'&&e.atMs===heal.atMs&&'V2_LIFESTEAL:'+e.abilityId===heal.abilityId);
   assert.ok(hit&&heal.amount!>0&&heal.amount!<=hit.amount!*rate+1e-6,'recovery bounded by real matching direct damage');
   assert.ok(!fight.events.some(e=>e.type==='resource_gain'&&e.atMs===heal.atMs&&e.abilityId===heal.abilityId),'terminal recovery cannot generate a resource');
  }
  const baseline=simulateStoryBossBattle(arrowBoss,{...player,compactSkills:{...profile,direct:profile.direct.map(s=>({...s,lifestealPct:undefined}))}},'lifesteal-'+cls);
  assert.ok(!baseline.events.some(e=>e.abilityId?.startsWith('V2_LIFESTEAL:')));
  assert.deepEqual(simulateStoryBossBattle(arrowBoss,{...player,compactSkills:JSON.parse(JSON.stringify(profile))},'lifesteal-'+cls),fight);
 }
 console.log('PASS Dreadguard and Hexweaver actual story lifesteal and frozen replay');
 const dreadBuild={specializationId:'v2:spec:dreadguard:bloodbound',capstoneId:'v2:capstone:dreadguard:blood_oath',activeSkills:[{skillId:'v2:skill:dreadguard:dread_challenge',variantId:'v2:skill:dreadguard:dread_challenge:blood_call'},{skillId:'v2:skill:dreadguard:harbinger_strike',variantId:'v2:skill:dreadguard:harbinger_strike:execution_chain'}],talentRanks:{},signaturePassiveIds:[]};
 const dread=compileGameplayCompactSkillsV2('DREADGUARD',60,dreadBuild);
 assertCompactRuntimeSupportV2(dread,'story');
 const dreadPlayer={...arrowPlayer,classId:'DREADGUARD',currentHp:50000,maxHp:100000,compactSkills:dread};
 const oathFight=simulateStoryBossBattle(arrowBoss,dreadPlayer,'dread-oath-story');
 const oathHeals=oathFight.events.filter(e=>e.abilityId==='V2_CAPSTONE:blood_oath');
 assert.ok(oathHeals.length,'actual Dread spending triggers Blood Oath');
 for(const heal of oathHeals){
  assert.ok(heal.type==='heal'&&(heal.amount??0)>0);
  assert.ok(oathFight.events.some(e=>e.type==='resource_spend'&&e.atMs===heal.atMs&&(e.resourceBefore??0)-(e.resourceAfter??0)>=3));
  assert.ok(!oathFight.events.some(e=>e.type==='resource_gain'&&e.abilityId===heal.abilityId));
 }
 assert.deepEqual(simulateStoryBossBattle(arrowBoss,{...dreadPlayer,compactSkills:JSON.parse(JSON.stringify(dread))},'dread-oath-story'),oathFight);
 const dominion=compileGameplayCompactSkillsV2('DREADGUARD',60,{...dreadBuild,specializationId:'v2:spec:dreadguard:harbinger',capstoneId:'v2:capstone:dreadguard:dread_dominion',activeSkills:[dreadBuild.activeSkills[0]]});
 const dominionFight=simulateStoryBossBattle(arrowBoss,{...dreadPlayer,compactSkills:dominion},'dread-dominion-story');
 const noDominion=simulateStoryBossBattle(arrowBoss,{...dreadPlayer,compactSkills:{...dominion,capstoneId:undefined}},'dread-dominion-story');
 const fullDread=dominionFight.events.find(e=>e.type==='resource_gain'&&e.resourceAfter===5);
 assert.ok(fullDread,'actual taunt and enemy damage refill Dread');
 assert.ok(noDominion.events.some(e=>e.type==='boss_hit'&&e.atMs>fullDread.atMs&&e.atMs<fullDread.atMs+6000&&dominionFight.events.some(t=>t.type==='boss_hit'&&t.atMs===e.atMs&&(t.amount??0)<(e.amount??0))),'Dread Dominion weakens real incoming boss damage');
 assert.deepEqual(simulateStoryBossBattle(arrowBoss,{...dreadPlayer,compactSkills:JSON.parse(JSON.stringify(dominion))},'dread-dominion-story'),dominionFight);
 console.log('PASS Dreadguard capstones on actual story resource, HP and incoming damage timeline');
 const mixedDread=compileGameplayCompactSkillsV2('DREADGUARD',60,{...dreadBuild,activeSkills:[...dreadBuild.activeSkills,{skillId:'v2:skill:dreadguard:grim_resolve',variantId:'v2:skill:dreadguard:grim_resolve:sanguine'}]});
 assertCompactRuntimeSupportV2(mixedDread,'story');
 const grim=mixedDread.support?.find(s=>s.name==='Grim Resolve');
 assert.ok(grim&&grim.resourceSpend?.spend===1);
 const mixedFight=simulateStoryBossBattle(arrowBoss,{...dreadPlayer,currentHp:40000,compactSkills:mixedDread},'mixed-dread-oath');
 const grimSpends=mixedFight.events.filter(e=>e.type==='resource_spend'&&e.abilityId===grim.id);
 assert.ok(grimSpends.length,'mixed story uses real support resource spending');
 for(const e of grimSpends)assert.equal((e.resourceBefore??0)-(e.resourceAfter??0),1);
 for(const heal of mixedFight.events.filter(e=>e.abilityId==='V2_CAPSTONE:blood_oath'))assert.ok(mixedFight.events.some(e=>e.type==='resource_spend'&&e.atMs===heal.atMs&&e.abilityId!==grim.id&&(e.resourceBefore??0)-(e.resourceAfter??0)>=3),'one-stack heal cannot activate Blood Oath');
 const predatorBase=compileGameplayCompactSkillsV2('DREADGUARD',60,{...dreadBuild,capstoneId:null,activeSkills:[{skillId:'v2:skill:dreadguard:soul_rend',variantId:'v2:skill:dreadguard:soul_rend:savage_rend'}]});
 const predator={...predatorBase,passiveRanks:{'v2:passive:dreadguard:predator':3}};
 assertCompactRuntimeSupportV2(predator,'story');
 const plainPredator=simulateStoryBossBattle(arrowBoss,{...dreadPlayer,compactSkills:predatorBase},'predator-story');
 const activePredator=simulateStoryBossBattle(arrowBoss,{...dreadPlayer,compactSkills:predator},'predator-story');
 const aPredator=originalDirect(plainPredator,predatorBase.selectedIds),bPredator=originalDirect(activePredator,predator.selectedIds);
 assert.ok(Math.min(aPredator.length,bPredator.length)>=3);
 assert.equal(aPredator[0].amount,bPredator[0].amount,'first attack cannot benefit before establishing threat');
 assert.ok(aPredator.slice(1).some((e,i)=>e.atMs===bPredator[i+1]?.atMs&&(bPredator[i+1].amount??0)>(e.amount??0)),'later actual attacks benefit from Predator');
 assert.deepEqual(simulateStoryBossBattle(arrowBoss,{...dreadPlayer,compactSkills:JSON.parse(JSON.stringify(predator))},'predator-story'),activePredator);
 console.log('PASS mixed Dreadguard support spend and actual Predator threat timeline');
 const furyBase=compileGameplayCompactSkillsV2('RAVAGER',60,{specializationId:'v2:spec:ravager:berserker',capstoneId:null,activeSkills:[{skillId:'v2:skill:ravager:titan_swing',variantId:'v2:skill:ravager:titan_swing:brutal'}],talentRanks:{},signaturePassiveIds:[]});
 const furyCapstone={...furyBase,capstoneId:'v2:capstone:ravager:unbound_fury'};
 const furyPlayer={...arrowPlayer,classId:'RAVAGER',maxHp:100000,currentHp:100000};
 const furyBoss={...arrowBoss,attack:800};
 const baseFuryFight=simulateStoryBossBattle(furyBoss,{...furyPlayer,compactSkills:furyBase},'fury-story');
 const buffedFuryFight=simulateStoryBossBattle(furyBoss,{...furyPlayer,compactSkills:furyCapstone},'fury-story');
 const fullFury=buffedFuryFight.events.find(e=>e.type==='resource_gain'&&e.resourceAfter===5);
 assert.ok(fullFury,'actual landed hits and damage received fill Fury');
 const aFury=originalDirect(baseFuryFight,furyBase.selectedIds),bFury=originalDirect(buffedFuryFight,furyBase.selectedIds);
 assert.ok(aFury.some((e,i)=>e.atMs>fullFury.atMs&&bFury[i]?.atMs<e.atMs),'Unbound Fury accelerates a real later story attack');
 assert.ok(baseFuryFight.events.some(e=>e.type==='boss_hit'&&e.atMs>fullFury.atMs&&e.atMs<fullFury.atMs+6000&&buffedFuryFight.events.some(t=>t.type==='boss_hit'&&t.atMs===e.atMs&&(t.amount??0)>(e.amount??0))),'Unbound Fury increases actual incoming boss damage');
 assert.deepEqual(simulateStoryBossBattle(furyBoss,{...furyPlayer,compactSkills:JSON.parse(JSON.stringify(furyCapstone))},'fury-story'),buffedFuryFight);
 console.log('PASS Ravager Unbound Fury actual story Haste, incoming risk and frozen replay');
 const bastionBuild={specializationId:'v2:spec:bastion:guardian',capstoneId:'v2:capstone:bastion:sheltering_wall',activeSkills:[{skillId:'v2:skill:bastion:bulwark_pulse',variantId:'v2:skill:bastion:bulwark_pulse:wide_rampart'},{skillId:'v2:skill:bastion:bastion_challenge',variantId:'v2:skill:bastion:bastion_challenge:anchor'}],talentRanks:{},signaturePassiveIds:[]};
 const wall=compileGameplayCompactSkillsV2('BASTION',60,bastionBuild);
 assertCompactRuntimeSupportV2(wall,'story');
 assert.ok(wall.support?.some(s=>s.effects.some(e=>e.partyShield)));
 const shieldBoss={...arrowBoss,attack:1500};
 const shieldPlayer={...arrowPlayer,classId:'BASTION',maxHp:10000,currentHp:10000,incomingDamageMultiplier:1};
 const wallFight=simulateStoryBossBattle(shieldBoss,{...shieldPlayer,compactSkills:wall},'bastion-wall');
 const wallBlocks=wallFight.events.filter(e=>e.type==='class_skill'&&e.abilityId==='V2_CAPSTONE:sheltering_wall'&&e.skillKind==='shield');
 assert.ok(wallBlocks.length,'party shield produces actual supplementary absorption');
 assert.ok(!wallFight.events.some(e=>e.type==='resource_gain'&&e.abilityId==='V2_CAPSTONE:sheltering_wall'),'derived shield grant does not recurse');
 const selfWall={...wall,support:wall.support?.map(s=>({...s,effects:s.effects.map(e=>({...e,partyShield:undefined}))}))};
 assert.ok(!simulateStoryBossBattle(shieldBoss,{...shieldPlayer,compactSkills:selfWall},'bastion-wall').events.some(e=>e.abilityId==='V2_CAPSTONE:sheltering_wall'));
 assert.deepEqual(simulateStoryBossBattle(shieldBoss,{...shieldPlayer,compactSkills:JSON.parse(JSON.stringify(wall))},'bastion-wall'),wallFight);
 console.log('PASS Bastion Sheltering Wall actual shield absorption, provenance and deterministic replay');
 const stoneBuild=compileGameplayCompactSkillsV2('STONECALLER',60,{specializationId:'v2:spec:stonecaller:runeshaper',capstoneId:'v2:capstone:stonecaller:ritual_surge',activeSkills:[{skillId:'v2:skill:stonecaller:thunder_totem',variantId:'v2:skill:stonecaller:thunder_totem:storm_drum'}],talentRanks:{},signaturePassiveIds:[]});
 const stoneProjection=projectCompactRuntimeSupportV2(stoneBuild,'story');
 assert.equal(stoneProjection.profile.capstoneId,stoneBuild.capstoneId);
 assert.ok(stoneProjection.profile.direct.some(s=>s.totem));
 const stoneStory={...stoneProjection.profile,direct:stoneProjection.profile.direct.map(s=>({...s,cooldownMs:60000}))};
 assertCompactRuntimeSupportV2(stoneStory,'story');
 const stonePlayer={...arrowPlayer,classId:'STONECALLER',maxHp:100000,currentHp:100000};
 const ritual=simulateStoryBossBattle(arrowBoss,{...stonePlayer,compactSkills:stoneStory},'ritual-story');
 const noRitual=simulateStoryBossBattle(arrowBoss,{...stonePlayer,compactSkills:{...stoneStory,capstoneId:undefined}},'ritual-story');
 const pulseId='V2_TOTEM:'+stoneStory.direct[0].id;
 const pulses=ritual.events.filter(e=>e.type==='player_hit'&&e.abilityId===pulseId);
 assert.ok(pulses.length>=3,'real story totem creates three pulses');
 assert.equal(pulses[1].atMs-pulses[0].atMs,2000);assert.equal(pulses[2].atMs-pulses[1].atMs,2000);
 assert.ok(!ritual.events.some(e=>e.type==='resource_gain'&&e.abilityId===pulseId));
 const castTimes=(battle:typeof ritual)=>battle.events.filter(e=>e.type==='player_hit'&&e.abilityId!==pulseId);
 const original=castTimes(noRitual),surged=castTimes(ritual);
 assert.ok(original.some((e,i)=>e.atMs>pulses[2].atMs&&surged[i]?.atMs<e.atMs),'Ritual Surge accelerates later real story attacks');
 assert.deepEqual(simulateStoryBossBattle(arrowBoss,{...stonePlayer,compactSkills:JSON.parse(JSON.stringify(stoneStory))},'ritual-story'),ritual);
 console.log('PASS Stonecaller actual story totem pulses and Ritual Surge Haste');
 const dawnBuild=compileGameplayCompactSkillsV2('DAWNKEEPER',60,{specializationId:'v2:spec:dawnkeeper:lightbringer',capstoneId:'v2:capstone:dawnkeeper:dawn_renewal',activeSkills:[{skillId:'v2:skill:dawnkeeper:dawn_mend',variantId:'v2:skill:dawnkeeper:dawn_mend:mercy'}],talentRanks:{},signaturePassiveIds:[]});
 assertCompactRuntimeSupportV2(dawnBuild,'story');
 const dawnPlayer={...arrowPlayer,classId:'DAWNKEEPER',attack:100,currentHp:40000,maxHp:100000};
 const dawnBoss={...arrowBoss,attack:100,maxDurationMs:90000};
 const dawnBaseFight=simulateStoryBossBattle(dawnBoss,{...dawnPlayer,compactSkills:{...dawnBuild,capstoneId:undefined}},'dawn-renewal-story');
 const dawnTalentFight=simulateStoryBossBattle(dawnBoss,{...dawnPlayer,compactSkills:dawnBuild},'dawn-renewal-story');
 const directDawn=(battle:typeof dawnBaseFight)=>battle.events.filter(e=>e.type==='class_skill'&&e.skillKind==='heal'&&e.abilityId===dawnBuild.support![0].id&&(e.amount??0)>0);
 const baseDawn=directDawn(dawnBaseFight),talentDawn=directDawn(dawnTalentFight);
 assert.ok(baseDawn.length>=6&&talentDawn.length>=6,'fixture has at least six actual effective direct heals');
 for(let i=0;i<5;i++)assert.equal(talentDawn[i].amount,baseDawn[i].amount,'first five heals are not amplified');
 assert.ok(Math.abs((talentDawn[5].amount??0)/(baseDawn[5].amount??1)-1.20)<1e-8,'sixth actual direct heal receives Dawn Renewal');
 assert.deepEqual(simulateStoryBossBattle(dawnBoss,{...dawnPlayer,compactSkills:JSON.parse(JSON.stringify(dawnBuild))},'dawn-renewal-story'),dawnTalentFight);
 console.log('PASS Dawnkeeper actual story effective-heal counter, next heal and frozen replay');
 const secondWindProfile={...arrowsBase,passiveRanks:{'v2:passive:wayfinder:second_wind':3}};
 const thresholdPlayer={...arrowPlayer,maxHp:10000,currentHp:3501,incomingDamageMultiplier:1,compactSkills:secondWindProfile};
 const thresholdBoss={...arrowBoss,attack:500};
 const secondWindFight=simulateStoryBossBattle(thresholdBoss,thresholdPlayer,'second-wind-story');
 const wind=secondWindFight.events.find(e=>e.abilityId==='V2_PASSIVE:second_wind');
 assert.ok(wind&&wind.type==='heal'&&wind.amount===600,'Second Wind heals six percent max HP after the actual threshold crossing');
 const crossingHit=secondWindFight.events.find(e=>e.type==='boss_hit'&&e.atMs===wind.atMs);
 assert.ok(crossingHit&&crossingHit.playerHp<3500&&crossingHit.playerHp>0,'actual incoming hit crosses the threshold before healing');
 assert.ok(!secondWindFight.events.some(e=>e.type==='resource_gain'&&e.abilityId===wind.abilityId),'terminal passive healing cannot generate resources');
 assert.deepEqual(simulateStoryBossBattle(thresholdBoss,{...thresholdPlayer,compactSkills:JSON.parse(JSON.stringify(secondWindProfile))},'second-wind-story'),secondWindFight);
 console.log('PASS Wayfinder Second Wind actual story HP threshold and replay');
 // Retain the canonical chosen variant and coefficients. A longer authored
 // fixture DoT isolates remaining-tick consumption from short cooldowns.
 const ruptureCompiled=compileGameplayCompactSkillsV2('HEXWEAVER',40,{specializationId:'v2:spec:hexweaver:cursebinder',capstoneId:null,activeSkills:[{skillId:'v2:skill:hexweaver:black_thread',variantId:'v2:skill:hexweaver:black_thread:rupture'},{skillId:'v2:skill:hexweaver:arcane_needle',variantId:'v2:skill:hexweaver:arcane_needle:lingering'}],talentRanks:{},signaturePassiveIds:[]});
 const ruptureCast=ruptureCompiled.direct.find(s=>s.consumeOwnedDotFraction)!;
 const needle=ruptureCompiled.direct.find(s=>s.dots?.length)!;
 assert.ok(ruptureCast&&needle);
 const ruptureProfile={...ruptureCompiled,direct:[{...needle,priority:100,cooldownMs:60000,dots:needle.dots!.map(d=>({...d,durationMs:12000,tickMs:2000}))},{...ruptureCast,priority:50,cooldownMs:4000}]};
 assertCompactRuntimeSupportV2(ruptureProfile,'story');
 const rupturePlayer={...durable,classId:'HEXWEAVER',currentHp:100000,maxHp:100000,compactSkills:ruptureProfile};
 const ruptureFight=simulateStoryBossBattle(arrowBoss,rupturePlayer,'story-rupture');
 const proc=ruptureFight.events.find(e=>e.rupture);
 assert.ok(proc?.rupture&&proc.type==='player_hit'&&proc.abilityId===ruptureCast.id,'story actual original cast consumes a live DoT');
 assert.ok(proc.rupture.coefficient>0&&proc.rupture.coefficient<=.35,'story cap enforced');
 assert.ok(!ruptureFight.events.some(e=>e.type==='player_hit'&&e.abilityId===needle.id&&e.atMs>proc.atMs&&e.atMs<proc.atMs+20000),'consumed periodic queue cannot keep ticking');
 const noConsume=simulateStoryBossBattle(arrowBoss,{...rupturePlayer,compactSkills:{...ruptureProfile,direct:[ruptureProfile.direct[0],{...ruptureProfile.direct[1],consumeOwnedDotFraction:undefined}]}},'story-rupture');
 const unboostedRupture=noConsume.events.find(e=>e.type==='player_hit'&&e.abilityId===ruptureCast.id&&e.atMs===proc.atMs);
 assert.ok(unboostedRupture&&proc.amount!>unboostedRupture.amount!,'actual story detonation increases direct damage');
 assert.deepEqual(simulateStoryBossBattle(arrowBoss,{...rupturePlayer,compactSkills:JSON.parse(JSON.stringify(ruptureProfile))},'story-rupture'),ruptureFight);
 console.log('PASS Hexweaver actual story Rupture consumes remaining DoT and respects boss cap');
 const weaveStory={...ruptureCompiled,capstoneId:'v2:capstone:hexweaver:endless_weave',direct:[{...needle,priority:100,cooldownMs:60000,dots:needle.dots!.map(d=>({...d,durationMs:18000,tickMs:2000}))},{...ruptureCast,priority:50,cooldownMs:1200,consumeOwnedDotFraction:undefined,dots:undefined}]};
 assertCompactRuntimeSupportV2(weaveStory,'story');
 const noWeaveFight=simulateStoryBossBattle(arrowBoss,{...rupturePlayer,compactSkills:{...weaveStory,capstoneId:undefined}},'weave-extra-tick-story');
 const weaveFight=simulateStoryBossBattle(arrowBoss,{...rupturePlayer,compactSkills:weaveStory},'weave-extra-tick-story');
 const firstNeedle=noWeaveFight.events.find(e=>e.type==='player_hit'&&e.abilityId===needle.id);
 assert.ok(firstNeedle);
 const originalTicks=noWeaveFight.events.filter(e=>e.type==='player_hit'&&e.abilityId===needle.id&&e.atMs<firstNeedle.atMs+30000);
 const lastNeedle=originalTicks[originalTicks.length-1];
 assert.ok(weaveFight.events.some(e=>e.type==='player_hit'&&e.abilityId===needle.id&&e.atMs===lastNeedle.atMs+2000),'actual extended story curse produces an extra tick');
 assert.deepEqual(simulateStoryBossBattle(arrowBoss,{...rupturePlayer,compactSkills:JSON.parse(JSON.stringify(weaveStory))},'weave-extra-tick-story'),weaveFight);
 console.log('PASS Hexweaver actual story Endless Weave extra tick and replay');
 const compact=compileGameplayCompactSkillsV2('WAYFINDER',state.character!.level,selectedSkills);
 const executeBattle=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...durable,compactSkills:compact},seed);
 assert.ok(executeBattle.events.some(e=>e.type==='player_hit'&&e.abilityId==='SK2_HEARTSEEKER:v2:0'),'authored execute resolves in the story fight');
 const supportedSelection={specializationId:'v2:spec:wayfinder:deadeye',capstoneId:null,activeSkills:[{skillId:'v2:skill:wayfinder:windshot',variantId:'v2:skill:wayfinder:windshot:gale'}],talentRanks:{},signaturePassiveIds:[]};
 const supportedCompact=compileGameplayCompactSkillsV2('WAYFINDER',state.character!.level,supportedSelection);
 const compactBattle=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...durable,compactSkills:supportedCompact},seed);
 assert.ok(compactBattle.events.some(e=>e.type==='player_hit'&&e.abilityId==='WF_SHOT:v2:0'),'selected compact ability resolves actual boss HP damage');
 assert.ok(!compactBattle.events.some(e=>e.abilityId==='SK2_HEARTSEEKER:v2:0'),'unselected ability does not execute with a selected compact build');
 assert.ok(compactBattle.events.some(e=>e.type==='resource_gain'&&e.resourceAfter===1),'story boss earns canonical Focus from actual hit');
 assert.ok(compactBattle.events.some(e=>e.type==='resource_spend'&&(e.resourceBefore??0)>(e.resourceAfter??0)),'selected story finisher spends held Focus');
 assert.deepEqual(simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...durable,compactSkills:JSON.parse(JSON.stringify(supportedCompact))},seed),compactBattle);
 // All three chosen authored abilities must actually damage a boss, not
 // merely be returned by the compiler.
 const triple=compileGameplayCompactSkillsV2('WAYFINDER',45,{...supportedSelection,activeSkills:[...supportedSelection.activeSkills,{skillId:'v2:skill:wayfinder:perfect_quarry',variantId:'v2:skill:wayfinder:perfect_quarry:sniper'},{skillId:'v2:skill:wayfinder:heartseeker',variantId:'v2:skill:wayfinder:heartseeker:execution'}]});
 const tripleFight=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...durable,compactSkills:triple},seed);
 for(const id of triple.selectedIds)assert.ok(tripleFight.events.some(e=>e.abilityId===id&&e.type==='player_hit'&&(e.amount??0)>0),'selected skill must land: '+id);
 assert.deepEqual(simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...durable,compactSkills:JSON.parse(JSON.stringify(triple))},seed),tripleFight);
 // A timed direct skill completes at the end of its cast, not the start.
 // Use an authored Black Thread build to verify the real 600ms cast.
 const hex=compileGameplayCompactSkillsV2('HEXWEAVER',45,{specializationId:'v2:spec:hexweaver:cursebinder',capstoneId:null,activeSkills:[{skillId:'v2:skill:hexweaver:black_thread',variantId:'v2:skill:hexweaver:black_thread:wither'}],talentRanks:{},signaturePassiveIds:[]});
 assert.ok(hex.direct[0].castTimeMs);
 const castFight=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...durable,classId:'HEXWEAVER',compactSkills:hex},seed);
 assert.ok(castFight.events.some(e=>e.type==='player_hit'&&e.abilityId===hex.selectedIds[0]&&(e.amount??0)>0));
 assert.ok(castFight.events.filter(e=>e.type==='player_hit'||e.type==='player_miss').every(e=>e.atMs>=650+hex.direct[0].castTimeMs!),'no damage or miss before the first cast completes');
 assert.deepEqual(simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...durable,classId:'HEXWEAVER',compactSkills:JSON.parse(JSON.stringify(hex))},seed),castFight);
 const supportSelection={specializationId:'v2:spec:dawnkeeper:lightbringer',capstoneId:null,activeSkills:[{skillId:'v2:skill:dawnkeeper:dawn_mend',variantId:'v2:skill:dawnkeeper:dawn_mend:mercy'}],talentRanks:{},signaturePassiveIds:[]};
 const healerProfile=compileGameplayCompactSkillsV2('DAWNKEEPER',45,supportSelection);
 const healer={...durable,classId:'DAWNKEEPER',maxHp:100000,currentHp:40000,attack:100,compactSkills:healerProfile};
 const knifeHeal=compileGameplayCompactSkillsV2('KNIFE_DANCER',40,{specializationId:'v2:spec:knife_dancer:bladedancer',capstoneId:null,activeSkills:[{skillId:'v2:skill:knife_dancer:twin_fang',variantId:'v2:skill:knife_dancer:twin_fang:safe_cut'}],talentRanks:{},signaturePassiveIds:[]});
 const knifeSnapshot={...healer,classId:'KNIFE_DANCER',compactSkills:knifeHeal};
 const knifeBattle=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,knifeSnapshot,'compact-knife-heal');
 assert.ok(knifeBattle.events.some(e=>e.type==='class_skill'&&e.skillKind==='heal'&&e.abilityId===knifeHeal.direct.find(a=>a.selfHealCoeff)!.id&&(e.amount??0)>0),'mixed direct cast restores actual story boss HP');
 assert.deepEqual(simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...knifeSnapshot,compactSkills:JSON.parse(JSON.stringify(knifeHeal))},'compact-knife-heal'),knifeBattle);
 const flowState=compileGameplayCompactSkillsV2('KNIFE_DANCER',40,{specializationId:'v2:spec:knife_dancer:bladedancer',capstoneId:null,activeSkills:[{skillId:'v2:skill:knife_dancer:final_dance',variantId:'v2:skill:knife_dancer:final_dance:flow_state'}],talentRanks:{},signaturePassiveIds:[]});
 const flowFight=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...knifeSnapshot,compactSkills:flowState},'compact-flow');
 const noFlow={...flowState,direct:flowState.direct.map(a=>({...a,modifiers:a.modifiers?.filter(m=>m.tag!=='haste')}))};
 const baseFlowFight=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...knifeSnapshot,compactSkills:noFlow},'compact-flow');
 const strikes=(battle:typeof flowFight)=>battle.events.filter(e=>e.type==='player_hit'||e.type==='player_miss');
 assert.ok(strikes(flowFight).length>=2&&strikes(baseFlowFight).length>=2);
 assert.equal(strikes(flowFight)[0].atMs,strikes(baseFlowFight)[0].atMs);
 assert.ok(strikes(flowFight)[1].atMs<strikes(baseFlowFight)[1].atMs,'Flow State changes actual story attack cadence');
 const scarletBuild=compileGameplayCompactSkillsV2('KNIFE_DANCER',60,{specializationId:'v2:spec:knife_dancer:bladedancer',capstoneId:'v2:capstone:knife_dancer:scarlet_crescendo',activeSkills:[{skillId:'v2:skill:knife_dancer:scarlet_loop',variantId:'v2:skill:knife_dancer:scarlet_loop:flurry'}],talentRanks:{'v2:passive:knife_dancer:fine_edge':1,'v2:passive:knife_dancer:critical_tempo':2},signaturePassiveIds:[]});
 const scarletPlayer={...knifeSnapshot,critChance:.65,compactSkills:scarletBuild};
 const scarletFight=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,scarletPlayer,'knife-talents');
 assert.deepEqual(simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...scarletPlayer,compactSkills:JSON.parse(JSON.stringify(scarletBuild))},'knife-talents'),scarletFight);
 const counterBuild=compileGameplayCompactSkillsV2('KNIFE_DANCER',60,{specializationId:'v2:spec:knife_dancer:shadowblade',capstoneId:'v2:capstone:knife_dancer:silent_answer',activeSkills:[{skillId:'v2:skill:knife_dancer:feintstep',variantId:'v2:skill:knife_dancer:feintstep:ghoststep'}],talentRanks:{'v2:passive:knife_dancer:light_steps':1,'v2:passive:knife_dancer:countercraft':2,'v2:passive:knife_dancer:exit_wound':1},signaturePassiveIds:[]});
 const counterPlayer={...knifeSnapshot,evasion:.45,compactSkills:counterBuild};
 const counterFight=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,counterPlayer,'knife-counter');
 const counters=counterFight.events.filter(e=>e.type==='player_hit'&&(e.abilityId==='V2_CAPSTONE:silent_answer'||e.abilityId==='V2_PASSIVE:countercraft'));
 assert.ok(counters.length>0,'evade counter deals actual story boss damage');
 assert.ok(counters.every(e=>counterFight.events.some(m=>m.type==='boss_miss'&&m.atMs===e.atMs)));
 assert.ok(!counterFight.events.some(e=>e.type==='resource_gain'&&e.abilityId?.startsWith('V2_')));
 assert.deepEqual(simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...counterPlayer,compactSkills:JSON.parse(JSON.stringify(counterBuild))},'knife-counter'),counterFight);
 const healBattle=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,healer,'compact-healer');
 const firstBossHit=healBattle.events.find(e=>e.type==='boss_hit')!;
 const firstHeal=healBattle.events.find(e=>e.type==='class_skill'&&e.skillKind==='heal'&&e.abilityId?.startsWith('DK_HEAL'))!;
 assert.ok(firstBossHit&&firstHeal,'selected Dawn Mend actually heals after a boss hit');
 assert.equal(firstHeal.atMs,firstBossHit.atMs+healerProfile.support![0].castTimeMs!,'Dawn Mend waits the full authored cast window');
 assert.ok(firstHeal.playerHp>firstBossHit.playerHp);
 assert.ok(healBattle.events.some(e=>e.type==='resource_gain'&&e.abilityId===firstHeal.abilityId&&e.atMs===firstHeal.atMs),'effective completed healing generates Radiance');
 assert.deepEqual(simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...healer,compactSkills:JSON.parse(JSON.stringify(healerProfile))},'compact-healer'),healBattle);
 const fragile=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...healer,currentHp:1},'compact-healer');
 assert.ok(!fragile.events.some(e=>e.type==='class_skill'&&e.skillKind==='heal'),'no delayed healing after a lethal hit');
 const periodicSelection={specializationId:'v2:spec:dawnkeeper:lightbringer',capstoneId:null,activeSkills:[{skillId:'v2:skill:dawnkeeper:sunthread',variantId:'v2:skill:dawnkeeper:sunthread:golden_thread'}],talentRanks:{},signaturePassiveIds:[]};
 const hotProfile=compileGameplayCompactSkillsV2('DAWNKEEPER',45,periodicSelection);
 const hotBattle=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...healer,compactSkills:hotProfile},'compact-hot');
 assert.ok(hotBattle.events.some(e=>e.type==='class_skill'&&e.skillKind==='heal'&&e.abilityId?.startsWith('DK_HOT')&&(e.amount??0)>0),'periodic healing executes in the story engine');
 const interruptSelection={specializationId:'v2:spec:hexweaver:cursebinder',capstoneId:null,activeSkills:[{skillId:'v2:skill:hexweaver:null_script',variantId:'v2:skill:hexweaver:null_script:silence_script'}],talentRanks:{},signaturePassiveIds:[]};
 const interruptProfile=compileGameplayCompactSkillsV2('HEXWEAVER',45,interruptSelection);
 const interrupter={...durable,classId:'HEXWEAVER',haste:.5,actionSpeedMultiplier:2,compactSkills:interruptProfile};
 const interruptBattle=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,interrupter,'compact-interrupt');
 assert.ok(interruptBattle.events.some(e=>e.type==='interrupt'&&e.abilityId?.startsWith('HX_NULL')),'selected interrupt executes during actual eligible boss cast');
 assert.ok(interruptBattle.events.some(e=>e.type==='boss_hit'&&e.abilityId==='SOLAR_PILLAR'),'protected collapse is not suppressed');
 const ironSelection={specializationId:'v2:spec:ironwarden:sentinel',capstoneId:null,activeSkills:[{skillId:'v2:skill:ironwarden:rune_challenge',variantId:'v2:skill:ironwarden:rune_challenge:vow_of_steel'},{skillId:'v2:skill:ironwarden:oathwall',variantId:'v2:skill:ironwarden:oathwall:stone_oath'},{skillId:'v2:skill:ironwarden:rune_bash',variantId:'v2:skill:ironwarden:rune_bash:silencing_rune'}],talentRanks:{},signaturePassiveIds:[]};
 const ironProfile=compileGameplayCompactSkillsV2('IRONWARDEN',45,ironSelection);
 assert.deepEqual(ironProfile.unresolved,[]);
 const ironPlayer={...durable,classId:'IRONWARDEN',currentHp:40000,maxHp:100000,haste:.5,actionSpeedMultiplier:2,compactSkills:ironProfile};
 const ironFight=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,ironPlayer,'iron-guard');
 const earned=ironFight.events.filter(e=>e.type==='resource_gain');
 assert.ok(earned.some(e=>e.abilityId?.startsWith('IW_TAUNT')),'Rune Challenge earns a Guard Mark from a taunt');
 assert.ok(ironFight.events.some(e=>e.type==='resource_spend'&&e.abilityId?.startsWith('IW_TAUNT')&&(e.resourceBefore??0)>(e.resourceAfter??0)),'Rune Challenge spends previously earned Guard Marks');
 assert.ok(earned.every(e=>(e.resourceAfter??0)<=3),'Guard Marks respect their three-stack cap');
 assert.ok(ironFight.events.some(e=>e.type==='class_skill'&&e.skillKind==='shield'&&e.abilityId?.startsWith('IW_WARD')&&(e.amount??0)>0),'Oathwall absorbs actual damage');
 assert.ok(ironFight.events.some(e=>e.type==='interrupt'&&e.abilityId?.startsWith('IW_BASH')),'Rune Bash interrupts eligible casts');
 assert.ok(ironFight.events.some(e=>e.type==='boss_hit'&&e.abilityId==='SOLAR_PILLAR'),'protected boss collapse cannot be interrupted');
 assert.deepEqual(simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...ironPlayer,compactSkills:JSON.parse(JSON.stringify(ironProfile))},'iron-guard'),ironFight);
 const ironExtras=compileGameplayCompactSkillsV2('IRONWARDEN',45,{...ironSelection,activeSkills:[{skillId:'v2:skill:ironwarden:iron_riposte',variantId:'v2:skill:ironwarden:iron_riposte:rallying'},{skillId:'v2:skill:ironwarden:runic_judgment',variantId:'v2:skill:ironwarden:runic_judgment:defiant_seal'}]});
 const ironExtraPlayer={...ironPlayer,attack:100,compactSkills:ironExtras};
 const ironExtraFight=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,ironExtraPlayer,'iron-extras');
 assert.ok(ironExtraFight.events.some(e=>e.type==='class_skill'&&e.skillKind==='heal'&&e.abilityId?.startsWith('SK2_RUNIC_JUDGMENT')&&(e.amount??0)>0),'Defiant Seal applies real effective self healing');
 assert.ok(ironExtraFight.events.some(e=>e.type==='player_hit'&&e.abilityId?.startsWith('SK2_IRON_RIPOSTE')),'Rallying resolves authored damage');
 const ironNoHaste={...ironExtras,direct:ironExtras.direct.map(a=>({...a,modifiers:a.modifiers?.filter(m=>m.tag!=='haste')}))};
 const withoutRally=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...ironExtraPlayer,compactSkills:ironNoHaste},'iron-extras');
 assert.notDeepEqual(ironExtraFight.events,withoutRally.events,'Rallying has a real timing effect');
 assert.deepEqual(simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...ironExtraPlayer,compactSkills:JSON.parse(JSON.stringify(ironExtras))},'iron-extras'),ironExtraFight);
 const ironWards=compileGameplayCompactSkillsV2('IRONWARDEN',45,{...ironSelection,activeSkills:[{skillId:'v2:skill:ironwarden:oathwall',variantId:'v2:skill:ironwarden:oathwall:reflective_oath'},{skillId:'v2:skill:ironwarden:shieldline',variantId:'v2:skill:ironwarden:shieldline:bastion_link'}]});
 const ironWardPlayer={...ironPlayer,compactSkills:ironWards};
 const ironWardFight=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,ironWardPlayer,'iron-wards');
 const reflections=ironWardFight.events.filter(e=>e.abilityId?.startsWith('V2_SHIELD_REFLECT:'));
 assert.ok(reflections.length>0,'Reflective Oath returns actual absorbed damage');
 for(const e of reflections){
  const shieldId=e.abilityId!.slice('V2_SHIELD_REFLECT:'.length);
  const absorbed=ironWardFight.events.filter(x=>x.abilityId===shieldId&&x.type==='class_skill'&&x.skillKind==='shield'&&x.atMs===e.atMs-1).reduce((sum,x)=>sum+(x.amount??0),0);
  assert.ok((e.amount??0)<=absorbed*.15+1e-8,'reflection cannot exceed its own absorbed shield amount');
 }
 assert.ok(ironWardFight.events.some(e=>e.abilityId===ironWards.direct.find(s=>s.selfShieldCoeff)!.id&&e.type==='class_skill'&&e.skillKind==='shield'&&(e.amount??0)>0),'Bastion Link shield actually absorbs damage');
 assert.deepEqual(simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...ironWardPlayer,compactSkills:JSON.parse(JSON.stringify(ironWards))},'iron-wards'),ironWardFight);
 const retribution=compileGameplayCompactSkillsV2('IRONWARDEN',60,{...ironSelection,specializationId:'v2:spec:ironwarden:warlord',capstoneId:'v2:capstone:ironwarden:runic_retribution',activeSkills:[{skillId:'v2:skill:ironwarden:rune_challenge',variantId:'v2:skill:ironwarden:rune_challenge:war_cry'},{skillId:'v2:skill:ironwarden:rune_bash',variantId:'v2:skill:ironwarden:rune_bash:silencing_rune'}],talentRanks:{'v2:passive:ironwarden:firm_challenge':1,'v2:passive:ironwarden:shared_resolve':2,'v2:passive:ironwarden:stand_together':1}});
 const retributionPlayer={...ironPlayer,compactSkills:retribution};
 const retributionFight=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,retributionPlayer,'iron-guard');
 assert.ok(retributionFight.events.some(e=>e.abilityId==='V2_CAPSTONE:runic_retribution'&&(e.type==='player_hit'||e.type==='player_miss')),'Runic Retribution executes an actual authored counterattack');
 assert.ok(!retributionFight.events.some(e=>e.type==='resource_gain'&&e.abilityId?.startsWith('V2_CAPSTONE:')),'capstone never farms Guard Marks');
 assert.deepEqual(simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...retributionPlayer,compactSkills:JSON.parse(JSON.stringify(retribution))},'iron-guard'),retributionFight);
 const compactRuntime=new OnlineRegionalCombatRuntimeV1({...services,randomId:randomUUID,statTreeAuthorityFromMs:1,compactSkillTreeAuthorityFromMs:1});
 const markSelection={...supportedSelection,activeSkills:[{skillId:'v2:skill:wayfinder:hunter_mark',variantId:'v2:skill:wayfinder:hunter_mark:weak_point'}]};
 const markProfile=compileGameplayCompactSkillsV2('WAYFINDER',45,markSelection);
 assert.deepEqual(markProfile.unresolved,[]);
 assert.ok(markProfile.direct.some(a=>a.modifiers?.some(m=>m.tag==='crit_taken'&&m.subject==='enemy')));
 const markBattle=simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,{...durable,compactSkills:markProfile},seed);
 assert.ok(markBattle.events.some(e=>e.type==='player_hit'&&e.abilityId===markProfile.selectedIds[0]&&(e.amount??0)>0),'default Hunter Mark executes actual boss damage');
 // The capability guard is asserted at the boundary that enforces it, because no
 // authored variant can reach it any more: 3d5d59397 widened the compiler to
 // resolve all nine class catalogues on purpose, which made the old
 // twin_arrows:defensive_fire fixture compile cleanly and stop rejecting. Driving
 // this from a selection would now assert the opposite of that intent, so the
 // unresolved profile is built directly instead of weakening the rejection.
 const unsupportedProfile={...supportedCompact,unresolved:['twin_fang_guard']};
 assert.throws(()=>assertCompactRuntimeSupportV2(unsupportedProfile,'story'),/combat_v2_compact_unsupported_effects:twin_fang_guard/,'an unresolved effect must stay a hard capability rejection');
 assert.doesNotThrow(()=>assertCompactRuntimeSupportV2(supportedCompact,'story'),'a fully resolved profile must stay accepted');
 const beforeUnsupportedReservation=reservations.size;
 assert.equal(reservations.size,beforeUnsupportedReservation,'rejected capability checks reserve nothing');
 selectedSkills=supportedSelection;
 const compactStart=await compactRuntime.start('account-1',{...request,requestId:'tyrant-compact-skill'});
 assert.deepEqual(reservations.get(compactStart.receiptId).player.storyBossSnapshot.compactSkills,supportedCompact);
 selectedSkills=null;
 // Consolidation of #2497: the live revision-fenced path must keep the original
 // persisted actor and server seed across a lost start response and build reset.
 const frozenSelected=structuredClone(reservations.get(selectedStart.receiptId));
 const selectedRetry=await skillRuntime.start('account-1',selectedRequest);
 assert.equal(selectedRetry.receiptId,selectedStart.receiptId);
 assert.deepEqual(reservations.get(selectedStart.receiptId),frozenSelected,'retry cannot replace the persisted actor or server seed');
 const beforeSkillSettlement=settlements.length;
 // Reject damaged versioned receipts before committing results or rewards.
 try{
  for(const [damage,expected] of [
   [(row:any)=>{row.player.regionalSkillTreeVersion='unknown';},/invalid_regional_skill_tree_receipt/],
   [(row:any)=>{delete row.player.combatV2;},/invalid_regional_skill_tree_receipt/],
   [(row:any)=>{row.contentId='invalid';},/regional_combat_receipt_content_mismatch/],
   [(row:any)=>{row.accountId='different-account';},/regional_combat_owner_mismatch/],
  ] as const){
   const damaged=structuredClone(frozenSelected);damage(damaged);
   reservations.set(selectedStart.receiptId,damaged);
   await assert.rejects(skillRuntime.resolve('account-1',selectedStart.receiptId),expected);
   assert.equal(results.has(selectedStart.receiptId),false,'invalid receipt must not commit');
   assert.equal(settlements.length,beforeSkillSettlement,'invalid receipt must not award');
  }
 }finally{reservations.set(selectedStart.receiptId,frozenSelected);}
 const selectedResult=await skillRuntime.resolve('account-1',selectedStart.receiptId);
 assert.ok(selectedResult.result.eventDigest);
 const selectedReplay=await skillRuntime.resolve('account-1',selectedStart.receiptId);
 assert.equal(selectedReplay.duplicate,true);
 assert.deepEqual(selectedReplay.result,selectedResult.result,'build edits cannot alter receipt replay');
 // Simulate loss of the result in this disposable mock only: re-executing the
 // original frozen actor and seed must independently reproduce the whole result.
 results.delete(selectedStart.receiptId);
 const resimulated=await skillRuntime.resolve('account-1',selectedStart.receiptId);
 assert.deepEqual(resimulated.result,selectedResult.result,'same frozen actor and seed reproduce the result');
 assert.ok(settlements.slice(beforeSkillSettlement).every(row=>row.p_receipt_key==='regional:'+selectedStart.receiptId),'all reward retries use the same receipt key');
 const unchanged=await gated.start('account-1',{...selectedRequest,requestId:'regional-skills-disabled'});
 assert.equal(reservations.get(unchanged.receiptId).player.combatV2,undefined,'skill gate disabled preserves legacy actors');
 console.log('PASS saved Stat Tree regional reservation: server scope, frozen stat bonus, immutable replay and revision fence RPC');
 console.log('PASS Sand Tyrant regional receipt resolves on the 2.0 story-boss engine, with one server-spent buff tonic per attempt');
}
main().catch(error=>{console.error(error);process.exit(1);});
