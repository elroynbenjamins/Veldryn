/**
 * Hidden World Boss — the whole event (V108 rules), end to end, on REAL saved
 * characters (V112 fights):
 * shared-engine fight -> world HP and phase -> Impact -> World Sigils -> chests
 * -> World Sigil shop -> per-event rankings. Nothing here is live or granted.
 *
 * Build with tsconfig.online.json and run from `backend`.
 * With WB_WRITE_SEASON_FIXTURE=<file> the same run records the fixture that
 * drives the hidden developer preview in the app.
 */
import {strict as assert} from 'node:assert';
import {writeFileSync} from 'node:fs';
import type {ClassId} from '../../../apps/mobile/src/core/types';
import {fightWorldBossV112,playWorldBossAttemptV112} from '../../src/server/combat/v2/world-boss-fight-v112';
import {WORLD_BOSS_MAX_ROSTER_V108,WORLD_BOSS_ROLE_BENCHMARKS_V108,worldBossRosterBenchmarkV108,
 type WorldBossRoleV108} from '../../src/server/combat/v2/world-boss-balance-v108';
import {WB_REFERENCE_PARTIES,WB_ROLE,wbParty,type WbMember} from './world-boss-fixtures-v112';
import {WORLD_BOSS_CHESTS_V108,WORLD_BOSS_SEASON_V108_LIVE,WORLD_BOSS_SIGILS_V108,applyWorldBossCommunityDamageV108,
 createWorldBossEventV108,donateWorldBossSuppliesV108,markWorldBossChestOpenedV108,newWorldBossAccountEventV108,nextWorldBossV108,
 settleWorldBossAttemptV108,syncWorldBossAccountV108,worldBossAttemptsLeftV108,worldBossCreditedTotalV108,worldBossImpactTotalV108,
 worldBossPhaseV108,worldBossSigilsEarnedV108,type WorldBossAccountEventV108,type WorldBossFightResultV108,type WorldBossIdV108,
 type WorldBossPhaseV108,type WorldBossWorldV108} from '../../src/server/combat/v2/world-boss-season-v108';
import {WORLD_BOSS_CHEST_OPENING_V108_LIVE,openWorldBossChestV108,worldBossDamageChestRollV108} from '../../src/server/combat/v2/world-boss-chest-opening-v108';
import {WORLD_SIGIL_COLLECTIBLES_V108,WORLD_SIGIL_SHOP_V108_LIVE,WORLD_SIGIL_UTILITY_SHELF_V108,creditWorldSigilsV108,
 newWorldSigilWalletV108,purchaseWorldSigilItemV108,worldSigilShopViewV108,type WorldSigilShopWindowV108} from '../../src/server/combat/v2/world-boss-sigil-shop-v108';
import {WORLD_BOSS_RANKINGS_PAY_REWARDS_V108,WORLD_BOSS_RANKINGS_V108_LIVE,archiveWorldBossEventV108,rankWorldBossBoardV108,
 worldBossBoardViewV108,type WorldBossRankingRowV108} from '../../src/server/combat/v2/world-boss-rankings-v108';
import {WORLD_BOSS_GATHERING_SLOTS} from '../../src/server/combat/world-boss-gathering-loot-v64';

assert.equal(WORLD_BOSS_SEASON_V108_LIVE,false);assert.equal(WORLD_BOSS_CHEST_OPENING_V108_LIVE,false);
assert.equal(WORLD_SIGIL_SHOP_V108_LIVE,false);assert.equal(WORLD_BOSS_RANKINGS_V108_LIVE,false);
assert.equal(WORLD_BOSS_RANKINGS_PAY_REWARDS_V108,false);
const DAY=86_400_000,START=Date.UTC(2027,0,9),END=START+2*DAY;
const camp={tracksAtLeastTier1:2};
const never=()=>9_999,always=()=>0;
const throwsCode=(fn:()=>unknown,code:string)=>assert.throws(fn,new RegExp(code),code);
const make=(bossId:WorldBossIdV108='hollowroot',worldMaxHp=6_000_000)=>createWorldBossEventV108({eventId:'QA_WB108_'+bossId.toUpperCase(),bossId,startsAtMs:START,endsAtMs:END,worldMaxHp});
const bench=(bossId:WorldBossIdV108,phase:WorldBossPhaseV108)=>worldBossRosterBenchmarkV108(bossId,phase,['damage']);
const soloResult=(bossId:WorldBossIdV108,phase:WorldBossPhaseV108,factor:number,survivors=1):WorldBossFightResultV108=>{
 const loss=bench(bossId,phase)*factor;
 return {phase,roles:['damage'],localBossHpLoss:loss,matchedSubsetMaximum:loss,survivors};
};

// ---------------------------------------------------------------- 1. Pure season rules
{
 const {event,world}=make();
 assert.equal(worldBossPhaseV108(event,world),'armored');
 assert.equal(worldBossPhaseV108(event,{...world,remainingHp:4_200_001}),'armored');
 assert.equal(worldBossPhaseV108(event,{...world,remainingHp:4_200_000}),'exposed');
 assert.equal(worldBossPhaseV108(event,{...world,remainingHp:1_800_001}),'exposed');
 assert.equal(worldBossPhaseV108(event,{...world,remainingHp:1_800_000}),'enraged');
 assert.equal(worldBossPhaseV108(event,{...world,remainingHp:0}),'enraged');
 assert.deepEqual([nextWorldBossV108('hollowroot'),nextWorldBossV108('sunscar'),nextWorldBossV108('frostmarch')],['sunscar','frostmarch','hollowroot']);
 throwsCode(()=>createWorldBossEventV108({...event,endsAtMs:START}),'invalid_event');
 throwsCode(()=>createWorldBossEventV108({...event,worldMaxHp:0}),'invalid_event');

 // The best possible event is exactly 100 Sigils and never more.
 let w:WorldBossWorldV108=world,a=newWorldBossAccountEventV108(event,'QA_MAX');
 a=donateWorldBossSuppliesV108({event,world:w,account:a,camp,nowMs:START+1});
 a=donateWorldBossSuppliesV108({event,world:w,account:a,camp,nowMs:START+2});
 throwsCode(()=>donateWorldBossSuppliesV108({event,world:w,account:a,camp,nowMs:START+3}),'donation_cap');
 assert.equal(worldBossSigilsEarnedV108(a),10);
 const phases:WorldBossPhaseV108[]=['armored','exposed','enraged'],before=[5_000_000,2_500_000,5_000];
 for(let i=0;i<3;i++){
  w=applyWorldBossCommunityDamageV108(event,w,w.remainingHp-before[i]);
  assert.equal(worldBossPhaseV108(event,w),phases[i]);
  const r=settleWorldBossAttemptV108({event,world:w,account:a,camp,nowMs:START+1000+i,result:soloResult('hollowroot',phases[i],2),chestRoll:always});
  w=r.world;a=r.account;
  assert.equal(r.receipt.impact,1.4);assert.equal(r.receipt.ordinal,i+1);assert.equal(r.receipt.attemptsLeft,2-i);
  assert.ok(r.receipt.sigilsEarned.some(e=>e.key==='attack_'+(i+1)&&e.sigils===10));
 }
 assert.equal(w.remainingHp,0);
 assert.equal(worldBossImpactTotalV108(a),4.2);
 assert.equal(worldBossSigilsEarnedV108(a),WORLD_BOSS_SIGILS_V108.eventCap);
 assert.equal(new Set(a.sigils.map(e=>e.key)).size,a.sigils.length);
 assert.deepEqual(a.sigils.map(e=>e.key).sort(),['attack_1','attack_2','attack_3','donation_1','donation_2','global_0','global_3000','global_7000','impact_0.8','impact_1.8','impact_3'].sort());
 // All three milestone chests and the capped three damage chests.
 assert.deepEqual(a.chests.map(c=>c.kind).sort(),['community_damage_goal','donations_goal','personal_damage','personal_damage','personal_damage','three_attempts']);
 assert.equal(a.damageRolls.filter(r=>r.hit).length,WORLD_BOSS_CHESTS_V108.maxDamageChests);
 // Idempotent: reading the event again pays nothing twice; a fourth attempt is refused.
 assert.deepEqual(syncWorldBossAccountV108({event,world:w,account:a,camp,nowMs:START+9000}),a);
 throwsCode(()=>settleWorldBossAttemptV108({event,world:w,account:a,camp,nowMs:START+9000,result:soloResult('hollowroot','enraged',1),chestRoll:never}),'no_attempts_left');
 const opened=markWorldBossChestOpenedV108(a,a.chests[0].sourceKey);
 throwsCode(()=>markWorldBossChestOpenedV108(opened,a.chests[0].sourceKey),'chest_already_opened');
 throwsCode(()=>markWorldBossChestOpenedV108(a,'missing'),'unknown_chest');
}
{
 // Fallen parties still earn (5), a closed event settles nothing, malformed results are refused.
 const {event,world}=make();
 const a=newWorldBossAccountEventV108(event,'QA_FALLEN');
 const r=settleWorldBossAttemptV108({event,world,account:a,camp,nowMs:START+5,result:soloResult('hollowroot','armored',.5,0),chestRoll:never});
 assert.equal(r.receipt.survived,false);assert.equal(r.receipt.victory,false);assert.equal(r.receipt.impact,.5);
 // Falling after a real contribution still counts as a victory; standing at the end always does.
 const brave=settleWorldBossAttemptV108({event,world,account:a,camp,nowMs:START+5,result:soloResult('hollowroot','armored',.8,0),chestRoll:never});
 assert.equal(brave.receipt.survived,false);assert.equal(brave.receipt.victory,true);assert.equal(brave.receipt.sigilsEarned[0].sigils,10);
 assert.equal(settleWorldBossAttemptV108({event,world,account:a,camp,nowMs:START+5,result:soloResult('hollowroot','armored',.1,1),chestRoll:never}).receipt.victory,true);
 assert.deepEqual(r.receipt.sigilsEarned.map(e=>[e.key,e.sigils]),[['attack_1',5]]);
 assert.equal(r.world.remainingHp,world.remainingHp-Math.floor(bench('hollowroot','armored')*.5));
 assert.equal(r.receipt.chestsEarned.length,0);
 for(const nowMs of [START-1,END])throwsCode(()=>settleWorldBossAttemptV108({event,world,account:a,camp,nowMs,result:soloResult('hollowroot','armored',1),chestRoll:never}),'event_closed');
 throwsCode(()=>donateWorldBossSuppliesV108({event,world,account:a,camp,nowMs:END}),'event_closed');
 const ok=soloResult('hollowroot','armored',1);
 for(const bad of [{...ok,roles:[]},{...ok,roles:Array<WorldBossRoleV108>(WORLD_BOSS_MAX_ROSTER_V108+1).fill('damage')},{...ok,survivors:2},{...ok,phase:'dead' as never},
  {...ok,matchedSubsetMaximum:ok.localBossHpLoss-10},{...ok,localBossHpLoss:-1,matchedSubsetMaximum:-1}])
  assert.throws(()=>settleWorldBossAttemptV108({event,world,account:a,camp,nowMs:START+5,result:bad as WorldBossFightResultV108,chestRoll:never}));
 // The largest party an account can field is settled like any other, against the benchmark of ITS size and roles.
 const fiveRoles:WorldBossRoleV108[]=['tank','damage','damage','support','support'],fiveBench=worldBossRosterBenchmarkV108('hollowroot','armored',fiveRoles);
 const five=settleWorldBossAttemptV108({event,world,account:a,camp,nowMs:START+5,chestRoll:never,
  result:{phase:'armored',roles:fiveRoles,localBossHpLoss:fiveBench,matchedSubsetMaximum:fiveBench,survivors:WORLD_BOSS_MAX_ROSTER_V108}});
 assert.equal(five.receipt.impact,1);assert.equal(five.receipt.creditedDamage,fiveBench);assert.deepEqual(five.account.attempts[0].roles,fiveRoles);
 assert.ok(fiveBench>bench('hollowroot','armored'),'five characters are measured against more than one');
 throwsCode(()=>settleWorldBossAttemptV108({event,world,account:a,camp,nowMs:START+5,result:{...ok,localBossHpLoss:bench('hollowroot','armored'),matchedSubsetMaximum:bench('hollowroot','armored')},chestRoll:()=>10_000}),'invalid_chest_roll');
 throwsCode(()=>settleWorldBossAttemptV108({event,world:{...world,eventId:'OTHER'},account:a,camp,nowMs:START+5,result:ok,chestRoll:never}),'invalid_state');

 // Donating alone advances the camp and pays its 5, but global milestones need a fight of your own.
 const dead=applyWorldBossCommunityDamageV108(event,world,world.remainingHp);
 let d=donateWorldBossSuppliesV108({event,world:dead,account:newWorldBossAccountEventV108(event,'QA_DONOR'),camp,nowMs:START+5});
 assert.equal(worldBossSigilsEarnedV108(d),5);
 assert.deepEqual(d.chests.map(c=>c.kind),['donations_goal']);
 assert.equal(donateWorldBossSuppliesV108({event,world:dead,account:newWorldBossAccountEventV108(event,'QA_DONOR2'),camp:{tracksAtLeastTier1:1},nowMs:START+5}).chests.length,0);
 // Residual Echo: the boss is already down; the fight still counts for you but not for the world.
 const echo=settleWorldBossAttemptV108({event,world:dead,account:d,camp,nowMs:START+6,result:soloResult('hollowroot','enraged',1),chestRoll:never});
 d=echo.account;
 assert.equal(echo.receipt.residualEcho,true);assert.equal(echo.receipt.worldHpDamage,0);assert.equal(echo.receipt.killingBlow,false);
 assert.ok(echo.receipt.creditedDamage>0);assert.equal(echo.receipt.impact,1);
 assert.equal(worldBossSigilsEarnedV108(d),5+10+5+(5+10+15));
 // A killing blow is clamped to what was left.
 const nearly={...world,remainingHp:100};
 const kill=settleWorldBossAttemptV108({event,world:nearly,account:newWorldBossAccountEventV108(event,'QA_KILL'),camp,nowMs:START+7,result:soloResult('hollowroot','enraged',1),chestRoll:never});
 assert.equal(kill.receipt.worldHpDamage,100);assert.equal(kill.receipt.killingBlow,true);assert.equal(kill.world.remainingHp,0);

 // Damage chests: one roll per 0.35 World Impact; no hit, no chest.
 assert.equal(WORLD_BOSS_CHESTS_V108.impactPerRoll,.35);
 const big=soloResult('hollowroot','armored',2);
 const miss=settleWorldBossAttemptV108({event,world,account:newWorldBossAccountEventV108(event,'QA_ROLLS'),camp,nowMs:START+8,result:big,chestRoll:never});
 assert.deepEqual(miss.receipt.damageRolls.map(x=>[x.ordinal,x.hit]),[[1,false],[2,false],[3,false],[4,false]]);
 const keys:string[]=[];
 const second=settleWorldBossAttemptV108({event,world:miss.world,account:miss.account,camp,nowMs:START+9,result:big,chestRoll:k=>{keys.push(k);return 999;}});
 assert.deepEqual(second.receipt.damageRolls.map(x=>x.ordinal),[5,6,7]);
 assert.deepEqual(keys,[5,6,7].map(n=>'wb108:QA_WB108_HOLLOWROOT:QA_ROLLS:damage_'+n));
 assert.equal(second.account.chests.filter(c=>c.kind==='personal_damage').length,3);
 const third=settleWorldBossAttemptV108({event,world:second.world,account:second.account,camp,nowMs:START+10,result:big,chestRoll:()=>{throw Error('cap reached: must not roll');}});
 assert.equal(third.account.chests.filter(c=>c.kind==='personal_damage').length,3);
}

// ---------------------------------------------------------------- 2. Real shared-engine fights of saved characters, every party size
const SECRET=new Uint8Array(32).map((_,i)=>i*7+3);
const PHASES:readonly WorldBossPhaseV108[]=['armored','exposed','enraged'];
const HP_BEFORE=[.78,.45,.12];
const members=(classes:readonly ClassId[]):WbMember[]=>classes.map(classId=>({classId}));
/**
 * The shared pool of a preview realm: 200 reference attempts of an on-band party of three, rounded up to a round
 * number. One attempt of any party (at most five characters) is then a few percent of it, so an attempt never
 * skips a worldwide phase.
 */
const worldPool=(bossId:WorldBossIdV108)=>Math.ceil(200*worldBossRosterBenchmarkV108(bossId,'armored',['tank','damage','support'])/100_000)*100_000;
type Play=ReturnType<typeof playWorldBossAttemptV112>;
interface Played{account:WorldBossAccountEventV108;world:WorldBossWorldV108;plays:Play[];}
function playEvent(bossId:WorldBossIdV108,accountId:string,party:readonly WbMember[],worldMaxHp=worldPool(bossId),secret=SECRET):Played&{event:ReturnType<typeof make>['event']}{
 const {event,world}=createWorldBossEventV108({eventId:'QA_WB108_'+bossId.toUpperCase(),bossId,startsAtMs:START,endsAtMs:END,worldMaxHp});
 const fighters=wbParty(bossId,party);
 let w=world,account=newWorldBossAccountEventV108(event,accountId);
 const plays:Play[]=[];
 for(let i=0;i<3;i++){
  w=applyWorldBossCommunityDamageV108(event,w,Math.max(0,w.remainingHp-Math.round(worldMaxHp*HP_BEFORE[i])));
  const phase=worldBossPhaseV108(event,w);
  assert.equal(phase,PHASES[i]);
  const play=playWorldBossAttemptV112({bossId,phase,fighters,seed:['WB108',event.eventId,accountId,i+1].join(':'),eventId:event.eventId});
  const settled=settleWorldBossAttemptV108({event,world:w,account,camp,nowMs:START+(i+1)*3_600_000,result:play.result,chestRoll:worldBossDamageChestRollV108(secret)});
  assert.equal(settled.receipt.creditedDamage,Math.floor(play.result.matchedSubsetMaximum));
  assert.ok(play.result.matchedSubsetMaximum>=play.fight.localBossHpLoss);
  assert.deepEqual(play.result.roles,party.map(m=>WB_ROLE[m.classId]));
  w=settled.world;account=settled.account;plays.push(play);
 }
 // The realm finishes the boss after your last attempt.
 w=applyWorldBossCommunityDamageV108(event,w,w.remainingHp);
 account=syncWorldBossAccountV108({event,world:w,account,camp,nowMs:END-1});
 return {event,world:w,account,plays};
}
// The reference party of every size an account can field: one to five of its own characters.
assert.deepEqual(WB_REFERENCE_PARTIES.map(p=>p.length),[1,2,3,4,5]);
const SIZE_NAMES=['solo','duo','trio','quartet','quintet'] as const;
const events=WB_REFERENCE_PARTIES.map((classes,i)=>playEvent('hollowroot','QA_'+SIZE_NAMES[i].toUpperCase(),members(classes)));
const [solo,duo,trio,quartet,quintet]=events;
const summary:Record<string,unknown>={};
events.forEach((p,i)=>{
 const name=SIZE_NAMES[i];
 const sigils=worldBossSigilsEarnedV108(p.account),impact=worldBossImpactTotalV108(p.account);
 assert.equal(worldBossAttemptsLeftV108(p.account),0);
 assert.ok(p.account.attempts.every(a=>a.roles.length===i+1));
 // Every party size reaches at least the second Impact milestone with on-band common gear...
 assert.ok(impact>=1.8,`${name} impact ${impact}`);
 // ...and lands in the designed 60-90 Sigil band of an engaged account without donations.
 assert.ok(sigils>=60&&sigils<=90,`${name} sigils ${sigils}`);
 assert.ok(p.account.chests.some(c=>c.kind==='three_attempts')&&p.account.chests.some(c=>c.kind==='community_damage_goal'));
 assert.ok(!p.account.chests.some(c=>c.kind==='donations_goal'));
 summary[name]={credited:worldBossCreditedTotalV108(p.account),impact,sigils,chests:p.account.chests.map(c=>c.kind),
  damageRolls:p.account.damageRolls.length,survived:p.account.attempts.map(a=>a.survived),victories:p.account.attempts.filter(a=>a.victory).length};
 // Damage-chest rolls follow Impact, so every party size rolls at the same pace.
 assert.ok(p.account.damageRolls.length>=5||p.account.damageRolls.filter(r=>r.hit).length===3,`${name} rolls`);
});
// Party size changes how much HP you remove, not how much you are rewarded: Impact stays close.
const impacts=events.map(p=>worldBossImpactTotalV108(p.account));
assert.ok(Math.max(...impacts)-Math.min(...impacts)<=1,`impact spread ${impacts}`);
// Every extra character removes more HP from the shared pool.
const credited=events.map(p=>worldBossCreditedTotalV108(p.account));
assert.ok(credited.every((n,i)=>i===0||n>credited[i-1]),`credited by party size ${credited}`);
// The whole event is reproducible from its seeds.
assert.deepEqual(playEvent('hollowroot','QA_TRIO',members(WB_REFERENCE_PARTIES[2])).account,trio.account);

// The replay shown to the player is the engine's own log, regrouped.
for(const p of [trio,quartet,quintet])for(const play of p.plays){
 const {replay,fight}=play,size=fight.roles.length;
 assert.equal(replay.party.length,size);assert.equal(replay.events.at(-1)!.type,'battle_end');
 assert.deepEqual(replay.party.map(m=>m.characterId),fight.roles.map((_,i)=>'hero_'+(i+1)));
 assert.ok(replay.party.every(m=>m.level===25&&m.maxHp>0&&m.companionId===null));
 assert.equal(replay.tonicItemId,null);
 // About 140 beats per character at most: a replay stays a small document.
 assert.ok(replay.events.length>=40&&replay.events.length<=140*size,`replay size ${replay.events.length} for ${size}`);
 assert.ok(replay.events.every((e,i)=>i===0||e.round>=replay.events[i-1].round));
 assert.ok(replay.events.every(e=>e.round>=1&&e.round<=15));
 const bossHits=fight.combat.events.filter(e=>e.type==='damage'&&e.actorId===fight.combat.enemies[0].definition.id).reduce((n,e)=>n+(e.amount??0),0);
 const shown=replay.events.filter(e=>e.type==='strike'&&e.actorId==='HOLLOWROOT').reduce((n,e)=>n+(e.amount??0),0);
 assert.ok(Math.abs(bossHits-shown)<=Math.max(5,bossHits*.05),'boss damage shown differs from the log');
 const ledgerTotal=replay.ledger.reduce((n,r)=>n+r.bossHpDamage,0);
 assert.ok(Math.abs(ledgerTotal-fight.localBossHpLoss)<=size,'the ledger splits exactly the HP the party removed');
 assert.ok(replay.ledger.every(r=>r.companionAssists===0));
 assert.ok(replay.events.some(e=>e.type==='guard_break'));
}
// Companions: each character's own companion is in the party list, acts in the log and is counted in the ledger.
{
 const party:WbMember[]=[{classId:'IRONWARDEN',companionId:'UNIT_001'},{classId:'WAYFINDER'},{classId:'STONECALLER',companionId:'UNIT_003'}];
 const play=playWorldBossAttemptV112({bossId:'hollowroot',phase:'exposed',fighters:wbParty('hollowroot',party),tonicItemId:'GREATER_WARD_TONIC',seed:'WB112:companions',eventId:'QA_WB108_HOLLOWROOT'});
 assert.deepEqual(play.replay.party.map(m=>m.companionId),['UNIT_001',null,'UNIT_003']);
 assert.equal(play.replay.tonicItemId,'GREATER_WARD_TONIC');
 assert.ok(play.replay.ledger[0].companionAssists>0&&play.replay.ledger[2].companionAssists>0);assert.equal(play.replay.ledger[1].companionAssists,0);
 const beats=play.replay.events.filter(e=>e.type.startsWith('companion_'));
 // (A companion strike the Guard swallowed whole is still a beat, without an amount.)
 assert.ok(beats.length>0&&beats.every(e=>/^companion_(strike|heal|shield)$/.test(e.type))&&beats.some(e=>e.type==='companion_strike'&&(e.amount??0)>0));
 assert.deepEqual([...new Set(beats.map(e=>e.actorId+'|'+e.abilityId))].sort(),['hero_1|COMPANION_UNIT_001','hero_3|COMPANION_UNIT_003']);
 // A companion's damage is part of its character's share, so the ledger still adds up to the party's total.
 assert.ok(Math.abs(play.replay.ledger.reduce((n,r)=>n+r.bossHpDamage,0)-play.fight.localBossHpLoss)<=3);
}

// ---------------------------------------------------------------- 3. Chests open into real V96 loot
{
 const chest=trio.account.chests[0];
 const open=()=>openWorldBossChestV108({secret:SECRET,sourceKey:chest.sourceKey,bossId:'hollowroot',kind:chest.kind,ownedSlots:[]});
 const receipt=open();
 assert.deepEqual(open(),receipt);
 assert.equal(receipt.granted,false);
 assert.deepEqual(receipt.resources.map(r=>r.itemId),['gold','companion_essence','gem_dust','tempering_dust','IRONWOOD_LOG']);
 assert.ok(receipt.resources.every(r=>r.quantity>0&&r.name!==r.itemId));
 assert.notDeepEqual(openWorldBossChestV108({secret:new Uint8Array(32).fill(9),sourceKey:chest.sourceKey+'x',bossId:'hollowroot',kind:chest.kind,ownedSlots:[]}).sourceKey,receipt.sourceKey);
 let gear=0;const N=3000,slots=new Set<string>();
 for(let i=0;i<N;i++){
  const r=openWorldBossChestV108({secret:SECRET,sourceKey:'wb108:qa_stats_event:qa_account:damage_'+i,bossId:'sunscar',kind:'personal_damage',ownedSlots:[]});
  if(r.gear){gear++;slots.add(r.gear.slot);assert.equal(r.gear.skill,'mining');assert.equal(r.gear.combatPowerBonus,0);
   assert.ok(r.gear.gatheringSpeedBasisPoints>0&&r.gear.quality>=0&&r.gear.quality<=100);assert.ok(r.gear.itemId.startsWith('WB64_SUNFORGED_PROSPECTOR_'));}
 }
 assert.ok(gear/N>.08&&gear/N<.12,`gear rate ${gear/N}`);
 assert.equal(slots.size,10);
 // A hit prefers a slot the account does not own yet.
 const owned=WORLD_BOSS_GATHERING_SLOTS.filter(s=>s!=='ring');
 let preferred=0;
 for(let i=0;i<600;i++){
  const r=openWorldBossChestV108({secret:SECRET,sourceKey:'wb108:qa_owned_event:qa_account:damage_'+i,bossId:'frostmarch',kind:'three_attempts',ownedSlots:owned});
  if(r.gear){assert.equal(r.gear.slot,'ring');preferred++;}
 }
 assert.ok(preferred>30);
 assert.throws(()=>openWorldBossChestV108({secret:new Uint8Array(8),sourceKey:chest.sourceKey,bossId:'hollowroot',kind:chest.kind,ownedSlots:[]}));
 assert.throws(()=>openWorldBossChestV108({secret:SECRET,sourceKey:chest.sourceKey,bossId:'hollowroot',kind:'mystery' as never,ownedSlots:[]}));
 summary.gearRate=Math.round(gear/N*1000)/10+'%';
}

// ---------------------------------------------------------------- 4. World Sigil shop
const shopWindow=(eventId:string,bossId:WorldBossIdV108):WorldSigilShopWindowV108=>({eventId,featuredBossId:bossId,opensAtMs:START,closesAtMs:START+14*DAY});
{
 assert.equal(WORLD_SIGIL_COLLECTIBLES_V108.length,12);
 assert.equal(new Set([...WORLD_SIGIL_COLLECTIBLES_V108,...WORLD_SIGIL_UTILITY_SHELF_V108].map(i=>i.itemId)).size,16);
 for(const boss of ['hollowroot','sunscar','frostmarch'] as const)
  assert.deepEqual(WORLD_SIGIL_COLLECTIBLES_V108.filter(i=>i.bossId===boss).map(i=>[i.slot,i.price,i.rarity]),
   [['emote',120,'epic'],['border',180,'epic'],['background',240,'epic'],['pet',360,'epic']]);
 assert.deepEqual(WORLD_SIGIL_COLLECTIBLES_V108.filter(i=>i.slot==='pet').map(i=>i.name),['Heartwood Sprout','Sunscale Hatchling','Rimebound Wisp']);
 assert.deepEqual(WORLD_SIGIL_UTILITY_SHELF_V108.map(i=>[i.price,i.perEventLimit]),[[15,2],[35,1],[50,1],[60,1]]);
 assert.ok(WORLD_SIGIL_COLLECTIBLES_V108.filter(i=>i.slot==='emote').every(i=>i.activeBonus===null&&i.ownedBonus===null));

 // Sigils flow from the event ledger into the account-wide wallet exactly once.
 let wallet=newWorldSigilWalletV108('QA_TRIO');
 const credit=(p:Played&{event:{eventId:string}})=>{for(const e of p.account.sigils)wallet=creditWorldSigilsV108(wallet,p.event.eventId+':'+e.key,e.sigils);};
 // The walkthrough needs an account that reached the top Impact milestone; which party sizes do is seed luck around Impact 3.0.
 const shopper=events.find(p=>worldBossSigilsEarnedV108(p.account)>=90);assert.ok(shopper,'no reference party earned 90 Sigils');
 credit(shopper);credit(shopper);
 const earned=worldBossSigilsEarnedV108(shopper.account);
 assert.equal(wallet.balance,earned);assert.equal(wallet.lifetimeEarned,earned);
 const win=shopWindow(shopper.event.eventId,'hollowroot'),now=START+DAY;
 let view=worldSigilShopViewV108(wallet,win,now);
 assert.deepEqual(view.featured.map(o=>o.item.itemId),['WBS_HOLLOWROOT_EMOTE','WBS_HOLLOWROOT_BORDER','WBS_HOLLOWROOT_BACKGROUND','WBS_HOLLOWROOT_PET']);
 assert.equal(view.archive.length,8);assert.ok(view.archive.every(o=>o.state==='preview_only'));
 assert.equal(view.rotatesInMs,13*DAY);
 assert.equal(view.featured[3].state,'insufficient_sigils');assert.equal(view.featured[3].missingSigils,360-earned);
 // Utility shelf: choice, per-event limit, exact debit, replay-safe receipt.
 throwsCode(()=>purchaseWorldSigilItemV108({wallet,window:win,nowMs:now,requestId:'req-1',itemId:'WBS_BASIC_SUPPLY_CRATE'}),'invalid_option');
 throwsCode(()=>purchaseWorldSigilItemV108({wallet,window:win,nowMs:now,requestId:'req-1',itemId:'WBS_BASIC_SUPPLY_CRATE',optionId:'gold'}),'invalid_option');
 const first=purchaseWorldSigilItemV108({wallet,window:win,nowMs:now,requestId:'req-1',itemId:'WBS_BASIC_SUPPLY_CRATE',optionId:'ironwood_log'});
 assert.equal(first.replayed,false);assert.equal(first.wallet.balance,earned-15);
 assert.deepEqual(first.receipt.grant,{kind:'item',itemId:'IRONWOOD_LOG',name:'Ironwood Log',quantity:20});
 const replay=purchaseWorldSigilItemV108({wallet:first.wallet,window:win,nowMs:now+5,requestId:'req-1',itemId:'WBS_BASIC_SUPPLY_CRATE',optionId:'ironwood_log'});
 assert.equal(replay.replayed,true);assert.deepEqual(replay.receipt,first.receipt);assert.deepEqual(replay.wallet,first.wallet);
 throwsCode(()=>purchaseWorldSigilItemV108({wallet:first.wallet,window:win,nowMs:now,requestId:'req-1',itemId:'WBS_BONDSTONE'}),'request_reused');
 wallet=purchaseWorldSigilItemV108({wallet:first.wallet,window:win,nowMs:now,requestId:'req-2',itemId:'WBS_BASIC_SUPPLY_CRATE',optionId:'moss_fiber'}).wallet;
 throwsCode(()=>purchaseWorldSigilItemV108({wallet,window:win,nowMs:now,requestId:'req-3',itemId:'WBS_BASIC_SUPPLY_CRATE',optionId:'moss_fiber'}),'sold_out');
 // The limit is per event: the next event's shelf is fresh, the wallet carries over.
 const nextWin={...shopWindow('QA_WB108_SUNSCAR','sunscar'),opensAtMs:START+14*DAY,closesAtMs:START+28*DAY};
 const later=purchaseWorldSigilItemV108({wallet,window:nextWin,nowMs:START+15*DAY,requestId:'req-4',itemId:'WBS_BASIC_SUPPLY_CRATE',optionId:'moss_fiber'});
 assert.equal(later.wallet.balance,earned-45);
 const single=purchaseWorldSigilItemV108({wallet,window:win,nowMs:now,requestId:'req-5',itemId:'WBS_BONDSTONE'});
 assert.deepEqual(single.receipt.grant,{kind:'bondstones',itemId:undefined,name:'Bondstone',quantity:1});
 throwsCode(()=>purchaseWorldSigilItemV108({wallet,window:win,nowMs:now,requestId:'req-6',itemId:'WBS_NOPE'}),'unknown_item');
 throwsCode(()=>purchaseWorldSigilItemV108({wallet,window:win,nowMs:START+14*DAY,requestId:'req-6',itemId:'WBS_BONDSTONE'}),'closed');
 throwsCode(()=>purchaseWorldSigilItemV108({wallet,window:win,nowMs:now,requestId:'req-6',itemId:'WBS_HOLLOWROOT_PET'}),'insufficient_sigils');

 // Collectibles: only the featured boss, once per account, kept forever.
 let rich=newWorldSigilWalletV108('QA_RICH');
 for(let i=0;i<9;i++)rich=creditWorldSigilsV108(rich,'QA_EVENT_'+i+':total',100);
 throwsCode(()=>purchaseWorldSigilItemV108({wallet:rich,window:win,nowMs:now,requestId:'c-0',itemId:'WBS_SUNSCAR_PET'}),'preview_only');
 throwsCode(()=>purchaseWorldSigilItemV108({wallet:rich,window:win,nowMs:now,requestId:'c-0',itemId:'WBS_HOLLOWROOT_PET',optionId:'x'}),'invalid_option');
 let n=0;
 for(const offer of worldSigilShopViewV108(rich,win,now).featured){
  const bought=purchaseWorldSigilItemV108({wallet:rich,window:win,nowMs:now,requestId:'c-'+(++n),itemId:offer.item.itemId});
  assert.deepEqual(bought.receipt.grant,{kind:'collectible',itemId:offer.item.itemId,name:offer.item.name,quantity:1});
  rich=bought.wallet;
 }
 assert.equal(rich.balance,900-(120+180+240+360));
 throwsCode(()=>purchaseWorldSigilItemV108({wallet:rich,window:win,nowMs:now,requestId:'c-9',itemId:'WBS_HOLLOWROOT_PET'}),'owned');
 view=worldSigilShopViewV108(rich,nextWin,START+15*DAY);
 assert.ok(view.archive.filter(o=>o.item.itemId.startsWith('WBS_HOLLOWROOT')).every(o=>o.state==='owned'));
 assert.ok(view.featured.every(o=>o.item.itemId.startsWith('WBS_SUNSCAR')));
 assert.equal(rich.ownedCollectibles.length,4);
 assert.equal(rich.lifetimeEarned,900);
 throwsCode(()=>creditWorldSigilsV108(rich,'k',101),'invalid_credit');
}

// ---------------------------------------------------------------- 5. Per-event rankings
const rowOf=(p:Played,displayName:string):WorldBossRankingRowV108=>({accountId:p.account.accountId,displayName,attempts:p.account.attempts.length,
 creditedDamage:worldBossCreditedTotalV108(p.account),impact:worldBossImpactTotalV108(p.account),
 bestAttemptDamage:Math.max(0,...p.account.attempts.map(a=>a.creditedDamage)),reachedAtMs:p.account.attempts.at(-1)?.settledAtMs??0});
{
 const rows=[rowOf(solo,'Solo'),rowOf(duo,'Duo'),rowOf(trio,'Trio'),rowOf(quartet,'Quartet'),rowOf(quintet,'Quintet'),
  {accountId:'QA_IDLE',displayName:'Idle',attempts:0,creditedDamage:0,impact:0,bestAttemptDamage:0,reachedAtMs:0}];
 const damage=rankWorldBossBoardV108(rows,'damage','QA_SOLO');
 assert.equal(damage.length,5);
 assert.deepEqual(damage.map(r=>r.rank),[1,2,3,4,5]);
 // The damage board follows HP removed, so the largest party leads it; the Impact board is measured per party size.
 assert.deepEqual(damage.map(r=>r.accountId),['QA_QUINTET','QA_QUARTET','QA_TRIO','QA_DUO','QA_SOLO']);
 // Season damage ranks rows the store already summed over a rotation: up to nine attempts each.
 assert.equal(rankWorldBossBoardV108(rows,'season').length,5);
 assert.equal(rankWorldBossBoardV108([{...rows[0],attempts:9,party:[{classId:'WAYFINDER',level:25}]}],'season')[0].party![0].classId,'WAYFINDER');
 // Testers may attack more than three times, so nine attempts at one boss are a valid row now. What stays impossible is refused:
// more attempts than the test limit, and more Impact than the attempts can have earned.
assert.equal(rankWorldBossBoardV108([{...rows[0],attempts:9}],'damage')[0].attempts,9);
assert.throws(()=>rankWorldBossBoardV108([{...rows[0],attempts:5001}],'damage'),/invalid_row/);
assert.throws(()=>rankWorldBossBoardV108([{...rows[0],attempts:3,impact:4.3}],'damage'),/invalid_row/);
 assert.ok(damage.every((r,i)=>i===0||r.creditedDamage<=damage[i-1].creditedDamage));
 assert.equal(damage.find(r=>r.isViewer)!.accountId,'QA_SOLO');
 // Ties share a rank; whoever got there first is listed first, then the lower account ID.
 const tie=(accountId:string,reachedAtMs:number,creditedDamage=1000):WorldBossRankingRowV108=>({accountId,displayName:accountId,attempts:1,creditedDamage,impact:1,bestAttemptDamage:creditedDamage,reachedAtMs});
 const tied=rankWorldBossBoardV108([tie('C',50),tie('B',20),tie('A',20),tie('Z',1,2000),tie('Y',99,500)],'damage');
 assert.deepEqual(tied.map(r=>[r.accountId,r.rank]),[['Z',1],['A',2],['B',2],['C',2],['Y',5]]);
 // The viewer is always shown, also when far outside the visible page.
 const many=Array.from({length:120},(_,i)=>tie('ACC'+String(i).padStart(3,'0'),i,100_000-i*10));
 const view=worldBossBoardViewV108(many,'damage','ACC099',50);
 assert.equal(view.top.length,50);assert.equal(view.viewer!.rank,100);assert.equal(view.viewerTopPercent,84);
 assert.deepEqual(view.aroundViewer.map(r=>r.rank),[98,99,100,101,102]);
 assert.equal(worldBossBoardViewV108(many,'season','ACC005',50).aroundViewer.length,0);
 assert.equal(worldBossBoardViewV108(many,'damage',null).viewer,null);
 const archive=archiveWorldBossEventV108({eventId:'QA_WB108_HOLLOWROOT',bossId:'hollowroot',endedAtMs:END,defeated:true,rows,viewerAccountId:'QA_DUO'});
 assert.equal(archive.participants,5);assert.equal(archive.podium.damage.length,3);assert.equal(archive.viewer.damage!.accountId,'QA_DUO');
 assert.throws(()=>rankWorldBossBoardV108([tie('A',1),tie('A',2)],'damage'));
 assert.throws(()=>rankWorldBossBoardV108([{...tie('A',1),impact:9}],'damage'));
 assert.throws(()=>rankWorldBossBoardV108([tie('A',1)],'gold' as never));
 summary.board=damage.map(r=>[r.rank,r.displayName,r.creditedDamage,r.impact]);
}
// Benchmarks exist for every boss the rotation can feature.
for(const boss of ['hollowroot','sunscar','frostmarch'] as const)assert.equal(Object.keys(WORLD_BOSS_ROLE_BENCHMARKS_V108[boss]).length,3);

// ---------------------------------------------------------------- 6. Fixture for the hidden developer preview
const out=process.env.WB_WRITE_SEASON_FIXTURE;
if(out){
 const bossId='hollowroot' as const,eventId='PREVIEW_WB108_HOLLOWROOT',accountId='PREVIEW_ACCOUNT',worldMaxHp=worldPool(bossId);
 // The preview offers a party of one, two or three. In the party of three every character brings its own companion.
 const parties:WbMember[][]=[members(WB_REFERENCE_PARTIES[0]),members(WB_REFERENCE_PARTIES[1]),
  WB_REFERENCE_PARTIES[2].map((classId,i)=>({classId,companionId:'UNIT_00'+(i+1)}))];
 // The realm has raised two War Camp tracks to Tier I; the recorded fights are fought with those bonuses.
 const campLevels={fortifications:1,fieldProvisions:1,siegecraft:0} as const;
 const attempts=parties.map(party=>PHASES.map((phase,i)=>{
  const play=playWorldBossAttemptV112({bossId,phase,fighters:wbParty(bossId,party),seed:['WB108',eventId,accountId,party.length,i+1].join(':'),eventId,camp:campLevels});
  // Events are stored as [round,type,abilityId,actorId,targetId,amount,absorbed,detail] rows (0 = absent) to keep the bundle small.
  return {result:play.result,replay:{...play.replay,events:play.replay.events.map(e=>[e.round,e.type,e.abilityId,e.actorId??0,e.targetId??0,e.amount??0,e.absorbed??0,e.detail??0])}};
 }));
 // Sample entropy chosen so the preview shows both a damage chest and an equipment drop (real odds stay 10%).
 let secret=SECRET,rolls:number[]=[],receipts:Record<string,unknown>={};
 const chestKey=(suffix:string)=>('wb108:'+eventId+':'+accountId+':'+suffix).toLowerCase();
 for(let s=0;s<500;s++){
  secret=new Uint8Array(32).map((_,i)=>(i*13+s*31+5)&255);
  const roll=worldBossDamageChestRollV108(secret);
  rolls=Array.from({length:40},(_,i)=>roll(chestKey('damage_'+(i+1))));
  const earned:[string,'donations_goal'|'three_attempts'|'community_damage_goal'|'personal_damage'][]=[
   [chestKey('donations_goal'),'donations_goal'],[chestKey('three_attempts'),'three_attempts'],[chestKey('community_damage_goal'),'community_damage_goal'],
   ...rolls.map((r,i)=>[chestKey('damage_'+(i+1)),'personal_damage'] as [string,'personal_damage']).filter((_,i)=>rolls[i]<1000)];
  receipts=Object.fromEntries(earned.map(([sourceKey,kind])=>[sourceKey,openWorldBossChestV108({secret,sourceKey,bossId,kind,ownedSlots:[]})]));
  const early=rolls.slice(0,4).some(r=>r<1000);
  const gearInMilestone=[chestKey('three_attempts'),chestKey('community_damage_goal')].some(k=>(receipts[k] as {gear:unknown}).gear!==null);
  if(early&&gearInMilestone)break;
 }
 const names=['Thornwick','Maren','Oskhar','Liriel','Bram','Ysolde','Kaelen','Dunmore','Fennick','Sable','Roderic','Miravel','Corvin','Halda','Emberly','Tolan'];
 // Sample accounts of one to five characters. A "1" is a character that brings a companion.
 const m=(classId:ClassId,companion:0|1=0)=>({classId,companion});
 const comps:{classId:ClassId;companion:0|1}[][]=[
  [m('IRONWARDEN',1),m('WAYFINDER',1),m('RAVAGER',1),m('STONECALLER',1),m('DAWNKEEPER',1)],[m('IRONWARDEN',1),m('RAVAGER',1),m('HEXWEAVER',1),m('STONECALLER')],[m('WAYFINDER',1),m('RAVAGER',1)],
  [m('IRONWARDEN'),m('RAVAGER'),m('STONECALLER')],[m('WAYFINDER',1)],[m('BASTION'),m('RAVAGER'),m('HEXWEAVER'),m('KNIFE_DANCER'),m('STONECALLER')],[m('IRONWARDEN'),m('HEXWEAVER')],
  [m('HEXWEAVER',1),m('STONECALLER',1)],[m('RAVAGER')],[m('IRONWARDEN'),m('WAYFINDER'),m('RAVAGER')],[m('STONECALLER'),m('WAYFINDER',1)],[m('HEXWEAVER')],
  [m('IRONWARDEN',1)],[m('RAVAGER',1),m('STONECALLER')],[m('DREADGUARD',1),m('WAYFINDER'),m('HEXWEAVER'),m('DAWNKEEPER')],[m('STONECALLER',1)],
 ];
 const rivalParty=(comp:typeof comps[number]):WbMember[]=>comp.map((c,i)=>c.companion?{classId:c.classId,companionId:'UNIT_00'+(i+1)}:{classId:c.classId});
 const rivalRows=(boss:WorldBossIdV108,event:string,attemptCount:(i:number)=>number):WorldBossRankingRowV108[]=>comps.map((comp,i)=>{
  const id='RIVAL_'+String(i+1).padStart(2,'0'),pool=worldPool(boss);
  const p=createWorldBossEventV108({eventId:event,bossId:boss,startsAtMs:START,endsAtMs:END,worldMaxHp:pool});
  const fighters=wbParty(boss,rivalParty(comp));
  let w=p.world,account=newWorldBossAccountEventV108(p.event,id);
  for(let a=0;a<attemptCount(i);a++){
   w=applyWorldBossCommunityDamageV108(p.event,w,Math.max(0,w.remainingHp-Math.round(pool*HP_BEFORE[a])));
   const phase=worldBossPhaseV108(p.event,w);
   const fight=fightWorldBossV112({bossId:boss,phase,fighters,seed:['WB108',event,id,a+1].join(':'),eventId:event});
   const settled=settleWorldBossAttemptV108({event:p.event,world:w,account,camp,nowMs:START+(a+1)*3_600_000+i*60_000,
    result:{phase,roles:fight.roles,localBossHpLoss:fight.localBossHpLoss,matchedSubsetMaximum:fight.localBossHpLoss,survivors:fight.survivors},chestRoll:never});
   w=settled.world;account=settled.account;
  }
  return rowOf({account,world:w,plays:[]},names[i]);
 });
 const rivals=rivalRows(bossId,eventId,i=>3-(i%5===4?1:0));
 const viewerPast=(boss:WorldBossIdV108)=>{const p=playEvent(boss,accountId,parties[2]);return {...rowOf(p,'You'),accountId};};
 const pastEvents=([['frostmarch','PREVIEW_WB108_FROSTMARCH',START-14*DAY,true],['sunscar','PREVIEW_WB108_SUNSCAR',START-28*DAY,false]] as const).map(([boss,event,endedAtMs,defeated])=>
  archiveWorldBossEventV108({eventId:event,bossId:boss,endedAtMs:endedAtMs+2*DAY,defeated,rows:[...rivalRows(boss,event,()=>3),viewerPast(boss)],viewerAccountId:accountId}));
 const fixture={generatedBy:'backend/online/tests/world-boss-season-v112.ts',
  event:{eventId,bossId,startsAtMs:START,endsAtMs:END,worldMaxHp},accountId,camp,campLevels,
  worldHpBeforeAttempt:HP_BEFORE.map(f=>Math.round(worldMaxHp*f)),
  attempts,damageChestRolls:rolls,chestReceipts:receipts,rivals,pastEvents,startingSigils:150};
 writeFileSync(out,
  '/** GENERATED by backend/online/tests/world-boss-season-v112.ts (WB_WRITE_SEASON_FIXTURE).\n'+
  ' * Real shared-engine World Boss fights of on-band saved characters, recorded for the hidden developer preview. Do not edit. */\n'+
  'export const WORLD_BOSS_SEASON_FIXTURE_V108='+JSON.stringify(fixture)+';\n');
 console.log('WORLD_BOSS_V112_SEASON_FIXTURE written: '+out);
}
console.log(JSON.stringify({kind:'WORLD_BOSS_V112_SEASON_NOT_LIVE',summary}));
console.log('world-boss-season-v112: PASS (real saved characters, parties of 1-5: fight -> world HP/phase -> Impact -> 100-Sigil ledger -> V96 chests -> Sigil shop -> per-event rankings; deterministic, idempotent, nothing live)');
