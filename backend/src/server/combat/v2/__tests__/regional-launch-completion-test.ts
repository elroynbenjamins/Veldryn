import {strict as assert} from 'node:assert';
import {createCompletionLedgerReviewV2,completionAccessReviewV2,reviewCompletionVictoryV2,type CompletionVictoryEvidenceV2} from './regional-completion-ledger-review';
import {completionReviewProfile,LAUNCH_COMPLETION_RULESET} from './regional-completion-launch-policy';
import {replayRegionalCompletionReceiptReviewV2} from './regional-completion-engine-receipt-review';
import {createCompletionBossReviewV2,type CompletionBossIdV2} from './regional-completion-boss-review';
import {enemyV2SnapshotDigest} from '../enemy-engine-authority';
import type {CombatInput,CombatantDefinition} from '../../types';
import {runRegionalCompletionLedgerReviewV2} from './regional-completion-ledger-boundaries';
import {runCompletionTransactionReviewV2} from './regional-completion-transaction-boundaries';
const id={accountId:'QA_A',characterId:'QA_A1'};
const ledger=createCompletionLedgerReviewV2(id);
function receipt(bossId:CompletionBossIdV2,levelAtStart:number,receiptId:string,quest?:string):CompletionVictoryEvidenceV2{
 return {...id,bossId,levelAtStart,receiptId,kind:'regional_completion',ruleset:LAUNCH_COMPLETION_RULESET,inputDigest:'a'.repeat(64),eventDigest:'b'.repeat(64),reason:'victory',victory:true,enemyHp:0,playerHp:20,completedAtMs:1000,...(quest?{prerequisiteQuestId:quest,prerequisiteReceiptId:'QA_'+quest}:{})};
}
const knight=receipt('FALLEN_KNIGHT',25,'K'),sand=receipt('BOSS_002',45,'S','SUNQ_008'),frost=receipt('BOSS_003',60,'F','FRQ_008');
const stored=new Map([knight,sand,frost].map(x=>[x.receiptId,JSON.stringify(x)]));
const verify=(e:Readonly<CompletionVictoryEvidenceV2>)=>stored.get(e.receiptId)===JSON.stringify(e);
const settle=(l:typeof ledger,e:CompletionVictoryEvidenceV2)=>reviewCompletionVictoryV2(l,e,verify,LAUNCH_COMPLETION_RULESET);
assert.equal(completionReviewProfile('BOSS_002','completion-v2-review')?.level,50);
assert.equal(completionReviewProfile('BOSS_003','completion-v2-review')?.level,75);
assert.equal(completionReviewProfile('BOSS_002',LAUNCH_COMPLETION_RULESET)?.tier,4);
assert.equal(completionReviewProfile('BOSS_003',LAUNCH_COMPLETION_RULESET)?.tier,5);
assert.throws(()=>settle(ledger,sand),/region_locked/);
const one=settle(ledger,knight).ledger;
assert.throws(()=>settle(one,frost),/region_locked/);
for(const invalid of [{...sand,levelAtStart:44},{...sand,levelAtStart:61},{...sand,prerequisiteQuestId:'FRQ_008'},{...sand,prerequisiteReceiptId:''},{...sand,ruleset:'completion-v2-review' as const}]){
 stored.set(invalid.receiptId,JSON.stringify(invalid));
 assert.throws(()=>settle(one,invalid),/invalid_completion_victory/);
}
stored.set(sand.receiptId,JSON.stringify(sand));
assert.throws(()=>reviewCompletionVictoryV2(one,sand,verify),/invalid_completion_victory/);
const two=settle(one,sand).ledger;
assert.equal(completionAccessReviewV2(two).frostmarch,true);
for(const levelAtStart of [59,61,75]){
 const invalid={...frost,levelAtStart};stored.set('F',JSON.stringify(invalid));
 assert.throws(()=>settle(two,invalid),/invalid_completion_victory/);
}
stored.set('F',JSON.stringify(frost));
const three=settle(two,frost).ledger;
assert.equal(completionAccessReviewV2(three).frostCompletionRecorded,true);
assert.equal(completionAccessReviewV2(three).region4,false);
assert.equal(settle(three,frost).duplicate,true);
assert.equal(ledger.entries.length,0);
assert.throws(()=>reviewCompletionVictoryV2(two,frost,()=>false,LAUNCH_COMPLETION_RULESET),/unverified_completion_victory/);
// Actual engine-backed synthetic victory, not balance acceptance. Use source identity and kit at new levels.
for(const e of [sand,frost]){
 const stats={maxHp:50,attackPower:1,defense:0,healingPower:0,accuracy:450,evasion:0,critChance:0,critMultiplier:1.5,haste:0};
 const boss={...createCompletionBossReviewV2(e.bossId,stats,'mechanics').enemy,level:e.levelAtStart};
 const actor:CombatantDefinition={id:'QA_PLAYER',name:'QA',team:'players',role:'damage',level:e.levelAtStart,stats:{...stats,maxHp:100000,attackPower:100000,accuracy:100000},basicAttackMs:100,basicAttackCoeff:1,abilities:[],combatV2:{version:2,resource:'fury',specializationId:'v2:spec:ravager:berserker'}};
 const input:CombatInput={players:[actor],enemies:[boss],seed:'launch-completion-'+e.bossId,maxDurationMs:5000};
 const reservation={...id,actorId:actor.id,receiptId:e.receiptId,bossId:e.bossId,inputDigest:enemyV2SnapshotDigest(input),startedAtMs:1000,revision:1,ruleset:LAUNCH_COMPLETION_RULESET,prerequisiteQuestId:e.prerequisiteQuestId!,prerequisiteReceiptId:e.prerequisiteReceiptId!};
 const reservedDigest=enemyV2SnapshotDigest(reservation);
 const check=(r:Readonly<typeof reservation>)=>enemyV2SnapshotDigest(r)===reservedDigest;
 const result=replayRegionalCompletionReceiptReviewV2(reservation,input,r=>check(r as typeof reservation));
 assert.equal(result.ruleset,LAUNCH_COMPLETION_RULESET);assert.equal(result.levelAtStart,e.levelAtStart);assert.equal(result.prerequisiteReceiptId,e.prerequisiteReceiptId);
 assert.equal(result.enemyHp,0);
 assert.throws(()=>replayRegionalCompletionReceiptReviewV2({...reservation,prerequisiteReceiptId:'FORGED'},input,r=>check(r as typeof reservation)),/unverified/);
 assert.throws(()=>replayRegionalCompletionReceiptReviewV2({...reservation,ruleset:'completion-v2-review'},input,()=>true),/mismatch/);
}
async function main(){runRegionalCompletionLedgerReviewV2();await runCompletionTransactionReviewV2();console.log('PASS: launch 25/45/60 completion receipts, quest binding, historical isolation, engine victory, replay and access');}
main().catch(e=>{console.error(e);process.exitCode=1;});
