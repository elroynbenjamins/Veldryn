// 2.0.7 rollout: camps that were already running are paid once at full reward, everything started later is not.
import assert from 'node:assert/strict';
import {ScoutingSettlementTransactionReview,type ScoutingTransactionState,type ScoutingTransactionStore} from '../../../backend/online/scouting-settlement-transaction-review';
import {durableScoutingHistory} from '../../../backend/online/scouting-game-save-codec-review';
import {supportsExpeditionRequirementsClient} from '../../../backend/online/scouting-hosted-route-candidate';
import {COMPANION_SERVER_DEFINITIONS,companionMission} from '../../../backend/src/server/companions/content';
import {ACCOUNT_EXPLORATION_VERSION} from '../src/core/exploration-account-review';
import {accountExplorationTotalXpAtLevel} from '../src/core/progression';
import type {ScoutState} from '../src/core/exploration-scouting-review';
import {ROLLOUT_NOTICE_MS,ROLLOUT_STARTED_BEFORE_MS} from '../src/core/rollout-settlement-policy';
import {rolloutNotice} from '../src/core/rollout-notice';

const hour=3600_000,start=Date.UTC(2026,11,28);
const pet=(id:string)=>({companionId:id,level:20,xp:0,ascensionTier:0 as const,bondLevel:5,bondXp:0,bondTraitUnlocked:false});
function world(){
 const xp=accountExplorationTotalXpAtLevel(30),character:ScoutState={accountId:'a',characterId:'c1',explorationXp:xp,explorationLevel:30,discoveredRouteIds:['SCOUT_GREENFIELDS'],visitedZoneIds:['GREENFIELDS']};
 const box={now:start,commits:0,failOnClaims:false,state:{ledger:{account:{version:ACCOUNT_EXPLORATION_VERSION,accountId:'a',xp,level:30,creditedDiscoveryIds:['SCOUT_GREENFIELDS'],retainedSlots:2,sourceCharacterIds:['c1','c2']},characters:{c1:character,c2:{...character,characterId:'c2'}},wallets:{c1:{gold:100000,materials:{TRAVEL_RATION:9000}},c2:{gold:100000,materials:{TRAVEL_RATION:9000}}},
  authority:{owned:Object.fromEntries(['UNIT_001','UNIT_002','UNIT_003','UNIT_004'].map(id=>[id,pet(id)])),legacyAssignments:[],equipped:new Set<string>(),trialLocked:new Set<string>(),unavailable:new Set<string>()},pensLevel:3,training:[],camps:[],claims:[],essence:0,companionXp:{},bondXp:{}},surveys:{},surveyOutcomes:{},claims:{},claimRequests:[]} as unknown as ScoutingTransactionState};
 const store:ScoutingTransactionStore={async transact<T>(_id:string,work:(s:ScoutingTransactionState,now:number)=>{state:ScoutingTransactionState;value:T}){
  const before=structuredClone(box.state),result=work(structuredClone(box.state),box.now);
  if(box.failOnClaims&&Object.keys(result.state.claims).length>Object.keys(before.claims).length)throw Error('save_failed');
  // Assignments are immutable in the database except for their status.
  for(const row of [...before.ledger.camps,...(before.ledger.specialMissions??[])]){const after=[...result.state.ledger.camps,...(result.state.ledger.specialMissions??[])].find(r=>r.requestId===row.requestId)!;assert.equal(after.startedAt,row.startedAt);assert.equal(after.endsAt,row.endsAt);}
  if(JSON.stringify(durableScoutingHistory(before))!==JSON.stringify(durableScoutingHistory(result.state)))box.commits++;
  box.state=result.state;return result.value;
 }};
 const seed=()=>'rollout-fixture-secret-0000000000000001';
 return {box,old:new ScoutingSettlementTransactionReview(store,true,seed,true),live:new ScoutingSettlementTransactionReview(store,true,seed,true,false,{rolloutSettlement:true}),app206:new ScoutingSettlementTransactionReview(store,true,seed,true,false,{rolloutSettlement:true,ignoreRolledRequirements:true})};
}
const camp=(requestId:string,companionIds:string[],missionId='MISSION_SCOUT_2H',xp=false)=>({kind:'camp' as const,requestId,missionId,companionIds,earnExplorationXp:xp,food:[{itemId:'TRAVEL_RATION',quantity:34}]});

async function main(){
 {// The same reward as a normal claim at the end of the trip.
  const normal=world(),early=world();
  for(const w of [normal,early])await w.old.dispatch('a','c1',camp('camp_0001',['UNIT_001'],'MISSION_SCOUT_2H',true));
  normal.box.now+=2*hour;early.box.now+=60_000;
  const paid=await normal.old.claim('a','c1',{requestId:'claim_0001',assignmentId:'camp_0001'});
  const shown=await early.live.snapshot('a','c1');
  assert.equal(shown.assignments.find(a=>a.assignmentId==='camp_0001')?.status,'claimed');
  assert.deepEqual(early.box.state.ledger.wallets,normal.box.state.ledger.wallets,'full reward');
  assert.deepEqual(early.box.state.ledger.companionXp,normal.box.state.ledger.companionXp);
  assert.deepEqual(early.box.state.ledger.bondXp,normal.box.state.ledger.bondXp);
  assert.equal(early.box.state.ledger.essence,normal.box.state.ledger.essence);
  assert.equal(early.box.state.ledger.account.xp,normal.box.state.ledger.account.xp);
  assert.equal(shown.gameplayRevisionChanged,true,'the app must load the paid save');
  assert.equal(shown.rolloutSettlement?.count,1);
  assert.equal(shown.rolloutSettlement?.gold,(paid.reward?.companionReward as {gold:number}).gold);
  assert.equal(shown.rolloutSettlement?.explorationXp,paid.explorationXpAwarded);
  // The player's own late claim, from any device, shows that reward and pays nothing more.
  const after=structuredClone(early.box.state.ledger.wallets);
  const late=await early.live.claim('a','c2',{requestId:'claim_late1',assignmentId:'camp_0001'});
  assert.equal(late.idempotentReplay,true);assert.deepEqual(late.reward,paid.reward);
  assert.deepEqual(early.box.state.ledger.wallets,after);
  // Reads after that are plain reads; the notice goes away by itself.
  const commits=early.box.commits,second=await early.live.snapshot('a','c2');
  assert.equal(early.box.commits,commits);assert.equal(second.gameplayRevisionChanged,undefined);assert.equal(second.rolloutSettlement?.count,1);
  early.box.now+=ROLLOUT_NOTICE_MS;
  assert.equal((await early.live.snapshot('a','c1')).rolloutSettlement,undefined);
 }
 {// Unfinished and ended camps of both characters and a special mission settle together; training trips go on.
  const w=world();
  await w.old.dispatch('a','c1',camp('camp_ended',['UNIT_001']));
  w.box.now+=2*hour+1000;
  await w.old.dispatch('a','c2',camp('camp_open1',['UNIT_002']));
  await w.old.dispatch('a','c1',camp('special_01',['UNIT_003'],'SCOUT_SPECIAL_GREENFIELDS'));
  await w.old.dispatch('a','c1',{kind:'practice',requestId:'practice_1',routeId:'scout2:SCOUT_GREENFIELDS',companionIds:['UNIT_004'],trainingMinutes:60});
  const [first,second]=[await w.live.snapshot('a','c1'),await w.live.snapshot('a','c1')];
  assert.deepEqual(w.box.state.rolloutSettlement?.assignmentIds.sort(),['camp_ended','camp_open1','special_01']);
  assert.equal(first.rolloutSettlement?.count,3);assert.ok(first.rolloutSettlement!.materials.length>0);
  assert.equal(second.assignments.find(a=>a.assignmentId==='practice_1')?.status,'active','training trips are not touched');
  assert.equal(w.box.state.ledger.claims.length+(w.box.state.ledger.specialClaims??[]).length,3);
  // Nobody stays busy: the companions of the settled trips can leave at once, and the new trip runs its full time.
  const started=await w.live.dispatch('a','c1',camp('camp_new01',['UNIT_001','UNIT_002']));
  assert.equal(started.assignment.status,'active');
  assert.equal((await w.live.snapshot('a','c1')).assignments.find(a=>a.assignmentId==='camp_new01')?.status,'active');
  await assert.rejects(w.live.claim('a','c1',{requestId:'claim_new1',assignmentId:'camp_new01'}),/not_ready/);
 }
 {// An account with nothing running: reading writes nothing, and its first new trip is never ended early.
  const w=world();
  await w.live.snapshot('a','c1');assert.equal(w.box.commits,0);assert.equal(w.box.state.rolloutSettlement,undefined);
  await w.live.dispatch('a','c1',camp('camp_new01',['UNIT_001']));
  assert.equal((await w.live.snapshot('a','c1')).assignments[0].status,'active');
  assert.equal((await w.live.snapshot('a','c1')).rolloutSettlement,undefined);
  // A retried start stays one trip.
  assert.equal((await w.live.dispatch('a','c1',camp('camp_new01',['UNIT_001']))).idempotentReplay,true);
 }
 {// A start whose answer was lost before the update still gets its answer, not a second trip.
  const w=world();await w.old.dispatch('a','c1',camp('camp_lost1',['UNIT_001']));
  const again=await w.live.dispatch('a','c1',camp('camp_lost1',['UNIT_001']));
  assert.equal(again.idempotentReplay,true);assert.equal(w.box.state.ledger.camps.length,1);assert.equal(again.status,'claimed');
 }
 {// The first request after the update can also be the start of a new trip with a companion that was away.
  const w=world();await w.old.dispatch('a','c1',camp('camp_0001',['UNIT_001']));w.box.now+=1000;
  const started=await w.live.dispatch('a','c1',camp('camp_0002',['UNIT_001']));
  assert.equal(started.assignment.status,'active');assert.deepEqual(w.box.state.rolloutSettlement?.assignmentIds,['camp_0001']);
 }
 {// Lost mark (an older server wrote the history): the receipts still say it is done.
  const w=world();await w.old.dispatch('a','c1',camp('camp_0001',['UNIT_001']));await w.live.snapshot('a','c1');
  delete w.box.state.rolloutSettlement;await w.old.dispatch('a','c1',camp('camp_0002',['UNIT_001']));
  assert.equal((await w.live.snapshot('a','c1')).assignments.find(a=>a.assignmentId==='camp_0002')?.status,'active');
 }
 {// Nothing started after the last possible deploy day is ever ended early.
  const w=world();w.box.now=ROLLOUT_STARTED_BEFORE_MS;await w.old.dispatch('a','c1',camp('camp_0001',['UNIT_001']));
  assert.equal((await w.live.snapshot('a','c1')).assignments[0].status,'active');
 }
 {// One broken record does not block the others or the account.
  const w=world();await w.old.dispatch('a','c1',camp('camp_bad01',['UNIT_001']));await w.old.dispatch('a','c1',camp('camp_good1',['UNIT_002']));
  (w.box.state.ledger.camps.find(r=>r.requestId==='camp_bad01') as unknown as {frozen:unknown}).frozen=undefined;
  await w.live.snapshot('a','c1');
  assert.deepEqual(w.box.state.rolloutSettlement?.assignmentIds,['camp_good1']);
 }
 {// A save that cannot be written with the payout: the player still gets in, and nothing is lost.
  const w=world();await w.old.dispatch('a','c1',camp('camp_0001',['UNIT_001']));w.box.failOnClaims=true;
  assert.equal((await w.live.snapshot('a','c1')).assignments[0].status,'active');
  w.box.failOnClaims=false;
  assert.equal((await w.live.snapshot('a','c1')).assignments[0].status,'claimed');
 }
 {// An app before 2.0.7 is not refused for a rolled slot it cannot show; the new app is.
  const mission=companionMission('MISSION_APPRENTICE_3H')!;assert.deepEqual(mission.generatedRequirements,[{type:'role_count',role:'support',count:1}]);
  const owned=Object.fromEntries(['UNIT_001','UNIT_004',...COMPANION_SERVER_DEFINITIONS.filter(d=>d.role==='support').map(d=>d.id)].map(id=>[id,pet(id)]));
  const start206=world(),start207=world(),command={...camp('camp_role1',['UNIT_001','UNIT_004'],mission.id),food:[{itemId:'TRAVEL_RATION',quantity:51}]};
  start206.box.state.ledger.authority.owned=owned;start207.box.state.ledger.authority.owned=structuredClone(owned);
  assert.equal((await start206.app206.dispatch('a','c1',command)).assignment.status,'active');
  await assert.rejects(start207.live.dispatch('a','c1',command),/mission_requirement_/);
  const version=(v?:string)=>supportsExpeditionRequirementsClient(new Request('https://x.test',{headers:v?{'x-app-version':v}:{}}));
  assert.deepEqual([undefined,'2.0.6','2.0.7','2.1.0','2.0.7-beta'].map(version),[false,false,true,true,false]);
 }
 const save={account:{companionRolloutSettledIds:['CA_1'],companionAssignments:[{assignmentId:'CA_1',claimedAt:new Date(start).toISOString(),rewardSnapshot:{gold:5,companionEssence:2,companionXp:0,bondXp:0,bondstones:0,materials:{COPPER_ORE:3}}}]}} as never;
 assert.deepEqual(rolloutNotice(save,{id:'2.0.7',settledAt:start,count:2,gold:10,essence:1,explorationXp:7,materials:[{itemId:'COPPER_ORE',quantity:1}]},start+hour),{count:3,gold:15,essence:3,explorationXp:7,materials:[{itemId:'COPPER_ORE',quantity:4}]});
 assert.equal(rolloutNotice(save,undefined,start+ROLLOUT_NOTICE_MS),undefined);
 console.log('PASS scouting 2.0.7 rollout: running camps settle once at full reward, new trips never, late claims replay, reads stay reads');
}
main().catch(error=>{console.error(error);process.exit(1);});
