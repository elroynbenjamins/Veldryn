/**
 * Hidden QA characters for World Boss V111: on-band characters under the real
 * World Boss combat policy, dressed in the source-linked Equipment 2.0
 * candidate pieces the regional boss matrix uses. They go through the same
 * read -> snapshot -> compile path as a saved character. Test use only.
 */
import {CLASS_ROLES_V2,type ClassIdV2,type GearSlotV2} from '../build-contract';
import type {EquipmentAffixIdV2} from '../equipment-affixes';
import {EQ2_REVIEW_ROLL_POLICY} from '../equipment-trait-exact-copy-adapter';
import {SKILL_IDENTITIES_V2,SKILLS_V2,SPECIALIZATIONS_V2} from '../skill-catalog';
import type {WorldBossReviewId} from '../world-boss-authored-review';
import {WORLD_BOSS_BANDS_V108} from '../world-boss-balance-v108';
import {WORLD_BOSS_COMBAT_POLICY_V111} from '../world-boss-combat-policy-v111';
import type {WorldBossCompiledCharacterV109} from '../world-boss-fight-v109';
import {compileWorldBossSnapshotV110,snapshotWorldBossCharacterV110,type WorldBossCharacterSourceV110,
 type WorldBossItemSnapshotV110,type WorldBossLoadoutLoaderV110} from '../world-boss-roster-live-v110';
import {loadHistoricalCandidateEquipmentV2} from './choice-equipment-budget-matrix';
import {candidateLoadoutV2} from './choice-equipment-budget-review';

/**
 * Two preparation grades:
 *  0 — the common preparation: common, quality 50, no affix (the target the story bosses are tuned for);
 *  1 — a strong build: rare, quality 75, one 3 % affix on every piece.
 */
export const FIXTURE_GRADES_V111=[
 {rarity:'common' as const,quality:50,affix:0},
 {rarity:'rare' as const,quality:75,affix:.03},
] as const;
let pieces:ReturnType<typeof loadHistoricalCandidateEquipmentV2>|undefined;
const affixFor=(slot:GearSlotV2):EquipmentAffixIdV2=>
 slot==='weapon'||slot==='gloves'||slot==='amulet'||slot==='ring'?'attack_pct':slot==='cape'?'max_hp_pct':'defense_pct';

export function fixtureItemsV111(classId:ClassIdV2,bossId:WorldBossReviewId,grade:0|1,characterId:string):WorldBossItemSnapshotV110[]{
 const band=WORLD_BOSS_BANDS_V108[bossId],g=FIXTURE_GRADES_V111[grade],tier=('T'+band.tier) as 'T2'|'T4'|'T5';
 pieces??=loadHistoricalCandidateEquipmentV2();
 return candidateLoadoutV2(pieces,classId,band.tier).map(({piece,definition})=>{
  const slot=piece.slot,copy='WB111_'+characterId+'_'+slot;
  return {
   instance:{id:copy,itemId:piece.id,ownerCharacterId:characterId,tier,rarity:g.rarity,quality:g.quality},
   owned:{instanceId:copy,slot,tier,eligibleRoles:[CLASS_ROLES_V2[classId]],requiredLevel:1},
   definition:{...definition,statSource:'authored-unscaled-v2',sourceSchema:'authored-unscaled-v2',rarityAndQualityAlreadyApplied:false},
   affixes:g.affix?[{id:affixFor(slot),value:g.affix}]:[],
   receipt:{source:'server-persisted-exact-copy-v2',policy:EQ2_REVIEW_ROLL_POLICY,instanceId:copy,itemId:piece.id,
    ownerCharacterId:characterId,slot,tier,rarity:g.rarity,quality:g.quality,acquisition:'ordinary_craft',newAffixRolls:[]},
  } as WorldBossItemSnapshotV110;
 });
}
export function fixtureSelectionV111(classId:ClassIdV2,spec:0|1,level:number,items:readonly WorldBossItemSnapshotV110[]){
 const specialization=SPECIALIZATIONS_V2.filter(s=>s.classId===classId)[spec];
 const skills=SKILL_IDENTITIES_V2.filter(s=>s.classId===classId&&SKILLS_V2.some(item=>item.id===s.id&&item.unlockLevel<=level)).slice(0,2);
 return {specializationId:specialization.id,equipment:Object.fromEntries(items.map(i=>[i.owned.slot,i.instance.id])),
  activeSkills:skills.map(s=>({skillId:s.id,variantId:s.variants[0].id})),talentRanks:{},signaturePassiveIds:[],
  capstoneId:level>=50?specialization.capstoneId:null};
}
/** One on-band character as the plain read a live reader returns. */
export function fixtureSourceV111(input:{classId:ClassIdV2;spec:0|1;grade:0|1;bossId:WorldBossReviewId;characterId?:string;name?:string;
 level?:number}):WorldBossCharacterSourceV110{
 const characterId=input.characterId??'QA_WB111_CHAR_'+input.classId,level=input.level??WORLD_BOSS_BANDS_V108[input.bossId].level;
 const items=fixtureItemsV111(input.classId,input.bossId,input.grade,characterId);
 return {characterId,name:input.name??input.classId,classId:input.classId,level,sourceRevision:1,
  selection:fixtureSelectionV111(input.classId,input.spec,level,items),items,selectedTraitInstanceIds:[],
  actorId:'QA_WB111_PLAYER_'+input.classId};
}
export function fixtureCharacterV111(input:Parameters<typeof fixtureSourceV111>[0]&{accountId:string}):WorldBossCompiledCharacterV109{
 return compileWorldBossSnapshotV110(snapshotWorldBossCharacterV110(fixtureSourceV111(input),input.accountId,WORLD_BOSS_COMBAT_POLICY_V111.version),
  WORLD_BOSS_COMBAT_POLICY_V111);
}
/** Dresses a REAL character ID in the fixture's gear for its class. `grade()` is read on every call, so a test can change gear. */
export function fixtureLoadoutV111(bossId:WorldBossReviewId,grade:()=>0|1):WorldBossLoadoutLoaderV110{
 return async({characterId,classId,level})=>{
  const items=fixtureItemsV111(classId,bossId,grade(),characterId);
  return {selection:fixtureSelectionV111(classId,0,level,items),items,selectedTraitInstanceIds:[]};
 };
}
