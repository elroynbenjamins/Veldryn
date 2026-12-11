/** Private bridge from a frozen persisted choice row to the shared Combat 2.0
 * skills/equipment/enemy engine. This is NOT a public route or settlement port.
 * The caller must independently verify the persisted reservation and equipment
 * policies; neither a hash alone nor a client-supplied callback is authority. */
import {verifiedFrozenChoiceV2} from './choice-loadout-live-stat-projection';
import {validateBuildV2} from '../src/server/combat/v2/build-contract';
import {CLASS_NAMES_V2} from '../src/server/combat/v2/skill-catalog';
import {launchPlayer} from '../src/server/combat/content/launch-combat';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import {simulateUnifiedEquipmentCombatV2,type TrustedEquipmentRuntimeV2,type TrustedChoiceReviewPortV2} from '../src/server/combat/v2/unified-equipment-encounter';
import type {VerifiedSkillBuildV2} from '../src/server/combat/v2/skill-effects';
import type {LockedChoiceGameV2,LockedChoiceEncounterV2} from '../src/server/combat/v2/choice-loadout-sql-review';
import type {ChoiceEnemySource} from '../src/server/combat/v2/choice-progression-engine-authority';
import type {CombatInput} from '../src/server/combat/types';

const fail=(reason:string):never=>{throw Error('choice_shared_engine_'+reason);};

/** Revalidate the entire selection, including unlocked skill IDs, variants,
 * talent ranks, prerequisites, specialization, capstone and exact gear copies.
 * This only constructs a compiler input. The combined pipeline replaces the
 * launch placeholder with the approved class-only profile before applying gear. */
export function prepareFrozenChoiceSkillBuildV2(game:LockedChoiceGameV2,snapshot:LockedChoiceEncounterV2,accountId:string){
 const {state,inventory}=verifiedFrozenChoiceV2(game,snapshot,accountId);
 const source=snapshot.selected.source,selected=structuredClone(snapshot.selected.selected);
 if(!/^[A-Za-z0-9_:-]{1,128}$/.test(source.actorId)||['constructor','prototype','__proto__'].includes(source.actorId))return fail('actor');
 const valid=validateBuildV2(inventory.verified,selected,inventory.catalog);
 if(!valid.valid)return fail('build_invalid:'+valid.issues.map(x=>x.code).join(','));
 const actor={...launchPlayer(CLASS_NAMES_V2[source.classId],source.level),id:source.actorId,name:state.character!.name};
 const build:VerifiedSkillBuildV2={actor,verified:inventory.verified,selected,ownedItemsById:inventory.catalog.itemsByInstanceId,setsById:inventory.catalog.setsById};
 return {build,source:structuredClone(source),choiceDigest:snapshot.digest,buildRevision:snapshot.buildRevision,releaseReady:false as const};
}
type Proof={
 readonly snapshot:LockedChoiceEncounterV2;
 readonly game:LockedChoiceGameV2;
 readonly runtime:TrustedEquipmentRuntimeV2;
 readonly compiledInput:CombatInput;
 readonly playerSources:TrustedChoiceReviewPortV2['players'];
 readonly enemySources:TrustedChoiceReviewPortV2['enemies'];
 readonly compiledDigest:string;
 readonly effectDigest:string;
 readonly elementalGear:Parameters<TrustedChoiceReviewPortV2['verify']>[4];
};
/** Explicit, disposable solo rehearsal. All enemies, runtime policies and
 * receipt proof are trusted server-only dependencies, never HTTP request JSON.
 * Real live enhancements, sets, gems and extras require the matching canonical
 * source adapter rather than silently dropping their bonuses. */
export function simulateFrozenChoiceSoloReviewV2(
 game:LockedChoiceGameV2,snapshot:LockedChoiceEncounterV2,accountId:string,
 encounter:Omit<CombatInput,'players'>,runtime:TrustedEquipmentRuntimeV2,
 enemySources:readonly ChoiceEnemySource[],verifyPersisted:(proof:Proof)=>boolean,reviewOnly=false,
){
 if(reviewOnly!==true||process.env.NODE_ENV==='production')return fail('review_disabled');
 if(typeof verifyPersisted!=='function')return fail('persisted_proof_required');
 const {build,source}=prepareFrozenChoiceSkillBuildV2(game,snapshot,accountId);
 const {state}=verifiedFrozenChoiceV2(game,snapshot,accountId);
 if(state.activity||state.character?.classTraining)return fail('activity_busy');
 if(snapshot.selected.extras!==null||state.character?.preparation||state.character?.equippedCombatCompanionId)return fail('extras_adapter_required');
 if(runtime.actorId!==source.actorId||runtime.characterId!==source.characterId)return fail('runtime_scope');
 const selectedIds=Object.values(build.selected.equipment).filter((id):id is string=>typeof id==='string');
 if(Object.keys(runtime.instancesById).length!==selectedIds.length||Object.keys(runtime.affixesByInstanceId).length!==selectedIds.length)return fail('runtime_equipment_scope');
 for(const id of selectedIds){
  const copy=state.account.craftedGearInstances?.find(x=>x.id===id),item=runtime.instancesById[id],catalog=build.ownedItemsById[id];
  if(!copy||!item||!catalog||copy.id!==item.id||copy.itemId!==item.itemId||copy.ownerCharacterId!==item.ownerCharacterId||item.ownerCharacterId!==source.characterId||
    copy.rarity!==item.rarity||copy.quality!==item.quality||catalog.tier!==item.tier)return fail('runtime_equipment_scope');
  if(copy.enhancement.rank||copy.enhancement.statGemId||copy.enhancement.effectGemId||copy.enhancement.gemIds?.length||
    copy.weaponBonuses?.length||copy.equipmentBonuses?.length)return fail('equipment_effect_adapter_required');
 }
 const input:CombatInput={...structuredClone(encounter),players:[build.actor]};
 // The shared engine compiles skills, then equipment and tree channels in
 // their existing canonical order. Do not feed effectiveStats back into it.
 let verified=false;
 const combat=simulateUnifiedEquipmentCombatV2(input,[build],[runtime],true,undefined,undefined,undefined,{choice:{
  players:[source],enemies:structuredClone(enemySources),
  verify:(compiledInput,playerSources,enemies,compiledDigest,elementalGear,effectDigest)=>{
   if(playerSources.length!==1||enemyV2SnapshotDigest(playerSources[0])!==enemyV2SnapshotDigest(source))return false;
   verified=verifyPersisted({snapshot,game,runtime,compiledInput,playerSources,enemySources:enemies,compiledDigest,effectDigest,elementalGear})===true;
   return verified;
  }
 }});
 if(!verified)return fail('persisted_proof_required');
 return {choiceDigest:snapshot.digest,reservationId:snapshot.reservationId,buildRevision:snapshot.buildRevision,
  combat:combat.combat,equipmentEvidence:combat.equipmentEvidence,enemyMechanicLabels:combat.enemyMechanicLabels,
  releaseReady:false as const,unboundEffects:['liveEquipmentPolicy','faithPetCompanion','persistedEncounterAndRewardWrites'] as const};
}
