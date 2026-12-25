/**
 * World Boss for testers: no limit of three attempts, and nothing else that a normal account could not earn.
 * The fights are recorded numbers; the settlement, the service, the request handler and the gate are the shipped code.
 */
import {strict as assert} from 'node:assert';
import {WORLD_BOSS_IMPACT_CAP_V108,worldBossRosterBenchmarkV108} from '../../src/server/combat/v2/world-boss-balance-v108';
import {WORLD_BOSS_KEPT_ATTEMPTS_V108,WORLD_BOSS_TEST_ATTEMPTS_MAX_V108,createWorldBossEventV108,settleWorldBossAttemptV108,newWorldBossAccountEventV108,
 worldBossAttemptsLeftV108,worldBossAttemptsUsedV108,worldBossCreditedTotalV108,worldBossSigilsEarnedV108,type WorldBossAccountEventV108} from '../../src/server/combat/v2/world-boss-season-v108';
import {WORLD_BOSS_DEAD_WORKER_MS_V109,attackWorldBossV109,donateWorldBossSuppliesV109,openWorldBossChestV109,worldBossOverviewV109,worldBossRankingsV109,worldBossReplayV109,
 type WorldBossPortsV109} from '../../src/server/combat/v2/world-boss-service-v109';
import {WorldBossMemoryStoreV109} from '../../src/server/combat/v2/__tests__/world-boss-memory-store-v109';
import {parseTesterGateV1,testerGateTestingV1} from '../tester-gate-v1';

const A='00000000-0000-4000-8000-00000000000a',B='00000000-0000-4000-8000-00000000000b',E='EVT_TEST_1',HOUR=3_600_000,START=1_800_000_000_000,END=START+4*HOUR;
const PARTY=['A1','A2'],ROLES=['tank','damage'] as const,TONIC='GREATER_VIGOR_TONIC',ONE_HIT=worldBossRosterBenchmarkV108('hollowroot','armored',ROLES);
const rejects=async(work:()=>Promise<unknown>,code:string)=>{let message='resolved';try{await work();}catch(error){message=(error as Error).message;}assert.equal(message,code);};

function world(worldMaxHp:number,roll=9999){
 const store=new WorldBossMemoryStoreV109(),made=createWorldBossEventV108({eventId:E,bossId:'hollowroot',startsAtMs:START,endsAtMs:END,worldMaxHp});
 store.addEvent({event:made.event,world:made.world,campLevels:{fortifications:0,fieldProvisions:0,siegecraft:0},shopClosesAtMs:END+24*HOUR});
 const state={now:START+HOUR,seeds:0,dead:0,damage:ONE_HIT};
 const ports:WorldBossPortsV109={store,nowMs:()=>state.now,seed:()=>'QA_SERVER_SEED_'+String(++state.seeds).padStart(4,'0'),
  freezeRoster:async({characterIds,tonicItemId})=>({characterIds,roles:ROLES,digest:'ab'.repeat(32),tonicItemId}),
  fight:async request=>{
   if(state.dead>0){state.dead--;return new Promise<never>(()=>undefined);}
   return {result:{phase:request.phase,roles:ROLES,localBossHpLoss:state.damage,matchedSubsetMaximum:state.damage,survivors:2},replay:{ordinal:request.ordinal,seed:request.seed}};
  },
  chestRoll:()=>roll,openChest:()=>({resources:[{itemId:'gem_dust',name:'Gem Dust',quantity:1}],gear:null}),displayName:async()=>'Tester'};
 const attack=(n:number,unlimitedAttempts=true,accountId=A,tonicItemId:string|null=null)=>attackWorldBossV109(ports,{accountId,eventId:E,requestId:'request-'+String(n).padStart(4,'0'),characterIds:PARTY,tonicItemId,unlimitedAttempts});
 const overview=(unlimitedAttempts=true)=>worldBossOverviewV109(ports,{accountId:A,eventId:E,unlimitedAttempts});
 const row=()=>store.data.accounts[E+'|'+A];
 return {store,state,ports,attack,overview,row};
}

(async()=>{
 // 1. The limit of three stands for everybody else, and also for a tester account whose gate does not say otherwise.
 {
  const w=world(1e12);
  for(let n=1;n<=3;n++)await w.attack(n,false);
  await rejects(()=>w.attack(4,false),'world_boss_v109_no_attempts_left');
  const over=await w.overview(false);
  assert.deepEqual([over.attemptsLeft,over.attemptsUsed,over.unlimitedAttempts],[0,3,false]);
  // Turned on for a player who has used all three: the next attempt works, as the fourth.
  assert.equal((await w.attack(4)).receipt.ordinal,4);
 }
 // 2. Sixty attempts: right totals, a bounded document, every reward at most what a normal account can earn.
 {
  const w=world(ONE_HIT*30,0);// every damage-chest roll hits
  w.store.data.supplies[A]=5;
  const seen={sigils:[] as string[],chests:[] as string[]};
  const phases=new Set<string>();let kills=0,credited=0;
  for(let n=1;n<=60;n++){
   const {receipt}=await w.attack(n);
   assert.equal(receipt.ordinal,n);assert.ok(receipt.attemptsLeft>=1);credited+=receipt.creditedDamage;
   seen.sigils.push(...receipt.sigilsEarned.map(s=>s.key));seen.chests.push(...receipt.chestsEarned.map(c=>c.kind));
   phases.add(receipt.phaseBefore);if(receipt.killingBlow)kills++;
   assert.ok(w.row().account.attempts.length<=WORLD_BOSS_KEPT_ATTEMPTS_V108&&w.row().attacks.length<=WORLD_BOSS_KEPT_ATTEMPTS_V108);
  }
  assert.deepEqual([...phases],['armored','exposed','enraged']);assert.equal(kills,1,'one killing blow; later attacks hit the residual echo');
  const count=(list:string[],key:string)=>list.filter(k=>k===key).length;
  assert.equal(count(seen.chests,'three_attempts'),1);assert.equal(count(seen.chests,'community_damage_goal'),1);assert.equal(count(seen.chests,'personal_damage'),3);
  assert.equal(new Set(seen.sigils).size,seen.sigils.length,'no Sigil entry is paid twice');
  assert.deepEqual(seen.sigils.filter(k=>k.startsWith('attack_')),['attack_1','attack_2','attack_3']);
  await donateWorldBossSuppliesV109(w.ports,{accountId:A,eventId:E,requestId:'donation-1',track:'siegecraft'});
  await donateWorldBossSuppliesV109(w.ports,{accountId:A,eventId:E,requestId:'donation-2',track:'fortifications'});
  await rejects(()=>donateWorldBossSuppliesV109(w.ports,{accountId:A,eventId:E,requestId:'donation-3',track:'siegecraft'}),'world_boss_v108_donation_cap');
  const over=await w.overview();
  assert.equal(over.sigilsThisEvent,100);assert.equal(over.walletBalance,100,'the wallet holds the event cap, not more');
  assert.deepEqual([over.attemptsUsed,over.attemptsLeft,over.unlimitedAttempts],[60,1,true]);
  assert.equal(over.creditedTotal,credited);assert.equal(over.attempts.length,20);assert.equal(over.attempts[0].ordinal,41);
  assert.ok(over.chests.length<=6);
  const board=await worldBossRankingsV109(w.ports,{accountId:A,eventId:E,board:'damage'});
  assert.equal(board.viewer!.attempts,60);assert.equal(board.viewer!.creditedDamage,credited);assert.equal(board.viewer!.bestAttemptDamage,ONE_HIT);
  // The kept fights can be watched, older ones are gone; the document stays small.
  assert.deepEqual(await worldBossReplayV109(w.ports,{accountId:A,eventId:E,ordinal:41}),{ordinal:41,seed:'QA_SERVER_SEED_0041'});
  assert.ok(await worldBossReplayV109(w.ports,{accountId:A,eventId:E,ordinal:60}));
  assert.equal(await worldBossReplayV109(w.ports,{accountId:A,eventId:E,ordinal:40}),null);
  assert.equal(Object.keys(w.store.data.replays).length,20);
  assert.ok(JSON.stringify(w.row()).length<40_000,'document: '+JSON.stringify(w.row()).length);
  // A repeat of a settled request returns its receipt and changes nothing.
  const again=await w.attack(55);
  assert.equal(again.repeated,true);assert.equal(again.receipt.ordinal,55);assert.equal((await w.overview()).attemptsUsed,60);
  // Every chest opens once.
  for(const chest of over.chests){
   assert.equal((await openWorldBossChestV109(w.ports,{accountId:A,eventId:E,sourceKey:chest.sourceKey})).repeated,false);
   assert.equal((await openWorldBossChestV109(w.ports,{accountId:A,eventId:E,sourceKey:chest.sourceKey})).repeated,true);
  }
  // Switched off again: consistent, closed for new attempts, history kept. An attack earns no chest again.
  const off=await w.overview(false);
  assert.deepEqual([off.attemptsLeft,off.attemptsUsed,off.creditedTotal,off.unlimitedAttempts],[0,60,credited,false]);
  await rejects(()=>w.attack(61,false),'world_boss_v109_no_attempts_left');
  assert.equal((await w.attack(61)).receipt.chestsEarned.length,0);
 }
 // 3. An attempt beyond the third survives a lost server, resumes with its own seed and tonic, and is finished even when the limit is back.
 {
  const w=world(1e12);
  w.store.data.tonics[A]={[TONIC]:2};
  for(let n=1;n<=3;n++)await w.attack(n);
  w.state.dead=1;void w.attack(4,true,A,TONIC);
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(w.row().reservation?.ordinal,4);assert.equal(w.store.data.tonics[A][TONIC],1);
  await rejects(()=>w.attack(5),'world_boss_v109_attempt_in_progress');
  const over=await w.overview(false);
  assert.equal(over.pendingRequestId,'request-0004');assert.equal(over.attemptsLeft,0);
  const done=await w.attack(4,false);
  assert.equal(done.receipt.ordinal,4);assert.equal(done.receipt.attemptsLeft>=0,true);assert.equal(w.row().reservation,null);
  assert.equal(((await worldBossReplayV109(w.ports,{accountId:A,eventId:E,ordinal:4})) as {seed:string}).seed,'QA_SERVER_SEED_0004');
  await rejects(()=>w.attack(5,false),'world_boss_v109_no_attempts_left');
  // Three dead workers give attempt and tonic back, also beyond the third attempt.
  w.state.dead=3;
  for(let i=0;i<3;i++){void w.attack(6,true,A,TONIC);await new Promise(resolve=>setTimeout(resolve,20));}
  w.state.now+=WORLD_BOSS_DEAD_WORKER_MS_V109;
  await rejects(()=>w.attack(6),'world_boss_v109_attempt_released');
  assert.equal((await w.attack(7)).receipt.ordinal,5);
 }
 // 4. Damage chests: a tester rolls as often as three attempts at the Impact cap allow, not more.
 {
  const made=createWorldBossEventV108({eventId:E,bossId:'hollowroot',startsAtMs:START,endsAtMs:END,worldMaxHp:1e12}),settle=(rolls:number,attempts:number)=>{
   let account:WorldBossAccountEventV108=newWorldBossAccountEventV108(made.event,B),at=made.world;
   for(let n=0;n<attempts;n++){
    const next=settleWorldBossAttemptV108({event:made.event,world:at,account,camp:{tracksAtLeastTier1:0},nowMs:START+n,unlimitedAttempts:true,chestRoll:()=>rolls,
     result:{phase:'armored',roles:ROLES,localBossHpLoss:ONE_HIT*10,matchedSubsetMaximum:ONE_HIT*10,survivors:2}});
    account=next.account;at=next.world;
   }
   return account;
  };
  const three=settle(9999,3),many=settle(9999,50);
  assert.equal(three.attempts[0].impact,WORLD_BOSS_IMPACT_CAP_V108);
  assert.equal(many.damageRolls.length,three.damageRolls.length);assert.ok(worldBossSigilsEarnedV108(many)<=worldBossSigilsEarnedV108(three));
  assert.equal(worldBossAttemptsUsedV108(many),50);assert.equal(worldBossCreditedTotalV108(many),50*three.attempts[0].creditedDamage);
  const last:WorldBossAccountEventV108={...many,older:{...many.older!,count:WORLD_BOSS_TEST_ATTEMPTS_MAX_V108-20}};
  assert.equal(worldBossAttemptsLeftV108(last,true),0,'unlimited ends before a stored number could overflow');
 }
 // 5. Who gets it: only an account on a tester list that says so. Released, malformed or missing means the normal limit.
 const gate=(value:unknown)=>testerGateTestingV1(parseTesterGateV1([{current_value:value}]),A).unlimitedAttempts===true;
 assert.equal(gate({mode:'accounts',accounts:[A],testing:{unlimitedAttempts:true}}),true);
 for(const value of [{mode:'accounts',accounts:[A]},{mode:'accounts',accounts:[B],testing:{unlimitedAttempts:true}},{mode:'all',testing:{unlimitedAttempts:true}},
  {mode:'accounts',accounts:[A],testing:{unlimitedAttempts:'true'}},{mode:'accounts',accounts:[A],testing:[true]},{mode:'accounts',accounts:[A],testing:{unlimitedAttempts:false}},null])
  assert.equal(gate(value),false,JSON.stringify(value));
 console.log('world-boss-unlimited-attempts-v112: ok');
})().catch(error=>{console.error(error);process.exitCode=1;});
