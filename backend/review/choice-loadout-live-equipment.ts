/** Compatibility candidate for the released equipment model. The live co-op
 * calibration has already incorporated primary gear, rarity, quality, upgrades,
 * stat gems and static set/rolled bonuses. Do not feed those stats into the
 * unscaled draft equipment compiler again. No public route or rewards here. */
import {projectCurrentChoiceExtrasV2} from './choice-loadout-live-extras';
import {applyCharacterCompanionAssist} from '../src/server/companions/character-assist';
import {verifiedFrozenChoiceV2} from './choice-loadout-live-stat-projection';
import {prepareFrozenChoiceSkillBuildV2} from './choice-loadout-shared-engine';
import {deriveOnlineCoopLoadout,ONLINE_COOP_BALANCE_VERSION} from '../online/coop-loadout';
import {combatantFromVerifiedSnapshot} from '../src/server/combat/snapshot-adapter';
import {compileServerSkillBuildV2} from '../src/server/combat/v2/skill-effects';
import {prepareChoiceEncounterV2,type ChoiceEnemySource} from '../src/server/combat/v2/choice-progression-engine-authority';
import {simulateCombatWithServerAuthoritiesV2} from '../src/server/combat/engine-v2-review';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import {activeEquipmentBuildStats,activeEquipmentSetRuntime,equippedEquipmentBonusStats,equippedWeaponBonusStats} from '../../apps/mobile/src/core/equipment-set-runtime';
import {enhancedGearStatsAtRank,gearEnhancement,equippedCanonicalStatGemBonusesV1,equippedGemBonuses} from '../../apps/mobile/src/core/equipment-enhancement';
import {canonicalGemMetaV1} from '../../apps/mobile/src/core/gem-progression-v1';
import type {LockedChoiceGameV2,LockedChoiceEncounterV2} from '../src/server/combat/v2/choice-loadout-sql-review';
import type {CombatInput} from '../src/server/combat/types';
import type {GearSlot} from '../../apps/mobile/src/core/types';

const fail=(reason:string):never=>{throw Error('choice_live_equipment_'+reason);};
const cap=(v:number)=>Math.max(0,Math.min(1,v));
export const LIVE_CHOICE_EQUIPMENT_REVIEW_VERSION='choice-live-equipment-compatibility-v1';

/** Compile the actual equipped copies using the established online co-op stat
 * bridge. This does not use any caller-provided gear stats or coefficients.
 * Source level remains the verified choice level; the legacy XP calibration
 * remains separately visible for the balance/migration decision. */
export function projectFrozenChoiceLiveEquipmentV2(game:LockedChoiceGameV2,snapshot:LockedChoiceEncounterV2,accountId:string){
 const {state,inventory}=verifiedFrozenChoiceV2(game,snapshot,accountId);
 const {build,source}=prepareFrozenChoiceSkillBuildV2(game,snapshot,accountId);
 const c=state.character!;
 if(state.activity||c.classTraining||c.preparation)return fail('activity_or_preparation_adapter_required');
 const extras=projectCurrentChoiceExtrasV2(state,snapshot.selected.extras);
 const version=Number(game.revision);
 if(!/^[1-9][0-9]*$/.test(game.revision)||!Number.isSafeInteger(version))return fail('revision');
 const copies=Object.entries(c.equipment).flatMap(([slot,itemId])=>{
  if(!itemId)return [];
  const marker=c.equipmentInstanceIds?.[slot as GearSlot],copy=state.account.craftedGearInstances?.find(x=>x.id===marker&&x.itemId===itemId);
  if(!copy||!inventory.exactCopies.some(x=>x.instanceId===marker&&x.location==='equipped'))return fail('copy');
  const enhancement=gearEnhancement(state,itemId);
  // Old effect sigils have no shared-engine equivalent. Never silently omit
  // them or fabricate a new gem identity. Legacy primary stat gems are included
  // in the existing effectiveStats calculation.
  if(enhancement.effectGemId&&!canonicalGemMetaV1(enhancement.effectGemId))return fail('legacy_effect_gem_adapter_required');
  return [{slot,instanceId:copy.id,itemId,originalCrafterId:copy.ownerCharacterId,rarity:copy.rarity,quality:copy.quality,
   enhancement,primary:enhancedGearStatsAtRank(state,itemId,enhancement.rank,copy.id)}];
 });
 const live=deriveOnlineCoopLoadout(accountId,state,version);
 if(!live.legalEquipment||live.characterId!==source.characterId||live.classId!==source.classId)return fail('legal_equipment');
 // Attach the assist only once, after rebinding actor identity and skills.
 const {combatCompanion,...liveStats}=live.stats;
 if(enemyV2SnapshotDigest(combatCompanion??null)!==enemyV2SnapshotDigest(extras.companion))return fail('companion_snapshot');
 const liveActor=combatantFromVerifiedSnapshot({...liveStats,role:build.actor.role as 'tank'|'damage'|'support'},live.abilities);
 const baseActor={...liveActor,id:source.actorId,level:source.level};
 const skillActor=compileServerSkillBuildV2(true,{...build,actor:baseActor},true);
 if(!skillActor.combatV2)return fail('skill_compilation');
 const bonuses=activeEquipmentBuildStats(state);
 // Existing attack/defense/HP/crit/speed and healing are already in live stats.
 // Transfer the existing class-hit bonus to the review engine channel exactly once.
 // Additional Ward/Penetration/Tenacity have explicit V2 runtime channels.
 const {gearAbilityDamage,...compiled}=skillActor;
 // The review engine consumes abilityDamagePct, not the legacy field.
 // Transfer rather than duplicate the bonus. Attack/HP faith and collection
 // effects are already included in liveStats; speed/mitigation were not.
 const tempo=extras.multipliers.combatSpeedMultiplier;
 const afterPermanent={...compiled,tags:[...(compiled.tags??[]),'choice-live-equipment-compatibility-v2'],
  stats:{...compiled.stats,haste:tempo===1?compiled.stats.haste:Math.min(.75,(1+compiled.stats.haste)*tempo-1)},
  combatV2:{...skillActor.combatV2,choicePermanentIncomingMultiplier:extras.multipliers.incomingDamageMultiplier,equipmentEffects:{
  accuracyPp:0,evasionPp:0,wardPp:cap(bonuses.ward),penetrationPp:cap(bonuses.penetration),
  tenacityPp:cap(bonuses.tenacity),hexPotencyPct:cap(bonuses.potency),shieldStrengthPct:0,
  ...(gearAbilityDamage?{abilityDamagePct:gearAbilityDamage}:{}),
 }}};
 const actor=applyCharacterCompanionAssist(afterPermanent,extras.companion??undefined);
 const sets=activeEquipmentSetRuntime(state);
 const evidence={policy:LIVE_CHOICE_EQUIPMENT_REVIEW_VERSION,baselinePolicy:ONLINE_COOP_BALANCE_VERSION,choiceDigest:snapshot.digest,
  gameRevision:game.revision,buildRevision:snapshot.buildRevision,choiceLevel:source.level,liveCharacterLevel:live.characterLevel,legacyCalibrationLevel:live.combatScalingLevel,
  copies,staticSets:sets.activeSets,rolledWeapon:equippedWeaponBonusStats(state),rolledEquipment:equippedEquipmentBonusStats(state),
  canonicalStatGems:equippedCanonicalStatGemBonusesV1(state),legacyStatGems:equippedGemBonuses(state),effectGems:live.stats.effectGems??[],
  liveStats:baseActor.stats,afterSkills:skillActor.stats,afterPermanent:afterPermanent.stats,afterCompanion:actor.stats,gearAbilityDamage:gearAbilityDamage??0,
  extras:{current:extras.current,selectionSource:extras.selectionSource,faith:extras.faith,collection:extras.collection,multipliers:extras.multipliers,companion:extras.companion}};
 return {actor,source,evidence,evidenceDigest:enemyV2SnapshotDigest(evidence),releaseReady:false as const,
  unboundEffects:['levelCalibrationBalance','conditionalSetHooks','typedEquipmentRolls','foodAndRewardMultipliers','companionBalanceCalibration','persistedEncounterAndRewardWrites'] as const};
}
type Projection=ReturnType<typeof projectFrozenChoiceLiveEquipmentV2>;
/** Explicit isolated replay only. The proof port must independently bind the
 * actual frozen choice, equipment evidence and compiled encounter digests.
 * Nothing is written; never use the result to credit a live player. */
export function simulateFrozenChoiceLiveEquipmentReviewV2(game:LockedChoiceGameV2,snapshot:LockedChoiceEncounterV2,accountId:string,
 encounter:Omit<CombatInput,'players'>,enemies:readonly ChoiceEnemySource[],
 verify:(proof:{snapshot:LockedChoiceEncounterV2;projection:Projection;compiledDigest:string;effectDigest:string})=>boolean,reviewOnly=false){
 if(reviewOnly!==true||process.env.NODE_ENV==='production')return fail('review_disabled');
 if(typeof verify!=='function')return fail('proof_required');
 const projection=projectFrozenChoiceLiveEquipmentV2(game,snapshot,accountId);
 const input:CombatInput={...structuredClone(encounter),players:[projection.actor]};
 const prepared=prepareChoiceEncounterV2(input,[projection.source],structuredClone(enemies),(_input,_players,_enemies,compiledDigest,_gear,effectDigest)=>
  verify({snapshot,projection,compiledDigest,effectDigest})===true);
 const combat=simulateCombatWithServerAuthoritiesV2(prepared.input,{choice:prepared.authority,aiPolicy:'tactical'});
 return {combat,evidence:projection.evidence,evidenceDigest:projection.evidenceDigest,releaseReady:false as const,unboundEffects:projection.unboundEffects};
}
