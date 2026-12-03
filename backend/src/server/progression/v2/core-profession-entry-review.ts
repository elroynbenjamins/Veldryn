/** Core T1–T5 training-entry policy, distinct from general tier licences.
 * REVIEW ONLY. This is not a travel, crafting, equip, or migration grant.
 * Minimum authored entry is not permission to use every node/recipe in a tier.
 */
import {professionLevelFromXpV2,PROFESSION_TIER_FLOORS_V2} from './character-progression';
export const CORE_PROFESSION_ENTRY_POLICY='eq2-core-profession-entry-v1' as const;
export const CORE_PROFESSION_ENTRY_RELEASED=false as const;
type Entry=Readonly<{level:number;targetId:string}>;
const entry=(level:number,targetId:string):Entry=>Object.freeze({level,targetId});
export const CORE_PROFESSION_ENTRY=Object.freeze({
 mining:Object.freeze([entry(1,'GREENFIELDS_COPPER_OUTCROP'),entry(8,'ASTER_IRON_VEIN'),entry(26,'SUNSTONE_OUTCROP'),entry(34,'EQ2_GLASSBOUND_SHARD_SEAM'),entry(46,'FROSTIRON_VEIN')]),
 woodcutting:Object.freeze([entry(1,'GREENWOOD_TREE'),entry(7,'IRONWOOD_TREE'),entry(26,'DUNEWOOD_TREE'),entry(40,'EQ2_GATHER_NODE_GATHER_GLASSWOOD_LOG'),entry(46,'WHITEPINE_TREE')]),
 fishing:Object.freeze([entry(1,'MEADOW_PERCH_POOL'),entry(8,'RIVER_EEL_POOL'),entry(26,'OASIS_CARP_POOL'),entry(36,'GLASSFIN_POOL'),entry(46,'ICEFISH_POOL')]),
 herbalism:Object.freeze([entry(1,'EQ2_GATHER_NODE_MOSS_FIBER'),entry(8,'EQ2_THORN_FIBRE_PATCH'),entry(26,'EQ2_DUNE_FIBRE_PATCH'),entry(34,'EQ2_SOUL_FIBRE_PATCH'),entry(46,'EQ2_T5_FROSTFLAX_PATCH')]),
 tailoring:Object.freeze([entry(1,'WEAVE_EQ2_MOSS_CLOTH'),entry(8,'WEAVE_EQ2_THORN_CLOTH'),entry(26,'TAILOR_DUNE_CLOTH'),entry(34,'WEAVE_EQ2_SOULWEAVE_CLOTH'),entry(46,'WEAVE_EQ2_FROSTFLAX_WEAVE')]),
 smithing:Object.freeze([entry(1,'SMELT_COPPER_INGOT'),entry(8,'SMELT_ASTER_IRON_INGOT'),entry(26,'SMELT_SUNSTONE_INGOT'),entry(34,'SMELT_EQ2_GLASSBOUND_ALLOY_BAR'),entry(46,'SMELT_FROSTIRON_INGOT')]),
});
export type CoreEntrySkill=keyof typeof CORE_PROFESSION_ENTRY;
export const CORE_GATHER_TOOL_ENTRY_LEVELS=Object.freeze([1,12,26,40,46] as const);
/** Explicit exact-target assertion for the initial training path. Never use
 * this to infer access to all items in a tier or alter existing tool licences.
 */
export function requireCoreTrainingEntry(skill:CoreEntrySkill,tier:number,targetId:string):number{
 if(!Object.hasOwn(CORE_PROFESSION_ENTRY,skill)||!Number.isSafeInteger(tier)||tier<1||tier>5)throw Error('eq2_core_entry_invalid_scope');
 const row=CORE_PROFESSION_ENTRY[skill][tier-1];
 if(!row||row.targetId!==targetId)throw Error('eq2_core_entry_target_mismatch');
 return row.level;
}
export function reviewCoreProfessionEntry(skill:CoreEntrySkill,tier:number,xp:number){
 if(!Object.hasOwn(CORE_PROFESSION_ENTRY,skill)||!Number.isSafeInteger(tier)||tier<1||tier>5)throw Error('eq2_core_entry_invalid_scope');
 const level=professionLevelFromXpV2(xp),row=CORE_PROFESSION_ENTRY[skill][tier-1];
 return {skill,tier,level,entryLevel:row?.level??null,entryTargetId:row?.targetId??null,
  hasTrainingLevel:row!==null&&level>=row.level,
  historicalCareerFloor:PROFESSION_TIER_FLOORS_V2[tier-1],
  toolCandidateFloor:skill==='mining'||skill==='herbalism'||skill==='woodcutting'||skill==='fishing'?CORE_GATHER_TOOL_ENTRY_LEVELS[tier-1]:null,
  releaseEnabled:false,mayAuthorize:false,requiresExactTargetEligibility:true};
}
