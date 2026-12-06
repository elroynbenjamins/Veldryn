/**
 * Hidden QA helpers for World Boss V110: the synthetic ten-slot fixture
 * expressed the way live data will arrive — a versioned policy plus plain
 * character reads. NEVER an approved Combat 2.0 policy; test use only.
 */
import {CLASS_ROLES_V2,type ClassIdV2,type GearSlotV2} from '../build-contract';
import type {WorldBossReviewId} from '../world-boss-authored-review';
import type {WorldBossCompiledCharacterV109} from '../world-boss-fight-v109';
import type {WorldBossCharacterSourceV110,WorldBossCombatPolicyV110,WorldBossItemSnapshotV110,
 WorldBossLoadoutLoaderV110} from '../world-boss-roster-live-v110';
import {bosses,profiles,setup} from './ten-slot-boss-fixture';

const regional={hollowroot:bosses[0],sunscar:bosses[2],frostmarch:bosses[4]} as const;
const CLASSES=Object.keys(CLASS_ROLES_V2) as ClassIdV2[];
export const qaWorldBossLevelV110=(bossId:WorldBossReviewId)=>regional[bossId].level;

/** The fixture's numbers for one boss tier as ONE policy covering every class and both gear grades. */
export function qaWorldBossPolicyV110(bossId:WorldBossReviewId):WorldBossCombatPolicyV110{
 const rows=CLASSES.flatMap(classId=>profiles.map(profile=>setup(classId,0,regional[bossId],profile)));
 const first=rows[0].runtime;
 return {version:'QA_10S_POLICY_'+bossId,
  classBaseline:{version:'QA_10S_POLICY_'+bossId,profiles:Object.assign({},...rows.map(r=>r.runtime.classBaselinePolicy.profiles))},
  rarityPolicy:first.rarityPolicy,basePolicy:first.basePolicy,
  setsPolicy:{ceilings:first.setsPolicy.ceilings,effectsByThreshold:Object.assign({},...rows.map(r=>r.runtime.setsPolicy.effectsByThreshold))},
  affixPolicy:{...first.affixPolicy,countsByTierRarity:Object.assign({},...rows.map(r=>r.runtime.affixPolicy.countsByTierRarity))},
  setsById:Object.assign({},...rows.map(r=>r.build.setsById))};
}
const itemsOf=(c:WorldBossCompiledCharacterV109,ownerCharacterId:string):WorldBossItemSnapshotV110[]=>
 (Object.entries(c.build.selected.equipment) as [GearSlotV2,string][]).map(([,copy])=>{
  const instance={...c.runtime.instancesById[copy],ownerCharacterId};
  return {instance,owned:c.build.ownedItemsById[copy],definition:c.runtime.definitionsByItemId[instance.itemId],
   affixes:c.runtime.affixesByInstanceId[copy].affixes,receipt:{...c.port.receiptsByInstanceId[copy],ownerCharacterId}};
 });
/** A fixture character as the plain read a live reader would return (same IDs, so the fight is identical). */
export function qaWorldBossSourceV110(c:WorldBossCompiledCharacterV109):WorldBossCharacterSourceV110{
 return {characterId:c.runtime.characterId,name:c.displayName??c.actor.name,classId:c.build.verified.classId,level:c.build.verified.level,
  sourceRevision:c.port.receiptRevision,selection:c.build.selected,items:itemsOf(c,c.runtime.characterId),
  selectedTraitInstanceIds:c.port.selectedTraitInstanceIds,actorId:c.actor.id};
}
/** Dresses a REAL character ID in the fixture's gear for its class. `grade()` is read on every call, so a test can change gear. */
export function qaWorldBossLoadoutV110(bossId:WorldBossReviewId,grade:()=>0|1):WorldBossLoadoutLoaderV110{
 return async({characterId,classId})=>{
  const row=setup(classId,0,regional[bossId],profiles[grade()]);
  const c:WorldBossCompiledCharacterV109={actor:row.actor,build:row.build,runtime:row.runtime,port:row.signedPort};
  return {selection:row.build.selected,items:itemsOf(c,characterId),selectedTraitInstanceIds:row.signedPort.selectedTraitInstanceIds};
 };
}
