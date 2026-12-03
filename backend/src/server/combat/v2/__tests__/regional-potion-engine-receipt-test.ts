import assert from 'node:assert/strict';
import type {CombatInput,CombatResult,CombatStats} from '../../types';
import {prepareChoiceEncounterV2,CHOICE_POLICY_VERSION,type ChoicePlayerSource,type ChoiceEnemySource} from '../choice-progression-engine-authority';
import {enemyV2SnapshotDigest as digest} from '../enemy-engine-authority';
import {LAUNCH_COMPLETION_RULESET} from './regional-completion-launch-policy';
import {replayPotionTerminalReviewV2,countPotionEventsReviewV2,type PotionEngineReservation} from './regional-potion-engine-receipt-review';
import {SOLO_POTION_REVIEW_EVENT} from '../solo-potion-review';
const stats:CombatStats={maxHp:100,attackPower:1,defense:0,healingPower:0,accuracy:100000,evasion:0,critChance:0,critMultiplier:1.5,haste:0};
const player:ChoicePlayerSource={actorId:'QA_PLAYER_RAVAGER',accountId:'QA_A',characterId:'QA_C',classId:'RAVAGER',level:45,revision:1,selectedNodeIds:[],policyVersion:CHOICE_POLICY_VERSION};
const enemy:ChoiceEnemySource={actorId:'BOSS_002',kitId:'QA_POTION_TEST',revision:1,resistanceBps:{}};
function fixture(seed:number,quantity:number,mode:'pressure'|'victory'|'wipe'='pressure'){
 const input:CombatInput={seed:'choice-matrix-potion-receipt-'+seed,maxDurationMs:5000,players:[
 {id:player.actorId,classId:'Ravager',name:'QA',team:'players',role:'damage',level:45,stats:{...stats,attackPower:mode==='victory'?100000:1},
 basicAttackMs:1000,basicAttackCoeff:1,abilities:[],combatV2:{version:2,resource:'fury',specializationId:'v2:spec:ravager:berserker'}}],
 enemies:[{id:enemy.actorId,name:'QA Sand Tyrant',team:'enemies',role:'enemy',boss:true,level:45,
 stats:{...stats,maxHp:mode==='victory'?10:10000,attackPower:mode==='wipe'?100000:mode==='victory'?1:55},
 basicAttackMs:2000,basicAttackCoeff:1,abilities:[]}]};
 let inputDigest='',effectDigest='';
 prepareChoiceEncounterV2(input,[player],[enemy],(_i,_p,_e,d,_g,f)=>{inputDigest=d;effectDigest=f;return true;});
 const r:PotionEngineReservation={accountId:player.accountId,characterId:player.characterId,actorId:player.actorId,
 attemptId:'QA_ATTEMPT_'+seed,receiptId:'QA_RECEIPT_'+seed,bossId:'BOSS_002',revision:1,startedAtMs:1000,
 ruleset:LAUNCH_COMPLETION_RULESET,prerequisiteQuestId:'SUNQ_008',prerequisiteReceiptId:'QA_QUEST',
 sourceDigest:digest({input,player,enemy}),inputDigest,effectDigest,stock:{itemId:'RIVERHEART_DRAUGHT',quantity,thresholdPct:50}};
 const fingerprint=digest(r);
 const verify=(value:PotionEngineReservation)=>digest(value)===fingerprint;
 return {input,r,verify,run:()=>replayPotionTerminalReviewV2(r,input,player,enemy,verify)};
}
let usedCases=0;
for(let seed=0;seed<12;seed++)for(const quantity of [0,1,2,3]){
 const f=fixture(seed,quantity),receipt=f.run();
 assert.deepEqual(receipt,f.run());assert.equal(receipt.terminal.eventDigest,receipt.usage.eventDigest);
 assert.equal(receipt.usage.attemptId,f.r.attemptId);assert.equal(receipt.reservationDigest,digest(f.r));
 assert.ok(receipt.usage.used<=quantity);assert.equal(receipt.releaseEnabled,false);
 if(receipt.usage.used>0)usedCases++;
}
assert.ok(usedCases>0,'Expected actual engine potion consumption');
const f=fixture(100,3),win=fixture(101,3,'victory').run(),wipe=fixture(102,3,'wipe').run();
assert.equal(win.terminal.reason,'victory');assert.equal(wipe.terminal.reason,'wipe');
assert.equal(wipe.terminal.playerHp,0);
assert.throws(()=>replayPotionTerminalReviewV2({...f.r,stock:{...f.r.stock,quantity:4}},f.input,player,enemy,()=>true),/reservation_mismatch/);
assert.throws(()=>replayPotionTerminalReviewV2({...f.r,stock:{...f.r.stock,quantity:2}},f.input,player,enemy,f.verify),/reservation_unverified/);
assert.throws(()=>replayPotionTerminalReviewV2({...f.r,effectDigest:'a'.repeat(64)},f.input,player,enemy,()=>true),/unverified_source/);
assert.throws(()=>replayPotionTerminalReviewV2(f.r,f.input,{...player,characterId:'OTHER'},enemy,f.verify),/reservation_mismatch/);
const event={atMs:1,type:'heal' as const,actorId:player.actorId,targetId:player.actorId,abilityId:SOLO_POTION_REVIEW_EVENT+'RIVERHEART_DRAUGHT',amount:35,detail:'private_review_consumed_one_equipped_potion'};
const eventResult={events:[event],durationMs:10} as CombatResult;
assert.equal(countPotionEventsReviewV2(eventResult,player.actorId,f.r.stock),1);
assert.throws(()=>countPotionEventsReviewV2({...eventResult,events:[event,event,event,event]},player.actorId,f.r.stock),/overuse/);
assert.throws(()=>countPotionEventsReviewV2({...eventResult,events:[{...event,actorId:'OTHER'}]},player.actorId,f.r.stock),/event_mismatch/);
console.log('PASS: actual private engine replay, 48 stock/seed cases, terminal identity, deterministic usage, victory/wipe and negative evidence');
