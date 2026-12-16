import {applySettledIronwoodStoryReview} from '../scouting-ironwood-story-review';
import assert from 'node:assert/strict';
import {gameplayHandler,type GameplayServices,GameplayError} from '../gameplay';
import {createCharacter,newGame} from '../../../apps/mobile/src/core/game';
import {unlockCombatCompanion,equipCombatCompanion} from '../../../apps/mobile/src/core/combat-companions';
import {deriveOnlineCoopLoadout} from '../coop-loadout';
import {resolveAndFreezeLoadout} from '../../src/server/coop/loadout-snapshots';
import {combatantFromVerifiedSnapshot} from '../../src/server/combat/snapshot-adapter';
import {characterTotalXpAtLevel} from '../../../apps/mobile/src/core/progression';
import type {GameState} from '../../../apps/mobile/src/core/types';
async function main(){
 let state=createCharacter(newGame(0),'IRONWARDEN','Companion Hero');state=unlockCombatCompanion(state,'UNIT_001',0);state.character!.gold=100000;state.account.companionEssence=10000;
 state.quests=state.quests.map(q=>q.questId==='QST_005'?{...q,status:'claimed'}:q);
 let version=1,commits=0,lost=false;const receipts=new Map<string,{response:unknown;requestHash:string}>();
 let serverNow=Date.UTC(2026,8,13);
 const services:GameplayServices={authenticate:async token=>token==='alice'?'alice':null,randomId:()=> 'character-a',randomRoll:()=>.5,rpc:async<T>(name:string,a:Record<string,unknown>):Promise<T>=>{
  assert.equal(a.p_account_id,'alice');
  if(name==='read_online_game_receipt_server_v1')return (receipts.get(a.p_request_id as string)??null) as T;
  if(name==='load_online_game_server_v1')return {state:structuredClone(state),version,serverNow,characterId:state.character!.id,walletGold:state.character!.gold,guildMember:false,communityProgress:{}} as T;
  if(name==='commit_online_game_guild_pve_v1'){if(a.p_expected_version!==version)throw new GameplayError('stale_state');const r=a.p_response as {state:GameState;version:number};state=r.state;version=r.version;commits++;receipts.set(a.p_request_id as string,{response:r,requestHash:a.p_request_hash as string});if(lost){lost=false;throw new Error('lost response');}return r as T;}
  throw new Error(name);
 }};
 const handle=gameplayHandler(services),request=(command:unknown,id:string,v=version)=>handle(new Request('https://example.invalid/gameplay',{method:'POST',headers:{Authorization:'Bearer alice'},body:JSON.stringify({command,requestId:id,expectedVersion:v})}));
 assert.equal((await request({type:'companion_equip',args:{id:'UNIT_001'}},'comp-equip-001')).status,200);
 const oldVersion=version,oldGold=state.character!.gold;lost=true;
 assert.equal((await request({type:'companion_level',args:{id:'UNIT_001'}},'comp-level-001')).status,503);
 const count=commits;assert.equal((await request({type:'companion_level',args:{id:'UNIT_001'}},'comp-level-001',oldVersion)).status,200);
 assert.equal(commits,count);assert.equal(state.account.combatCompanionProgress!.UNIT_001.level,2);assert.ok(state.character!.gold<oldGold);
 assert.equal((await request({type:'companion_level',args:{id:'UNIT_001',cost:0}},'comp-forged-001')).status,400);
 assert.equal((await request({type:'companion_trial_floor',args:{id:'fake',floor:1,victory:true}},'comp-forged-002')).status,400);
 assert.equal((await request({type:'companion_equip',args:{id:'UNIT_024'}},'comp-locked-001')).status,400);
 const record=deriveOnlineCoopLoadout('alice',state,version);assert.equal(record.stats.combatCompanion?.companionId,'UNIT_001');
 // Use calibrated stats to test the freeze boundary independently from gear readiness.
 record.characterLevel=25;record.stats={...record.stats,level:25,maxHp:5200,attackPower:420,healingPower:180,defense:1500,accuracy:680,evasion:180};
 const frozen=resolveAndFreezeLoadout({accountId:'alice',characterId:state.character!.id,loadoutId:'current',expectedRevision:version,minLevel:1,syncLevel:25,repository:{getOwnedLoadout:()=>record}});
 const level=frozen.normalized.snapshot.combatCompanion!.level;state.account.combatCompanionProgress!.UNIT_001.level=9;
 assert.equal(frozen.normalized.snapshot.combatCompanion!.level,level);
 const actor=combatantFromVerifiedSnapshot(frozen.normalized.snapshot,frozen.normalized.abilities);
 assert.equal(actor.role,'tank');assert.ok(actor.abilities.some(x=>x.tags?.includes('combat_companion')));assert.equal(actor.stats.attackPower,frozen.normalized.snapshot.attackPower,'assist does not rewrite character gear stats');
 const forged=structuredClone(state);forged.character!.equippedCombatCompanionId='UNIT_002';assert.throws(()=>deriveOnlineCoopLoadout('alice',forged,version));
 state.account.companionSanctuary!.expeditionPensLevel=1;
 const supplyVersion=version,supplyGold=state.character!.gold,supplyCommits=commits;
 state.account.companionMaterials={...state.account.companionMaterials,SUPPLIES:5};
 assert.equal((await request({type:'companion_supplies'},'comp-supply-001')).status,400);
 assert.equal(version,supplyVersion);assert.equal(commits,supplyCommits);
 assert.equal(state.character!.gold,supplyGold);assert.equal(state.account.companionMaterials!.SUPPLIES,5);
 assert.equal((await request({type:'companion_supplies',args:{gold:0}},'comp-supply-forged')).status,400);
 const supplyBank=state.bank.gold??0;lost=true;
 assert.equal((await request({type:'companion_unequip'},'comp-supply-convert')).status,503);
 assert.equal((await request({type:'companion_unequip'},'comp-supply-convert',supplyVersion)).status,200);
 assert.equal(state.bank.gold,supplyBank+250);assert.equal(state.account.companionMaterials!.SUPPLIES,undefined);assert.equal(state.character!.gold,supplyGold);
 assert.equal(commits,supplyCommits+1);
 assert.equal((await request({type:'companion_equip',args:{id:'UNIT_001'}},'comp-supply-next')).status,200);
 assert.equal(state.bank.gold,supplyBank+250);
 state.account.combatCompanionProgress!.UNIT_001.bondLevel=2;state.account.combatCompanionProgress!.UNIT_001.bondXp=90;
 assert.equal((await request({type:'companion_bond_reward',args:{id:'UNIT_001'}},'comp-bond-first')).status,200);
 assert.equal((await request({type:'companion_bond_reward',args:{id:'UNIT_001'}},'comp-bond-again')).status,400);
 assert.equal((await request({type:'companion_monthly',args:{id:'NO_PRESTIGE_15'}},'comp-monthly-locked')).status,400);
 assert.equal((await request({type:'class_focus',args:{focus:'primary'}},'class-focus-001')).status,200);
 assert.equal((await request({type:'class_training'},'class-training-001')).status,200);
 serverNow+=60000;const trainingVersion=version;lost=true;
 assert.equal((await request({type:'claim'},'class-claim-001')).status,503);
 assert.equal((await request({type:'claim'},'class-claim-001',trainingVersion)).status,200);
 assert.deepEqual(state.character!.classSkills!.map(s=>s.xp),[18,6]);
 assert.equal((await request({type:'class_focus',args:{focus:'primary',xp:999}},'class-forged-001')).status,400);
 // Early recruitment is trusted gateway policy, not a request argument.
 const early=createCharacter(newGame(serverNow),'IRONWARDEN','Early Scout');
 early.quests=early.quests.map(q=>['QST_001','QST_002'].includes(q.questId)?{...q,status:'claimed' as const}:q);
 const earlyHandle=gameplayHandler({...services,earlyStarterChoiceAuthority:true});
 const earlyRequest=(command:unknown,id:string,v=version)=>earlyHandle(new Request('https://example.invalid/gameplay',{method:'POST',headers:{Authorization:'Bearer alice'},body:JSON.stringify({command,requestId:id,expectedVersion:v})}));
 const starter={type:'companion_starter',args:{id:'UNIT_003'}};
 state=structuredClone(early);
 const beforeEarly=commits;
 assert.equal((await request(starter,'early-default-off')).status,400);
 assert.equal((await request({type:'companion_starter',args:{id:'UNIT_003',earlyStarterChoice:true}},'early-forged-flag')).status,400);
 state.quests=state.quests.map(q=>q.questId==='QST_002'?{...q,status:'complete' as const}:q);
 assert.equal((await earlyRequest(starter,'early-unclaimed')).status,400);
 assert.equal(commits,beforeEarly);
 state=structuredClone(early);
 const beforeStarterVersion=version;
 lost=true;
 assert.equal((await earlyRequest(starter,'early-starter-receipt')).status,503);
 assert.equal((await earlyRequest(starter,'early-starter-receipt',beforeStarterVersion)).status,200);
 assert.equal(commits,beforeEarly+1);
 assert.equal(state.account.starterCombatCompanionId,'UNIT_003');
 assert.equal(state.character!.equippedCombatCompanionId,undefined);
 assert.deepEqual(state.account.unlockedCombatCompanionIds,['UNIT_003']);
 assert.equal((await earlyRequest({type:'companion_starter',args:{id:'UNIT_001'}},'early-duplicate')).status,400);
 assert.equal((await earlyRequest({type:'companion_training'},'early-training-locked')).status,400);
 assert.equal((await earlyRequest({type:'companion_unequip'},'early-unequip')).status,200);
 assert.equal(state.character!.equippedCombatCompanionId,undefined);
 assert.equal((await earlyRequest({type:'companion_equip',args:{id:'UNIT_003'}},'early-equip')).status,200);
 assert.equal(state.character!.equippedCombatCompanionId,'UNIT_003');
 // The gateway must fence instant Trial fights too, not just persistent equip.
 let reserved:unknown=['UNIT_003'];
 const custodyHandle=gameplayHandler({...services,earlyStarterChoiceAuthority:true,scoutingCustodyAuthority:true,rpc:async<T>(name:string,a:Record<string,unknown>):Promise<T>=>{
  if(name==='scouting_reserved_ids_review_v1'){assert.equal(a.p_account_id,'alice');return reserved as T;}
  return services.rpc<T>(name,a);
 }});
 const custodyRequest=(command:unknown,id:string)=>custodyHandle(new Request('https://example.invalid/gameplay',{method:'POST',headers:{Authorization:'Bearer alice'},body:JSON.stringify({command,requestId:id,expectedVersion:version})}));
 const beforeCustody=commits;
 assert.equal((await custodyRequest({type:'companion_equip',args:{id:'UNIT_003'}},'scout-equip-lock')).status,400);
 assert.equal((await custodyRequest({type:'companion_trial_fight',args:{requestId:'trial-scout-lock',ids:['UNIT_001','UNIT_002','UNIT_003']}},'scout-trial-lock')).status,400);
 assert.equal(commits,beforeCustody);
 reserved=null;
 assert.equal((await custodyRequest({type:'companion_equip',args:{id:'UNIT_003'}},'scout-custody-unavailable')).status,503);
 assert.equal(commits,beforeCustody);
 reserved=[];
 assert.equal((await custodyRequest({type:'companion_unequip'},'scout-custody-unlock')).status,200);
 // Coordinated cutover blocks fresh legacy dispatch but does not close
 // unrelated commands or change the default live behavior.
 const cutoverHandle=gameplayHandler({...services,scoutingLegacyDispatchClosed:true,earlyStarterChoiceAuthority:true});
 const cutoverRequest=(command:unknown,id:string)=>cutoverHandle(new Request('https://example.invalid/gameplay',{method:'POST',headers:{Authorization:'Bearer alice'},body:JSON.stringify({command,requestId:id,expectedVersion:version})}));
 const beforeCutover=commits;
 for(const [command,id] of [[{type:'explore',args:{id:'SCOUT_GREENFIELDS'}},'scout-legacy-explore'],[{type:'queue_add',args:{kind:'exploration',id:'SCOUT_GREENFIELDS'}},'scout-legacy-queue'],[{type:'companion_assignment_start',args:{id:'MISSION_SCOUT_2H',ids:['UNIT_003'],food:[]}},'scout-legacy-mission']] as const){
  const rejected=await cutoverRequest(command,id);
  assert.equal(rejected.status,400);
  assert.equal((await rejected.json() as {error:string}).error,'legacy_exploration_dispatch_closed');
 }
 assert.equal(commits,beforeCutover);
 assert.equal((await cutoverRequest({type:'companion_equip',args:{id:'UNIT_003'}},'scout-unrelated-equip')).status,200);
 // Database phase changes are observed without restarting the Edge handler.
 let phase:'legacy'|'drain'|'scouting'='drain';
 let hostedReads=0;
 const hostedHandle=gameplayHandler({...services,scoutingCutoverPhase:async()=>phase,scoutingHostedCustodyAuthority:true,rpc:async<T>(name:string,a:Record<string,unknown>):Promise<T>=>{
  if(name==='scouting_reserved_ids_server_v1'){hostedReads++;assert.equal(a.p_account_id,'alice');return ['UNIT_003'] as T;}
  return services.rpc<T>(name,a);
 }});
 const hostedRequest=(command:unknown,id:string)=>hostedHandle(new Request('https://example.invalid/gameplay',{method:'POST',headers:{Authorization:'Bearer alice'},body:JSON.stringify({command,requestId:id,expectedVersion:version})}));
 assert.equal((await hostedRequest({type:'explore',args:{id:'SCOUT_GREENFIELDS'}},'hosted-drain-explore')).status,400);
 phase='scouting';
 assert.equal((await hostedRequest({type:'queue_add',args:{kind:'exploration',id:'SCOUT_GREENFIELDS'}},'hosted-scouting-queue')).status,400);
 assert.equal((await hostedRequest({type:'companion_equip',args:{id:'UNIT_003'}},'hosted-reserved-equip')).status,400);
 assert.equal(hostedReads,1);
 // Only a migrated account in the live hosted phase may enter the board lane.
 const boardState=structuredClone(state);
 state.account.longTermAccountScopeId='alice';
 state.account.explorationProgress={version:1,accountId:'alice',xp:0,retainedSlots:1};
 const beforeBoard=commits;
 const rotatedOut=await hostedRequest({type:'companion_assignment_start',args:{id:'not-a-current-mission',ids:['UNIT_003'],food:[]}},'hosted-rotated-out');
 assert.equal(rotatedOut.status,400);
 assert.equal((await rotatedOut.json() as {error:string}).error,'legacy_exploration_dispatch_closed');
 const reservedBoard=await hostedRequest({type:'companion_assignment_start',args:{id:'MISSION_SCOUT_2H',ids:['UNIT_003'],food:[]}},'hosted-board-reserved');
 assert.equal(reservedBoard.status,400);
 assert.equal((await reservedBoard.json() as {error:string}).error,'scouting_companion_reserved');
 assert.equal(hostedReads,2);
 phase='drain';
 const drainBoard=await hostedRequest({type:'companion_assignment_start',args:{id:'MISSION_SCOUT_2H',ids:['UNIT_003'],food:[]}},'hosted-drain-board');
 assert.equal(drainBoard.status,400);
 assert.equal((await drainBoard.json() as {error:string}).error,'legacy_exploration_dispatch_closed');
 assert.equal(commits,beforeBoard);
 state=boardState;
 // A committed Ironwood receipt opens the existing quest claim, not a second payout.
 const story=createCharacter(newGame(serverNow),'IRONWARDEN','Ironwood Story');
 story.character!.xp=characterTotalXpAtLevel(20);story.character!.level=20;
 story.quests=story.quests.map(q=>['QST_001','QST_002'].includes(q.questId)?{...q,status:'claimed' as const}:q.questId==='QST_003'?{...q,status:'active' as const,progress:0}:q);
 const evidence={accountId:'alice',characterId:story.character!.id,settled:true};
 const beforeStory=JSON.stringify(story);
 for(const proof of [null,{...evidence,accountId:'bob'},{...evidence,characterId:'other'},{...evidence,settled:false},{...evidence,settled:'true'}]){
  assert.equal(applySettledIronwoodStoryReview(story,'alice',proof),story);
 }
 const locked={...story,quests:story.quests.map(q=>q.questId==='QST_002'?{...q,status:'active' as const}:q)};
 assert.equal(applySettledIronwoodStoryReview(locked,'alice',evidence),locked);
 const completed=applySettledIronwoodStoryReview(story,'alice',evidence);
 assert.equal(JSON.stringify(story),beforeStory);
 assert.equal(completed.quests.find(q=>q.questId==='QST_003')?.status,'complete');
 assert.ok(completed.exploredRouteIds?.includes('SCOUT_IRONWOOD'));
 assert.equal(completed.character!.gold,story.character!.gold);
 assert.deepEqual(completed.inventory,story.inventory);
 assert.deepEqual(completed.skills,story.skills);
 const repeat=applySettledIronwoodStoryReview(completed,'alice',evidence);
 assert.equal(repeat.exploredRouteIds?.filter(id=>id==='SCOUT_IRONWOOD').length,1);
 state=structuredClone(story);
 const storyHandle=gameplayHandler({...services,scoutingIronwoodStoryAuthority:true,rpc:async<T>(name:string,a:Record<string,unknown>):Promise<T>=>{
  if(name==='scouting_ironwood_story_evidence_review_v1'){assert.equal(a.p_account_id,'alice');assert.equal(a.p_character_id,story.character!.id);return evidence as T;}
  return services.rpc<T>(name,a);
 }});
 const view=await storyHandle(new Request('https://example.invalid/gameplay',{headers:{Authorization:'Bearer alice'}}));
 assert.equal(view.status,200);
 assert.equal((await view.json() as {state:GameState}).state.quests.find(q=>q.questId==='QST_003')?.status,'complete');
 assert.equal(state.quests.find(q=>q.questId==='QST_003')?.status,'active','GET must not mutate persisted state');
 const claimBody={command:{type:'quest',args:{id:'QST_003'}},requestId:'ironwood-story-claim',expectedVersion:version};
 const claimStory=()=>storyHandle(new Request('https://example.invalid/gameplay',{method:'POST',headers:{Authorization:'Bearer alice'},body:JSON.stringify(claimBody)}));
 const storyGold=state.character!.gold,storyCommits=commits;
 assert.equal((await claimStory()).status,200);
 assert.equal(state.quests.find(q=>q.questId==='QST_003')?.status,'claimed');
 assert.equal(state.character!.gold,storyGold+90);
 assert.equal((await claimStory()).status,200);
 assert.equal(commits,storyCommits+1);
 assert.equal(state.character!.gold,storyGold+90);
 console.log('PASS companion/class online authority, lost-response replay, forged costs/XP, frozen co-op assist');
}
void main().catch(e=>{console.error(e);process.exitCode=1;});
