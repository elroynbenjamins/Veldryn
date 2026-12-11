/** Test-only disposable store. Global queue deliberately over-serializes
 * scopes; this does not establish database lock or crash-recovery behavior. */
import {strict as assert} from 'node:assert';
import {enemyV2SnapshotDigest} from '../enemy-engine-authority';
import {executeGuildWeekTransactionReviewV2,type GuildWeekStoreReviewV2,type GuildWeekTransactionV2} from '../guild-weekly-transaction-review';
import type {GuildWeekScopeV2,GuildWeekReviewStateV2,GuildAttemptReviewV2} from '../guild-weekly-settlement-review';
import {reviewGuildOwnedCombatV2,guildOwnedCombatDigestV2,readIssuedGuildReviewEvidenceV2,type GuildOwnedRosterWitnessV2} from '../guild-owned-combat-review';
import {CONSTELLATION_POLICY_VERSION_V2,compileConstellationV2} from '../stat-tree-constellation-authority';
import {readCompiledGuildOwnedReviewV2} from '../guild-owned-roster-review';
import type {LockedChoiceEncounterV2} from '../choice-loadout-sql-review';
import {setup,bosses,profiles} from './ten-slot-boss-fixture';
import {preparePartyEventEquipmentActorReviewV2} from '../unified-equipment-encounter';
import {compileExactEquipmentTraitSourceV2} from '../equipment-trait-exact-copy-adapter';
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v)) as T;
const key=(...v:string[])=>JSON.stringify(v);
class DisposableStore implements GuildWeekStoreReviewV2{
 private queue:Promise<void>=Promise.resolve();
 readonly quota=new Map<string,number>();
 readonly bosses=new Map<string,{hp:number;max:number}>();
 readonly receipts=new Map<string,GuildAttemptReviewV2[]>();
 readonly contributions=new Map<string,number>();
 writes=0;
 transact<T>(s:GuildWeekScopeV2,fn:(tx:GuildWeekTransactionV2)=>Promise<T>):Promise<T>{
  const run=this.queue.then(async()=>{
   const q=key(s.accountId,s.weekKey),b=key(s.guildId,s.encounterId,s.weekKey),a=key(s.accountId,s.guildId,s.encounterId,s.weekKey);
   const boss=this.bosses.get(b);if(!boss)throw Error('missing fixture boss');
   let current:GuildWeekReviewStateV2={scope:clone(s),eligible:true,open:true,bossMaxHp:boss.max,bossRemainingHp:boss.hp,
    contribution:this.contributions.get(a)??0,attemptsUsed:this.quota.get(q)??0,attempts:clone(this.receipts.get(a)??[]),
    otherPendingAttempt:[...this.receipts.entries()].some(([k,rs])=>k!==a&&rs.some(r=>r.accountId===s.accountId&&r.weekKey===s.weekKey&&r.state==='reserved'))};
   let dirty=false;
   const result=await fn({
    readLocked:async()=>clone(current),
    writeLocked:async(expected,next)=>{
     assert.equal(enemyV2SnapshotDigest(expected),enemyV2SnapshotDigest(current));
     current=clone(next);dirty=true;
    },
   });
   if(dirty){this.quota.set(q,current.attemptsUsed);this.bosses.set(b,{hp:current.bossRemainingHp,max:current.bossMaxHp});
    this.receipts.set(a,clone([...current.attempts]));this.contributions.set(a,current.contribution);this.writes++;}
   return result;
  });
  this.queue=run.then(()=>{},()=>{});return run;
 }
}
function engineReview(accountId:string,encounterId:string,guildId:string,seed:string){
 const f=setup('RAVAGER',0,bosses[0],profiles[1]);
 const actor=preparePartyEventEquipmentActorReviewV2(f.actor,f.build,f.runtime,true).actor;
 const source=compileExactEquipmentTraitSourceV2(f.build,f.runtime,{...f.signedPort,accountId});
 const boss={...f.input.enemies[0],stats:{...f.input.enemies[0].stats,maxHp:1000,defense:0}};
 const combat={seed,players:[actor],enemies:[boss],maxDurationMs:5000};
 const witness:GuildOwnedRosterWitnessV2={source:'guild-owned-boss-review-v2',accountId,encounterId,guildId,revision:1,combatDigest:enemyV2SnapshotDigest(combat),roster:[{characterId:source.characterId,actorId:source.actorId,receiptRevision:source.revision,equipmentReceiptDigest:source.equipmentReceiptDigest}]};
 return {combatDigest:witness.combatDigest,review:reviewGuildOwnedCombatV2({witness,combat,sources:[source],focusCharacterId:source.characterId,port:{verifyFrozen:()=>true}},true)};
}
async function run(){
 const store=new DisposableStore();
 const a={accountId:'QA_A',guildId:'QA_GUILD',encounterId:'QA_BOSS',weekKey:'QA_WEEK'};
 const b={...a,accountId:'QA_B'};
 store.bosses.set(key(a.guildId,a.encounterId,a.weekKey),{hp:1,max:1000});
 const one=engineReview(a.accountId,a.encounterId,a.guildId,'QA_SEED_A');
 const two=engineReview(b.accountId,b.encounterId,b.guildId,'QA_SEED_B');
 const exec=(scope:GuildWeekScopeV2,command:Parameters<typeof executeGuildWeekTransactionReviewV2>[2])=>executeGuildWeekTransactionReviewV2(store,scope,command,true);
 const ra={kind:'reserve' as const,requestId:'QA_REQ_A',combatDigest:one.combatDigest};
 const rb={kind:'reserve' as const,requestId:'QA_REQ_B',combatDigest:two.combatDigest};
 const duplicates=await Promise.all([exec(a,ra),exec(a,ra),exec(b,rb)]);
 assert.equal(duplicates.filter(x=>x.changed).length,2);assert.equal(store.writes,2);
 const other={...a,guildId:'QA_OTHER',encounterId:'QA_OTHER_BOSS'};
 store.bosses.set(key(other.guildId,other.encounterId,other.weekKey),{hp:1000,max:1000});
 await assert.rejects(()=>exec(other,{...ra,requestId:'QA_OTHER_REQ',combatDigest:'f'.repeat(64)}),/attempt_in_progress/);
 const finished=await Promise.all([exec(a,{kind:'settle',requestId:ra.requestId,review:one.review}),exec(b,{kind:'settle',requestId:rb.requestId,review:two.review})]);
 assert.equal(finished.reduce((n,r)=>n+(r.receipt?.creditedDamage??0),0),1);
 assert.equal(finished.filter(r=>r.receipt?.state==='voided').length,1);
 const loser=finished[0].receipt?.state==='voided'?a:b;
 const loserReq=loser===a?ra:rb,loserReview=loser===a?one:two;
 const receipt=await exec(loser,{kind:'read',requestId:loserReq.requestId});
 assert.equal(receipt.receipt?.state,'voided');assert.equal(receipt.attemptsUsed,0);
 assert.equal((await exec(loser,{kind:'settle',requestId:loserReq.requestId,review:loserReview.review})).changed,false);
 assert.equal(store.writes,4);
 // A migrated legacy quota above the new cap must remain exhausted, never reset.
 const legacy={...other,accountId:'QA_LEGACY'};
 store.quota.set(key(legacy.accountId,legacy.weekKey),7);
 await assert.rejects(()=>exec(legacy,{...ra,requestId:'QA_LEGACY_REQ'}),/attempt_cap/);
 const skipped:GuildWeekStoreReviewV2={transact:async<T>()=>({receipt:null,changed:false} as T)};
 await assert.rejects(()=>executeGuildWeekTransactionReviewV2(skipped,a,{kind:'read',requestId:ra.requestId},true),/invalid_transaction_result/);
 // A new single-character Guild Boss reservation binds the real selected
 // build and earned tree nodes, not just the raw pre-tree combat input.
 const f=setup('RAVAGER',0,bosses[0],profiles[1]);
 const accountId='QA_CHOICE_OWNER',guildId='QA_CHOICE_GUILD',encounterId='QA_CHOICE_BOSS';
 const receiptPort={...f.signedPort,accountId},characterId=f.runtime.characterId;
 const actor=preparePartyEventEquipmentActorReviewV2(f.actor,f.build,f.runtime,true).actor;
 const source=compileExactEquipmentTraitSourceV2(f.build,f.runtime,receiptPort);
 const body:Omit<LockedChoiceEncounterV2,'digest'>={reservationId:'QA_GUILD_RESERVATION',accountId,characterId,gameRevision:'7',buildRevision:3,selected:{
  slot:0,revision:3,selected:f.build.selected,extras:null,releaseActivation:false,
  source:{actorId:actor.id,accountId,characterId,classId:'RAVAGER',level:actor.level,revision:4,policyVersion:CONSTELLATION_POLICY_VERSION_V2,selectedNodeIds:['RAVAGER:0:t1']},
  effects:compileConstellationV2('RAVAGER',actor.level,['RAVAGER:0:t1'])}};
 const choice={...body,digest:enemyV2SnapshotDigest(body)};
 const enemy={...f.input.enemies[0],stats:{...f.input.enemies[0].stats,maxHp:1000,defense:0}};
 const combat={seed:'QA_GUILD_CHOICE_SEED',players:[actor],enemies:[enemy],maxDurationMs:5000};
 const choiceReview={source:choice.selected.source,snapshotDigest:choice.digest,gameRevision:7};
 const combatDigest=guildOwnedCombatDigestV2(combat,choiceReview);
 const witness:GuildOwnedRosterWitnessV2={source:'guild-owned-boss-review-v2',accountId,guildId,encounterId,revision:1,combatDigest,choiceReview,roster:[{characterId,actorId:source.actorId,receiptRevision:source.revision,equipmentReceiptDigest:source.equipmentReceiptDigest}]};
 assert.notEqual(combatDigest,enemyV2SnapshotDigest(combat));
 const review=reviewGuildOwnedCombatV2({witness,combat,sources:[source],focusCharacterId:characterId,port:{verifyFrozen:w=>w.combatDigest===combatDigest}},true);
 assert.equal(readIssuedGuildReviewEvidenceV2(review)?.combatDigest,combatDigest);
 assert.throws(()=>reviewGuildOwnedCombatV2({witness:{...witness,choiceReview:{...choiceReview,source:{...choiceReview.source,selectedNodeIds:[]}}},combat,sources:[source],focusCharacterId:characterId,port:{verifyFrozen:()=>true}},true),/scope_mismatch/);
 const frozenReader={readFrozen:async()=>({accountId,guildId,encounterId,revision:1,seed:combat.seed,maxDurationMs:5000,boss:enemy,
  members:[{actor:f.actor,build:f.build,equipment:f.runtime,exactTraitReceipts:receiptPort,choice}],verifyFrozen:(w:GuildOwnedRosterWitnessV2)=>w.combatDigest===combatDigest})};
 const replay=await readCompiledGuildOwnedReviewV2(frozenReader,{accountId,encounterId},characterId,true);
 assert.deepEqual(readIssuedGuildReviewEvidenceV2(replay),readIssuedGuildReviewEvidenceV2(review));
 const choiceScope={accountId,guildId,encounterId,weekKey:'QA_WEEK'};
 store.bosses.set(key(guildId,encounterId,choiceScope.weekKey),{hp:1000,max:1000});
 const reserve=await exec(choiceScope,{kind:'reserve',requestId:'QA_CHOICE_REQ',combatDigest});
 assert.equal(reserve.attemptsUsed,1);
 const credits=await Promise.all([exec(choiceScope,{kind:'settle',requestId:'QA_CHOICE_REQ',review}),exec(choiceScope,{kind:'settle',requestId:'QA_CHOICE_REQ',review:replay})]);
 assert.equal(credits.filter(r=>r.changed).length,1);assert.equal(credits[0].attemptsUsed,1);
 assert.equal(credits[0].contribution,1000-credits[0].bossRemainingHp);
 console.log('PASS: serialized disposable concurrency, cross-encounter pending guard, stale-target refund, durable receipt read, legacy quota fence and frozen single-character choice settlement');
}
void run().catch(error=>{console.error(error);process.exitCode=1;});
