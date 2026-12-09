/** Private strict compiler for the owned-character guild rehearsal.
 * Inputs come from a privileged frozen build/receipt reader, never player JSON.
 * This module does not implement that database reader, charge attempts, or settle.
 */
import type {CombatantDefinition,CombatInput} from '../types';
import {preparePartyEventEquipmentActorReviewV2,type EquipmentEncounterEvidenceV2} from './unified-equipment-encounter';
import {compileExactEquipmentTraitSourceV2} from './equipment-trait-exact-copy-adapter';
import type {TrustedPartyV92BuildInput} from '../../party/weekly-party-event-eq2-traits-v92';
import type {VerifiedV2EquipmentEffectSource} from './equipment-trait-engine-authority';
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
import {reviewGuildOwnedCombatV2,guildOwnedCombatDigestV2,type GuildOwnedChoiceReviewV2,type GuildOwnedRosterWitnessV2,type GuildOwnedCombatReviewPortV2} from './guild-owned-combat-review';
import type {LockedChoiceEncounterV2} from './choice-loadout-sql-review';
import {compileVersionedChoiceNodesV2} from './choice-progression-engine-authority';
const fail=(reason:string):never=>{throw Error('guild_owned_roster_v2_'+reason);};
const id=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(value);
const order:readonly string[]=['tank','damage','support'];
export interface FrozenGuildRosterReviewV2{
 readonly accountId:string;readonly guildId:string;readonly encounterId:string;readonly revision:number;
 readonly seed:string;readonly maxDurationMs:number;readonly boss:CombatantDefinition;
 readonly members:readonly (TrustedPartyV92BuildInput&{readonly choice?:LockedChoiceEncounterV2})[];
 /** Independent, already-frozen encounter and exact-copy ledger verification. */
 readonly verifyFrozen:GuildOwnedCombatReviewPortV2['verifyFrozen'];
}
export interface GuildOwnedRosterReaderV2{
 /** Authenticated account and encounter ID only. Must read one consistent
  * snapshot, enforce membership and ownership and verify original receipts. */
 readonly readFrozen:(scope:{accountId:string;encounterId:string})=>Promise<FrozenGuildRosterReviewV2|null>;
}
export async function readCompiledGuildOwnedReviewV2(reader:GuildOwnedRosterReaderV2,scope:{accountId:string;encounterId:string},focusCharacterId:string,qaEnabled=false){
 if(!qaEnabled||process.env.NODE_ENV==='production')fail('unreleased');
 if(!reader||typeof reader.readFrozen!=='function'||!scope||!id(scope.accountId)||!id(scope.encounterId)||!id(focusCharacterId))fail('scope_invalid');
 const row=await reader.readFrozen({accountId:scope.accountId,encounterId:scope.encounterId});
 if(!row||row.accountId!==scope.accountId||row.encounterId!==scope.encounterId||!id(row.guildId)||!Number.isSafeInteger(row.revision)||row.revision<1||!id(row.seed)||!Number.isSafeInteger(row.maxDurationMs)||row.maxDurationMs<1||row.maxDurationMs>180000||!row.boss||row.boss.team!=='enemies'||row.boss.boss!==true||typeof row.verifyFrozen!=='function'||!Array.isArray(row.members)||row.members.length<1||row.members.length>3)return fail('frozen_scope_invalid');
 const compiled:{actor:CombatantDefinition;source:VerifiedV2EquipmentEffectSource;evidence:EquipmentEncounterEvidenceV2}[]=[];
 let choiceReview:GuildOwnedChoiceReviewV2|undefined;
 const chars=new Set<string>(),actors=new Set<string>(),copies=new Set<string>(),roles=new Set<string>();
 for(const member of row.members){
  if(!member?.actor||!member.build||!member.equipment||!member.exactTraitReceipts||member.actor!==member.build.actor||member.actor.id!==member.equipment.actorId||member.exactTraitReceipts.accountId!==scope.accountId||member.equipment.characterId!==member.exactTraitReceipts.characterId)return fail('source_mismatch');
  if(member.choice){
   const {digest,...body}=member.choice,s=body.selected?.source;
   const revision=Number(body.gameRevision);
   if(row.members.length!==1||!id(body.reservationId)||!/^[a-f0-9]{64}$/.test(digest)||enemyV2SnapshotDigest(body)!==digest||
    body.accountId!==scope.accountId||body.characterId!==member.equipment.characterId||!Number.isSafeInteger(revision)||revision<1||String(revision)!==body.gameRevision||
    !s||s.accountId!==scope.accountId||s.characterId!==body.characterId||s.actorId!==member.actor.id||s.level!==member.build.verified.level||s.classId!==member.build.verified.classId||
    body.buildRevision!==body.selected.revision||s.revision!==body.buildRevision+1||body.selected.extras!==null||body.selected.releaseActivation!==false||
    enemyV2SnapshotDigest(body.selected.selected)!==enemyV2SnapshotDigest(member.build.selected)||
    enemyV2SnapshotDigest(body.selected.effects)!==enemyV2SnapshotDigest(compileVersionedChoiceNodesV2(s.policyVersion,s.classId,s.level,s.selectedNodeIds)))return fail('choice_snapshot');
   choiceReview={source:structuredClone(s),snapshotDigest:digest,gameRevision:revision};
  }
  const prepared=preparePartyEventEquipmentActorReviewV2(member.actor,member.build,member.equipment,true);
  const source=compileExactEquipmentTraitSourceV2(member.build,member.equipment,member.exactTraitReceipts);
  if(prepared.actor.id!==source.actorId||source.accountId!==scope.accountId||source.characterId!==member.equipment.characterId||!order.includes(prepared.actor.role)||roles.has(prepared.actor.role)||chars.has(source.characterId)||actors.has(source.actorId))return fail('duplicate_or_foreign_roster');
  for(const copy of source.ownedEquippedInstanceIds){if(copies.has(copy))return fail('duplicate_equipped_copy');copies.add(copy);}
  chars.add(source.characterId);actors.add(source.actorId);roles.add(prepared.actor.role);
  compiled.push({actor:prepared.actor,source,evidence:prepared.evidence});
 }
 if(!chars.has(focusCharacterId))fail('focus_not_owned');
 compiled.sort((a,b)=>order.indexOf(a.actor.role)-order.indexOf(b.actor.role));
 const combat:CombatInput={seed:row.seed,maxDurationMs:row.maxDurationMs,players:compiled.map(c=>c.actor),enemies:[row.boss]};
 const sources=compiled.map(c=>c.source);
 const witness:GuildOwnedRosterWitnessV2={source:'guild-owned-boss-review-v2',accountId:scope.accountId,encounterId:scope.encounterId,guildId:row.guildId,revision:row.revision,combatDigest:guildOwnedCombatDigestV2(combat,choiceReview),...(choiceReview?{choiceReview}:{}),roster:sources.map(s=>({characterId:s.characterId,actorId:s.actorId,receiptRevision:s.revision,equipmentReceiptDigest:s.equipmentReceiptDigest}))};
 return reviewGuildOwnedCombatV2({witness,combat,sources,focusCharacterId,port:{verifyFrozen:row.verifyFrozen}},true);
}
