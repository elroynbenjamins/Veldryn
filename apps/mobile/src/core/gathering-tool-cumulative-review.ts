/** Review-only reconciliation with the current cumulative tool system.
 * Pinned source catalogue blob 4b26017b1874050fe77167c1b3e91ea926162169, plus the Tier 5 Dawnforged tools.
 * No equipped-slot mutation, mint, grant, or production ownership claim. */
import type {GameState} from './types';
import {gatheringToolDef} from '../content/gathering-tools';
import {validateGatheringToolRoll,gatheringToolBaseReduction,gatheringToolCombinedReduction,gatheringToolBonusBasisPoints,GATHERING_TOOL_MAX_RARITY_BONUS_BPS,GATHERING_TOOL_MAX_XP_BONUS_BPS,type CraftedGatheringTool} from './gathering-tool-rolls';
import type {GatheringGearSkillV2} from './gathering-speed-v2-review';
export const CURRENT_CUMULATIVE_TOOL_SOURCE='4b26017b1874050fe77167c1b3e91ea926162169' as const;
export const CURRENT_CUMULATIVE_TOOL_CATALOG=[
 {
  "itemId": "COPPER_PICKAXE",
  "skill": "mining",
  "tier": 1,
  "actionTimeMultiplier": 0.9
 },
 {
  "itemId": "GREENWOOD_HATCHET",
  "skill": "woodcutting",
  "tier": 1,
  "actionTimeMultiplier": 0.9
 },
 {
  "itemId": "REEDLINE_ROD",
  "skill": "fishing",
  "tier": 1,
  "actionTimeMultiplier": 0.9
 },
 {
  "itemId": "ASTER_IRON_PICKAXE",
  "skill": "mining",
  "tier": 2,
  "actionTimeMultiplier": 0.85
 },
 {
  "itemId": "ASTER_IRON_HATCHET",
  "skill": "woodcutting",
  "tier": 2,
  "actionTimeMultiplier": 0.85
 },
 {
  "itemId": "IRONWOOD_ROD",
  "skill": "fishing",
  "tier": 2,
  "actionTimeMultiplier": 0.85
 },
 {
  "itemId": "OATHSTONE_PICKAXE",
  "skill": "mining",
  "tier": 3,
  "actionTimeMultiplier": 0.85
 },
 {
  "itemId": "OATHSTONE_HATCHET",
  "skill": "woodcutting",
  "tier": 3,
  "actionTimeMultiplier": 0.85
 },
 {
  "itemId": "OATHSCALE_ROD",
  "skill": "fishing",
  "tier": 3,
  "actionTimeMultiplier": 0.85
 },
 {
  "itemId": "FROSTIRON_PICKAXE",
  "skill": "mining",
  "tier": 4,
  "actionTimeMultiplier": 0.8
 },
 {
  "itemId": "FROSTIRON_HATCHET",
  "skill": "woodcutting",
  "tier": 4,
  "actionTimeMultiplier": 0.8
 },
 {
  "itemId": "RIMEGLASS_ROD",
  "skill": "fishing",
  "tier": 4,
  "actionTimeMultiplier": 0.8
 },
 {
  "itemId": "DAWNFORGED_PICKAXE",
  "skill": "mining",
  "tier": 5,
  "actionTimeMultiplier": 0.85
 },
 {
  "itemId": "DAWNFORGED_HATCHET",
  "skill": "woodcutting",
  "tier": 5,
  "actionTimeMultiplier": 0.85
 },
 {
  "itemId": "DAWNFORGED_ROD",
  "skill": "fishing",
  "tier": 5,
  "actionTimeMultiplier": 0.85
 }
] as const;
export type FrozenCumulativeToolsReview={
 readonly policy:'current-cumulative-tools-v1';
 readonly receiptDigest:string;
 readonly activeSlots:readonly {readonly itemId:string;readonly instanceId?:string;readonly roll?:CraftedGatheringTool}[];
};
export function reviewCumulativeTools(state:GameState,skill:GatheringGearSkillV2,frozen:FrozenCumulativeToolsReview,gearCopyIds:readonly string[]=[]){
 const character=state.character;
 if(!character||!['mining','woodcutting','fishing'].includes(skill)||!frozen||frozen.policy!=='current-cumulative-tools-v1'||
 !/^[0-9a-f]{64}$/.test(frozen.receiptDigest)||!Array.isArray(frozen.activeSlots)||frozen.activeSlots.length>5)throw Error('tool_review_invalid_snapshot');
 const tiers=new Set<number>(),copies=new Set<string>();
 const level=state.skills.find(row=>row.skillId===skill)?.level??0;
 let baseReduction=0,speedMultiplier=1,rarityBonus=0,xpBonus=0;
 for(const entry of frozen.activeSlots){
  if(!entry||typeof entry.itemId!=='string')throw Error('tool_review_invalid_slot');
  const definition=CURRENT_CUMULATIVE_TOOL_CATALOG.find(row=>row.itemId===entry.itemId),current=gatheringToolDef(entry.itemId);
  if(!definition||!current||definition.skill!==skill||current.skillId!==skill||current.tier!==definition.tier||
   tiers.has(definition.tier)||level<current.unlockLevel||character.level<current.requiredCharacterLevel)throw Error('tool_review_wrong_tier_or_unlock');
  tiers.add(definition.tier);
  let roll:CraftedGatheringTool|undefined;
  if(entry.instanceId!==undefined||entry.roll!==undefined){
   if(typeof entry.instanceId!=='string'||!entry.instanceId||copies.has(entry.instanceId)||gearCopyIds.includes(entry.instanceId)||
    !entry.roll||entry.roll.id!==entry.instanceId||entry.roll.ownerCharacterId!==character.id||
    !['common','uncommon','rare','epic','legendary','mythic'].includes(entry.roll.rarity))throw Error('tool_review_invalid_copy');
   roll=validateGatheringToolRoll(entry.roll,entry.itemId);
   if(!roll)throw Error('tool_review_invalid_roll');
   copies.add(entry.instanceId);
  }
  baseReduction+=gatheringToolBaseReduction(1-definition.actionTimeMultiplier,roll);
  if(roll?.bonus.stat==='speed')speedMultiplier*=1-gatheringToolBonusBasisPoints(roll)/10000;
  if(roll?.bonus.stat==='rarity')rarityBonus+=gatheringToolBonusBasisPoints(roll)/10000;
  if(roll?.bonus.stat==='xp')xpBonus+=gatheringToolBonusBasisPoints(roll)/10000;
 }
 const count=tiers.size;
 return {count,baseReduction,rolledSpeedReduction:1-speedMultiplier,
  timeMultiplier:count?1-gatheringToolCombinedReduction(baseReduction,speedMultiplier):1.15,
  rarityChanceMultiplier:1+Math.min(rarityBonus,GATHERING_TOOL_MAX_RARITY_BONUS_BPS/10000),skillXpMultiplier:1+Math.min(xpBonus,GATHERING_TOOL_MAX_XP_BONUS_BPS/10000),
  exactCopyIds:[...copies].sort(),releaseReady:false as const};
}
