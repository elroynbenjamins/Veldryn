/** HIDDEN same-account Guild Boss roster rehearsal.
 * This is a separate new encounter contract, NOT the live aggregate guild raid.
 * No attempt reservation, boss HP decrement, contribution or rewards.
 * A privileged host must independently verify the frozen encounter + ownership
 * and exact worn-copy receipts. The injected QA verifier is not that host.
 */
import type {CombatInput,CombatResult} from '../types';
import {simulateCombat} from '../engine-v2-review';
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
import {issueEquipmentV2TraitAuthority,type VerifiedV2EquipmentEffectSource} from './equipment-trait-engine-authority';
import {visualFrameDigestV2,type VisualStateFrameReviewV2} from './visual-state-frames-review';
import {projectGroupVisualReviewV2} from './group-visual-replay-review';
import {CLASS_NAMES_V2} from './skill-catalog';
import {prepareChoiceEncounterV2,type ChoicePlayerSource} from './choice-progression-engine-authority';
import {CLASS_ROLES_V2,type ClassIdV2} from './build-contract';
export const GUILD_OWNED_COMBAT_REVIEW_RELEASED=false;
export interface GuildOwnedChoiceReviewV2{readonly source:ChoicePlayerSource;readonly snapshotDigest:string;readonly gameRevision:number;}
/** Legacy reservations retain their original digest. New choice reservations
 * bind the exact build source, including its revision, before spending a chance. */
export function guildOwnedCombatDigestV2(combat:CombatInput,choice?:GuildOwnedChoiceReviewV2){return enemyV2SnapshotDigest(choice?{schema:'guild-single-choice-v1',combat,choice}:combat);}
export interface GuildOwnedRosterWitnessV2{
 readonly source:'guild-owned-boss-review-v2';readonly accountId:string;readonly encounterId:string;readonly guildId:string;
 readonly revision:number;readonly combatDigest:string;
 readonly choiceReview?:GuildOwnedChoiceReviewV2;
 readonly roster:readonly {characterId:string;actorId:string;receiptRevision:number;equipmentReceiptDigest:string}[];
}
export interface GuildOwnedCombatReviewPortV2{
 readonly verifyFrozen:(w:GuildOwnedRosterWitnessV2,s:readonly VerifiedV2EquipmentEffectSource[],digest:string)=>boolean;
}
const fail=(why:string):never=>{throw Error('guild_owned_v2_'+why);};
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(v);
const digest=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const positiveInt=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
const roles:readonly string[]=['tank','damage','support'];
const resultDigest=(r:CombatResult)=>{
 const eventChunks:string[]=[];
 for(let i=0;i<r.events.length;i+=256)eventChunks.push(enemyV2SnapshotDigest(r.events.slice(i,i+256)));
 const states=(rows:CombatResult['players'])=>rows.map(s=>({id:s.definition.id,hp:s.hp,shield:s.shield,alive:s.alive,downed:s.downed,damageDone:s.damageDone,healingDone:s.healingDone,damageTaken:s.damageTaken,interrupts:s.interrupts}));
 return enemyV2SnapshotDigest({durationMs:r.durationMs,reason:r.reason,victory:r.victory,players:states(r.players),enemies:states(r.enemies),eventChunks});
};
/** Process-local QA provenance, never a settlement certificate. */
export interface GuildOwnedReviewEvidenceV2{
 readonly accountId:string;readonly guildId:string;readonly encounterId:string;readonly combatDigest:string;
 readonly resultDigest:string;readonly bossMaxHp:number;readonly bossFinalHp:number;
}
const issuedEvidence=new WeakMap<object,Readonly<GuildOwnedReviewEvidenceV2>>();
export function readIssuedGuildReviewEvidenceV2(review:unknown):Readonly<GuildOwnedReviewEvidenceV2>|undefined{
 return review&&typeof review==='object'?issuedEvidence.get(review):undefined;
}
export function reviewGuildOwnedCombatV2(input:{witness:GuildOwnedRosterWitnessV2;combat:CombatInput;sources:readonly VerifiedV2EquipmentEffectSource[];port:GuildOwnedCombatReviewPortV2;focusCharacterId:string},qaEnabled=false){
 if(!qaEnabled||GUILD_OWNED_COMBAT_REVIEW_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(!input)fail('invalid_input');
 const {witness:w,combat,sources,port,focusCharacterId}=input;
 if(!w||w.source!=='guild-owned-boss-review-v2'||!id(w.accountId)||!id(w.encounterId)||!id(w.guildId)||!positiveInt(w.revision)||!digest(w.combatDigest)||
  !Array.isArray(w.roster)||w.roster.length<1||w.roster.length>3||!Array.isArray(sources)||sources.length!==w.roster.length||
  !combat||!Array.isArray(combat.players)||combat.players.length!==w.roster.length||!Array.isArray(combat.enemies)||combat.enemies.length!==1||
  combat.enemies[0].team!=='enemies'||combat.enemies[0].role!=='enemy'||combat.enemies[0].boss!==true||
  !positiveInt(combat.maxDurationMs)||combat.maxDurationMs>180000||typeof combat.seed!=='string'||!combat.seed||
  Object.keys(combat).some(k=>!['seed','players','enemies','maxDurationMs'].includes(k))||
  !port||typeof port.verifyFrozen!=='function'||!id(focusCharacterId))fail('invalid_frozen_encounter');
 const seenCharacters=new Set<string>(),seenActors=new Set<string>(),seenRoles=new Set<string>(),copies=new Set<string>();
 let lastRole=-1;
 for(let i=0;i<w.roster.length;i++){
  const m=w.roster[i],s=sources[i],a=combat.players[i],roleIndex=roles.indexOf(a.role);
  const classId=(Object.keys(CLASS_NAMES_V2) as ClassIdV2[]).find(cid=>cid===a.classId||CLASS_NAMES_V2[cid]===a.classId);
  if(!m||!s||!classId||CLASS_ROLES_V2[classId]!==a.role||a.team!=='players'||a.combatV2?.version!==2||
   !id(m.characterId)||!id(m.actorId)||!positiveInt(m.receiptRevision)||!digest(m.equipmentReceiptDigest)||
   m.actorId!==a.id||m.actorId!==s.actorId||m.characterId!==s.characterId||w.accountId!==s.accountId||
   m.receiptRevision!==s.revision||m.equipmentReceiptDigest!==s.equipmentReceiptDigest||
   seenCharacters.has(m.characterId)||seenActors.has(m.actorId)||roleIndex<0||roleIndex<=lastRole||seenRoles.has(a.role)||
   !Array.isArray(s.ownedEquippedInstanceIds))fail('ownership_or_role_mismatch');
  for(const copy of s.ownedEquippedInstanceIds){if(!id(copy)||copies.has(copy))fail('duplicate_equipped_copy');copies.add(copy);}
  seenCharacters.add(m.characterId);seenActors.add(m.actorId);seenRoles.add(a.role);lastRole=roleIndex;
 }
 const choice=w.choiceReview;
 if(choice&&(w.roster.length!==1||!digest(choice.snapshotDigest)||!positiveInt(choice.gameRevision)||choice.source?.accountId!==w.accountId||choice.source.characterId!==w.roster[0].characterId||choice.source.actorId!==w.roster[0].actorId))fail('choice_scope');
 if(seenActors.has(combat.enemies[0].id)||!seenCharacters.has(focusCharacterId)||w.combatDigest!==guildOwnedCombatDigestV2(combat,choice))fail('scope_mismatch');
 const frozenDigest=enemyV2SnapshotDigest({witness:w,sources});
 const execute=(frames:VisualStateFrameReviewV2[])=>{
  const chosen=choice?prepareChoiceEncounterV2(combat,[choice.source],[{actorId:combat.enemies[0].id,kitId:combat.enemies[0].id,revision:1,resistanceBps:{}}],()=>true):undefined;
  const final=chosen?.input??combat;
  const authority=issueEquipmentV2TraitAuthority(final,sources,(verified,inputDigest)=>
   inputDigest===enemyV2SnapshotDigest(final)&&port.verifyFrozen(w,verified,enemyV2SnapshotDigest({witness:w,sources:verified,...(choice?{compiledChoiceDigest:inputDigest}:{})}))===true);
  if(enemyV2SnapshotDigest({witness:w,sources})!==frozenDigest||guildOwnedCombatDigestV2(combat,choice)!==w.combatDigest)fail('frozen_source_modified');
  const result=simulateCombat(final,undefined,authority,undefined,undefined,undefined,chosen?'tactical':undefined,undefined,undefined,chosen?.authority,undefined,undefined,frames);
  if(enemyV2SnapshotDigest({witness:w,sources})!==frozenDigest||guildOwnedCombatDigestV2(combat,choice)!==w.combatDigest)fail('frozen_source_modified');
  return {result,final};
 };
 const firstFrames:VisualStateFrameReviewV2[]=[],secondFrames:VisualStateFrameReviewV2[]=[];
 const a=execute(firstFrames),b=execute(secondFrames),first=a.result,second=b.result;
 if(enemyV2SnapshotDigest(a.final)!==enemyV2SnapshotDigest(b.final)||resultDigest(first)!==resultDigest(second)||visualFrameDigestV2(firstFrames)!==visualFrameDigestV2(secondFrames))fail('replay_diverged');
 const review=projectGroupVisualReviewV2(a.final,first,w.roster.findIndex(m=>m.characterId===focusCharacterId),'guild_owned',true,firstFrames);
 issuedEvidence.set(review,Object.freeze({accountId:w.accountId,guildId:w.guildId,encounterId:w.encounterId,combatDigest:w.combatDigest,resultDigest:resultDigest(first),bossMaxHp:combat.enemies[0].stats.maxHp,bossFinalHp:first.enemies[0].hp}));
 return review;
}
