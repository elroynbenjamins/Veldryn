/** Isolated review of the real regional reservation/resolution contract.
 * No live route imports this module. The legacy Edge isolation remains intact.
 * A production mount requires a real persisted-proof port and balance approval. */
import {projectFrozenChoiceLiveEquipmentV2} from './choice-loadout-live-equipment';
import {enemyV2SnapshotDigest as digest} from '../src/server/combat/v2/enemy-engine-authority';
import {prepareChoiceEncounterV2,type ChoicePlayerSource,type ChoiceEnemySource} from '../src/server/combat/v2/choice-progression-engine-authority';
import {simulateCombatWithServerAuthoritiesV2} from '../src/server/combat/engine-v2-review';
import {buildRegionalCombatEnemyV1,regionalCombatCatalogEntryV1,type RegionalCombatCatalogEntryV1,type RegionalCombatReservationV1,type RegionalReservedSkillPortV1,type VerifiedRegionalPlayerV1} from '../src/server/combat/regional-combat-runtime-v1';
import type {LockedChoiceGameV2,LockedChoiceEncounterV2} from '../src/server/combat/v2/choice-loadout-sql-review';
import type {CombatInput,CombatantDefinition} from '../src/server/combat/types';

export const REGIONAL_SKILLS_REVIEW_POLICY='regional-choice-skills-review-v1';
const fail=(reason:string):never=>{throw Error('regional_choice_'+reason);};
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const sha=/^[a-f0-9]{64}$/;
type EvidenceBody={
 accountId:string;characterId:string;receiptId:string;encounterId:string;serverSeed:string;
 gameRevision:string;buildRevision:number;choiceDigest:string;equipmentDigest:string;
 actorDigest:string;source:ChoicePlayerSource;enemyDigest:string;compiledDigest:string;effectDigest:string;
};
type Evidence=EvidenceBody&{digest:string};
function requireReview(reviewOnly:boolean){if(reviewOnly!==true||process.env.NODE_ENV==='production')fail('review_disabled');}
function inputFor(actor:CombatantDefinition,enemy:CombatantDefinition,seed:string):CombatInput{
 return {players:[clone(actor)],enemies:[clone(enemy)],seed,maxDurationMs:180000};
}
function enemySource(enemy:CombatantDefinition):ChoiceEnemySource{
 // The released regional catalog has no authored typed-resistance table.
 // Use its existing neutral policy for this review; no invented resistances.
 return {actorId:enemy.id,kitId:enemy.id,revision:1,resistanceBps:{}};
}
function seedFor(serverSeed:string,receiptId:string){return 'regional:'+serverSeed+':'+receiptId;}
/** Bind saved choices to one exact existing regional receipt, including the
 * engine version, real catalog enemy and deterministic seed. Freeze the raw
 * skill actor; prepareChoiceEncounter applies tree effects exactly once. */
export function prepareRegionalChoicePlayerReviewV2(game:LockedChoiceGameV2,frozen:LockedChoiceEncounterV2,accountId:string,encounterId:string,serverSeed:string,reviewOnly=false):VerifiedRegionalPlayerV1{
 requireReview(reviewOnly);
 const encounter=regionalCombatCatalogEntryV1(encounterId);
 if(!encounter||encounter.kind==='regional_boss')return fail('encounter_unsupported');
 if(!serverSeed||serverSeed.length>128||frozen.selected.source.actorId!==frozen.characterId)return fail('actor_or_seed');
 const projected=projectFrozenChoiceLiveEquipmentV2(game,frozen,accountId),actor=clone(projected.actor);
 const enemy=buildRegionalCombatEnemyV1(encounter);
 const source=clone(projected.source),input=inputFor(actor,enemy,seedFor(serverSeed,frozen.reservationId));
 let compiledDigest='',effectDigest='';
 prepareChoiceEncounterV2(input,[source],[enemySource(enemy)],(_i,_p,_e,c,_g,e)=>{compiledDigest=c;effectDigest=e;return true;});
 if(!sha.test(compiledDigest)||!sha.test(effectDigest))return fail('compile');
 const body:EvidenceBody={accountId,characterId:frozen.characterId,receiptId:frozen.reservationId,encounterId,serverSeed,
  gameRevision:frozen.gameRevision,buildRevision:frozen.buildRevision,choiceDigest:frozen.digest,equipmentDigest:projected.evidenceDigest,
  actorDigest:digest(actor),source,enemyDigest:digest(enemy),compiledDigest,effectDigest};
 const evidence:Evidence={...body,digest:digest(body)};
 const role=actor.role;if(role==='enemy')return fail('role');
 return {snapshot:{...actor.stats,characterId:frozen.characterId,classId:source.classId,role,level:source.level,displayName:actor.name},
  abilities:clone(actor.abilities),reservedSkillPlayer:{...actor,regionalSkillPolicy:REGIONAL_SKILLS_REVIEW_POLICY,regionalSkillEvidence:evidence}};
}
/** Scope/digest checks do not replace the required persisted proof. The
 * callback must independently attest the exact durable regional receipt. */
function readEvidence(reservation:RegionalCombatReservationV1,encounter:RegionalCombatCatalogEntryV1){
 const {regionalSkillPolicy,regionalSkillEvidence,...actor}=reservation.player;
 if(regionalSkillPolicy!==REGIONAL_SKILLS_REVIEW_POLICY||encounter.kind==='regional_boss'||!regionalSkillEvidence||typeof regionalSkillEvidence!=='object'||Array.isArray(regionalSkillEvidence))return fail('policy');
 const e=regionalSkillEvidence as Evidence;
 const {digest:hash,...body}=e;
 if(!sha.test(hash)||digest(body)!==hash||e.accountId!==reservation.accountId||e.characterId!==reservation.characterId||
  e.receiptId!==reservation.receiptId||e.encounterId!==reservation.encounterId||e.encounterId!==encounter.encounterId||e.serverSeed!==reservation.serverSeed||
  !/^[1-9][0-9]*$/.test(e.gameRevision)||!Number.isSafeInteger(e.buildRevision)||e.buildRevision<1||
  ![e.choiceDigest,e.equipmentDigest,e.actorDigest,e.enemyDigest,e.compiledDigest,e.effectDigest].every(v=>sha.test(v))||
  !e.source||e.source.accountId!==e.accountId||e.source.characterId!==e.characterId||e.source.actorId!==actor.id||actor.id!==e.characterId||
  e.source.revision!==e.buildRevision+1||digest(actor)!==e.actorDigest)return fail('evidence_integrity');
 const enemy=buildRegionalCombatEnemyV1(encounter);
 if(digest(enemy)!==e.enemyDigest)return fail('enemy_drift');
 return {e,actor,enemy};
}
export function createRegionalChoiceSkillPortReviewV2(verifyPersisted:(receipt:RegionalCombatReservationV1,evidence:Readonly<Evidence>)=>boolean,reviewOnly=false):RegionalReservedSkillPortV1{
 requireReview(reviewOnly);if(typeof verifyPersisted!=='function')return fail('proof_required');
 return Object.freeze({policy:REGIONAL_SKILLS_REVIEW_POLICY,
  validate(reservation:RegionalCombatReservationV1,encounter:RegionalCombatCatalogEntryV1){readEvidence(reservation,encounter);},
  simulate(reservation:RegionalCombatReservationV1,encounter:RegionalCombatCatalogEntryV1,seed:string){
   requireReview(reviewOnly);
   const {e,actor,enemy}=readEvidence(reservation,encounter);
   if(seed!==seedFor(e.serverSeed,e.receiptId)||verifyPersisted(clone(reservation),clone(e))!==true)return fail('persisted_proof');
   const prepared=prepareChoiceEncounterV2(inputFor(actor,enemy,seed),[clone(e.source)],[enemySource(enemy)],
    (_i,_p,_enemies,c,_g,f)=>c===e.compiledDigest&&f===e.effectDigest);
   return simulateCombatWithServerAuthoritiesV2(prepared.input,{choice:prepared.authority,aiPolicy:'tactical'});
  }});
}
