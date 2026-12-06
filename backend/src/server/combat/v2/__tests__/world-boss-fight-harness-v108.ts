/**
 * Hidden QA harness: one World Boss attempt on the shared Combat 2.0 engine
 * with the V108 fixed boss profile. Characters are the synthetic ten-slot
 * fixture (class, specialization, gear grade), never real saves.
 */
import type {CombatInput} from '../../types';
import {makeWorldBossWarCampSnapshotV11,type WorldBossWarCampLevelsV11} from '../../world-boss-war-camp-v11';
import {CLASS_ROLES_V2,type ClassIdV2} from '../build-contract';
import {bosses,profiles,setup} from './ten-slot-boss-fixture';
import {compileExactEquipmentTraitSourceV2} from '../equipment-trait-exact-copy-adapter';
import {enemyV2SnapshotDigest} from '../enemy-engine-authority';
import {buildWorldBossAuthoredReviewV2,type WorldBossReviewId,type WorldBossReviewPhase} from '../world-boss-authored-review';
import type {WorldBossReviewTactic} from '../world-boss-preparation-review';
import {compileWorldBossRosterReviewV2,simulateWorldBossSharedEngineReviewV2,
 type WorldBossSharedRosterReviewV2,type WorldBossSharedPreviewBindingV2} from '../unified-equipment-encounter';
import {WORLD_BOSS_ATTEMPT_DURATION_MS_V108,WORLD_BOSS_BALANCE_VERSION_V108,WORLD_BOSS_TICK_MS_V108,
 worldBossGuardMaxV108,worldBossLocalProfileV108} from '../world-boss-balance-v108';

const regional={hollowroot:bosses[0],sunscar:bosses[2],frostmarch:bosses[4]} as const;
export interface HarnessMemberV108{readonly classId:ClassIdV2;readonly spec:0|1;readonly grade:0|1;}
export interface HarnessFightInputV108{
 readonly bossId:WorldBossReviewId;readonly phase:WorldBossReviewPhase;
 readonly members:readonly HarnessMemberV108[];
 readonly seed:string;
 readonly accountId?:string;readonly eventId?:string;readonly attempt?:number;
 readonly tactic?:WorldBossReviewTactic;
 readonly camp?:WorldBossWarCampLevelsV11;
 /** Balance sweeps only. The season runtime never passes this. */
 readonly pressure?:number;
 readonly durationMs?:number;
 readonly guardMax?:number;
}
export function fightWorldBossV108(input:HarnessFightInputV108){
 const {bossId,phase,members}=input;
 if(members.length<1||members.length>3||new Set(members.map(m=>m.classId)).size!==members.length)
  throw Error('world_boss_v108_harness_roster');
 const accountId=input.accountId??'QA_WB108_ACCOUNT',eventId=input.eventId??'QA_WB108_EVENT';
 const rows=members.map(m=>setup(m.classId,m.spec,regional[bossId],profiles[m.grade]));
 const builds=rows.map(x=>x.build),runtime=rows.map(x=>x.runtime);
 const ports=rows.map(x=>({...x.signedPort,accountId,verifyPersisted:x.signedPort.verifyPersisted}));
 const sources=ports.map((p,i)=>compileExactEquipmentTraitSourceV2(builds[i],runtime[i],p));
 const traitPorts=ports.map((p,i)=>({...p,verifyPersisted:(rs:readonly typeof sources[number][],digest:string)=>
  rs.length===1&&enemyV2SnapshotDigest(rs[0])===enemyV2SnapshotDigest(sources[i])&&/^[a-f0-9]{64}$/.test(digest)}));
 const boss=buildWorldBossAuthoredReviewV2(worldBossLocalProfileV108(bossId,phase,members.length,input.pressure??1)).definition;
 const combatInput:CombatInput={seed:input.seed,players:rows.map(x=>x.actor),enemies:[boss],
  maxDurationMs:input.durationMs??WORLD_BOSS_ATTEMPT_DURATION_MS_V108,tickMs:WORLD_BOSS_TICK_MS_V108};
 const camp=makeWorldBossWarCampSnapshotV11({eventId,revision:1,
  levels:input.camp??{fortifications:0,fieldProvisions:0,siegecraft:0}});
 const scope:WorldBossSharedRosterReviewV2={accountId,eventId,reservationId:'QA_WB108_RESERVATION',
  attempt:input.attempt??1,entitlementRevision:1,unlockedCharacterSlots:3,rosterDigest:'a'.repeat(64),
  contentVersion:'wb_content_v108',balanceVersion:WORLD_BOSS_BALANCE_VERSION_V108,seed:input.seed,bossId,phase,
  preparation:{eventId,bossId,phase,tactic:input.tactic??'steady_assault',camp,guardMax:input.guardMax??worldBossGuardMaxV108(bossId,members.length)},
  members:sources.map((s,i)=>({actorId:s.actorId,characterId:s.characterId,snapshotId:'QA_WB108_SNAPSHOT_'+i,
   sourceRevision:1,sourceHash:(i+1).toString(16).repeat(64),
   equipmentReceiptRevision:s.revision,equipmentReceiptDigest:s.equipmentReceiptDigest}))};
 const compiled=compileWorldBossRosterReviewV2(combatInput,builds,runtime,traitPorts,scope);
 const expected=enemyV2SnapshotDigest({scope:structuredClone(scope),
  bossDefinitionDigest:enemyV2SnapshotDigest(boss),
  compiledInputDigest:'',equipmentSourcesDigest:enemyV2SnapshotDigest(sources)} satisfies WorldBossSharedPreviewBindingV2);
 // The frozen binding is checked on everything except the compiled input,
 // whose digest depends on preparation (starting HP) applied inside the engine entry.
 const verify=(binding:WorldBossSharedPreviewBindingV2)=>
  enemyV2SnapshotDigest({...binding,compiledInputDigest:''})===expected&&/^[a-f0-9]{64}$/.test(binding.compiledInputDigest);
 const review=simulateWorldBossSharedEngineReviewV2(combatInput,builds,runtime,traitPorts,scope,verify,true);
 const combat=review.combat;
 const lastDown=combat.events.filter(e=>e.type==='down'||e.type==='death').map(e=>e.atMs);
 const wiped=combat.players.every(p=>!p.alive);
 return {review,compiled,scope,
  roles:members.map(m=>CLASS_ROLES_V2[m.classId]),
  localBossHpLoss:review.localBossHpLoss,
  durationMs:combat.durationMs,
  survivors:combat.players.filter(p=>p.alive).length,
  wipedAtMs:wiped?Math.max(0,...lastDown):null,
  guardBroken:review.guardReview?review.guardReview.trace.filter(t=>t.broken).length:0,
  perCharacter:combat.players.map(p=>({actorId:p.definition.id,role:p.definition.role,alive:p.alive,
   damageDone:p.damageDone,healingDone:p.healingDone,damageTaken:p.damageTaken}))};
}
export type HarnessFightV108=ReturnType<typeof fightWorldBossV108>;
