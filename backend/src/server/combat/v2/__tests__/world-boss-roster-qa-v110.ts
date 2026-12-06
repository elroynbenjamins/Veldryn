/**
 * Hidden QA helpers for World Boss V110 tests. Since V111 they hand out the
 * real World Boss combat policy and the on-band fixture characters built on
 * it (`world-boss-roster-fixture-v111`). Test use only.
 */
import type {GearSlotV2} from '../build-contract';
import type {WorldBossReviewId} from '../world-boss-authored-review';
import {WORLD_BOSS_BANDS_V108} from '../world-boss-balance-v108';
import {WORLD_BOSS_COMBAT_POLICY_V111} from '../world-boss-combat-policy-v111';
import type {WorldBossCompiledCharacterV109} from '../world-boss-fight-v109';
import type {WorldBossCharacterSourceV110,WorldBossCombatPolicyV110,WorldBossItemSnapshotV110,
 WorldBossLoadoutLoaderV110} from '../world-boss-roster-live-v110';
import {fixtureLoadoutV111} from './world-boss-roster-fixture-v111';

export const qaWorldBossLevelV110=(bossId:WorldBossReviewId)=>WORLD_BOSS_BANDS_V108[bossId].level;
/** The policy the tests fight with: the registered one. */
export const qaWorldBossPolicyV110=(_bossId:WorldBossReviewId):WorldBossCombatPolicyV110=>WORLD_BOSS_COMBAT_POLICY_V111;
const itemsOf=(c:WorldBossCompiledCharacterV109,ownerCharacterId:string):WorldBossItemSnapshotV110[]=>
 (Object.entries(c.build.selected.equipment) as [GearSlotV2,string][]).map(([,copy])=>{
  const instance={...c.runtime.instancesById[copy],ownerCharacterId};
  return {instance,owned:c.build.ownedItemsById[copy],definition:c.runtime.definitionsByItemId[instance.itemId],
   affixes:c.runtime.affixesByInstanceId[copy].affixes,receipt:{...c.port.receiptsByInstanceId[copy],ownerCharacterId}};
 });
/** A compiled fixture character as the plain read a live reader would return (same IDs, so the fight is identical). */
export function qaWorldBossSourceV110(c:WorldBossCompiledCharacterV109):WorldBossCharacterSourceV110{
 return {characterId:c.runtime.characterId,name:c.displayName??c.actor.name,classId:c.build.verified.classId,level:c.build.verified.level,
  sourceRevision:c.port.receiptRevision,selection:c.build.selected,items:itemsOf(c,c.runtime.characterId),
  selectedTraitInstanceIds:c.port.selectedTraitInstanceIds,actorId:c.actor.id};
}
/** Dresses a REAL character ID in the fixture's gear for its class. `grade()` is read on every call, so a test can change gear. */
export const qaWorldBossLoadoutV110=(bossId:WorldBossReviewId,grade:()=>0|1):WorldBossLoadoutLoaderV110=>fixtureLoadoutV111(bossId,grade);
