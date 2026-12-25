/**
 * World Boss gathering equipment (WB64_*) as it lives in a save.
 *
 * A piece is an ordinary exact-copy equipment record in
 * `account.craftedGearInstances` (id `wbgear:<sourceKey>`) with one extra
 * field, `gatheringRoll`, holding the immutable V96 chest roll. Its physical
 * copy is an instance-tagged stack in Inventory, the Equipment Pouch or the
 * Bank, and it is worn in the ordinary ten equipment slots, so the existing
 * equip, bank, lock and saved-loadout reducers apply unchanged.
 *
 * Only pieces the active character is wearing count, and only for the piece's
 * own skill. The pace and reward maths are the reviewed V2 functions; nothing
 * here grants an item or decides ownership.
 */
import type {CraftedGearInstance,GameState,GatheringSkillId,GearSlot,ItemStack} from './types';
import type {ItemRarity} from './item-rarity';
import {gatheringEquipmentDefinitionReview,WORLD_BOSS_GATHERING_SLOTS,type WorldBossGatheringSkillV64} from '../content/world-boss-gathering-catalog-review';
import {worldBossGatheringPace,worldBossGatheringRewardChannels} from './world-boss-gathering-pace';

export const WORLD_BOSS_GEAR_INSTANCE_PREFIX='wbgear:' as const;
export const WORLD_BOSS_GATHERING_ROLL_VERSION=96 as const;
export type WorldBossGatheringBonusStat='gathering_speed'|'gathering_rarity_chance'|'skill_xp';
export interface WorldBossGatheringBonus{stat:WorldBossGatheringBonusStat;skill:WorldBossGatheringSkillV64;bonusBasisPoints:number}
/** The persisted part of a V96 chest roll. Item, slot, set, rarity and quality live on the equipment record itself. */
export interface WorldBossGatheringRoll{
 rollVersion:typeof WORLD_BOSS_GATHERING_ROLL_VERSION;
 skill:WorldBossGatheringSkillV64;
 gatheringSpeedBasisPoints:number;
 bonusStats:WorldBossGatheringBonus[];
}
/** Mirrors WORLD_BOSS_CHEST_POLICY_V96 / WORLD_BOSS_GATHERING_RARITY_V65 on the server; pinned by the parity test. */
export const WORLD_BOSS_GATHERING_INNATE_SPEED_BASE_BPS=1000;
export const WORLD_BOSS_GATHERING_RARITY_SCALING:Readonly<Record<ItemRarity,{multiplier:number;affixScale:number}>>={
 common:{multiplier:1,affixScale:.85},uncommon:{multiplier:1.12,affixScale:1},rare:{multiplier:1.28,affixScale:1.2},
 epic:{multiplier:1.5,affixScale:1.35},legendary:{multiplier:1.8,affixScale:1.45},mythic:{multiplier:2,affixScale:1.5},
};
export const WORLD_BOSS_GATHERING_BONUS_RANGES_BPS:Readonly<Record<WorldBossGatheringBonusStat,readonly [number,number]>>={
 gathering_speed:[40,130],gathering_rarity_chance:[200,550],skill_xp:[80,220],
};
const BONUS_STATS=Object.keys(WORLD_BOSS_GATHERING_BONUS_RANGES_BPS) as WorldBossGatheringBonusStat[];

export function isWorldBossGatheringItemId(itemId:string){return gatheringEquipmentDefinitionReview(itemId)!==undefined;}
export function worldBossGatheringInnateSpeedBps(rarity:ItemRarity,quality:number){
 return Math.round(WORLD_BOSS_GATHERING_INNATE_SPEED_BASE_BPS*WORLD_BOSS_GATHERING_RARITY_SCALING[rarity].multiplier*(.75+quality*.005));
}
export function worldBossGatheringBonusRange(stat:WorldBossGatheringBonusStat,rarity:ItemRarity):readonly [number,number]{
 const [min,max]=WORLD_BOSS_GATHERING_BONUS_RANGES_BPS[stat],scale=WORLD_BOSS_GATHERING_RARITY_SCALING[rarity].affixScale;
 return [Math.round(min*scale),Math.round(max*scale)];
}

/**
 * Fail closed: a roll that the V96 policy could not have produced for this
 * exact item, rarity and quality is dropped, and the piece then gives nothing.
 */
export function normalizeWorldBossGatheringRoll(itemId:string,rarity:ItemRarity,quality:number|undefined,raw:unknown):WorldBossGatheringRoll|undefined{
 const piece=gatheringEquipmentDefinitionReview(itemId);
 if(!piece||!raw||typeof raw!=='object'||!WORLD_BOSS_GATHERING_RARITY_SCALING[rarity])return undefined;
 if(typeof quality!=='number'||!Number.isInteger(quality)||quality<0||quality>100)return undefined;
 const row=raw as Partial<WorldBossGatheringRoll>;
 if(row.rollVersion!==WORLD_BOSS_GATHERING_ROLL_VERSION||row.skill!==piece.skill)return undefined;
 if(row.gatheringSpeedBasisPoints!==worldBossGatheringInnateSpeedBps(rarity,quality))return undefined;
 const expectedCount=rarity==='epic'||rarity==='legendary'||rarity==='mythic'?2:1;
 if(!Array.isArray(row.bonusStats)||row.bonusStats.length!==expectedCount)return undefined;
 const seen=new Set<string>(),bonusStats:WorldBossGatheringBonus[]=[];
 for(const bonus of row.bonusStats as Partial<WorldBossGatheringBonus>[]){
  if(!bonus||typeof bonus!=='object'||!BONUS_STATS.includes(bonus.stat as WorldBossGatheringBonusStat)||seen.has(bonus.stat!)||bonus.skill!==piece.skill)return undefined;
  const [min,max]=worldBossGatheringBonusRange(bonus.stat!,rarity);
  if(!Number.isSafeInteger(bonus.bonusBasisPoints)||bonus.bonusBasisPoints!<min||bonus.bonusBasisPoints!>max)return undefined;
  seen.add(bonus.stat!);
  bonusStats.push({stat:bonus.stat!,skill:piece.skill,bonusBasisPoints:bonus.bonusBasisPoints!});
 }
 return {rollVersion:WORLD_BOSS_GATHERING_ROLL_VERSION,skill:piece.skill,gatheringSpeedBasisPoints:row.gatheringSpeedBasisPoints,bonusStats};
}

export interface EquippedWorldBossGatheringPiece{slot:GearSlot;itemId:string;instanceId:string;setId:string;rarity:ItemRarity;quality:number;roll:WorldBossGatheringRoll}
/** The active character's worn pieces for one skill, each backed by its own valid record. */
export function equippedWorldBossGatheringPieces(state:GameState,skillId:GatheringSkillId):EquippedWorldBossGatheringPiece[]{
 const character=state.character;
 if(!character||skillId==='herbalism')return [];
 const records=state.account.craftedGearInstances??[],seen=new Set<string>(),pieces:EquippedWorldBossGatheringPiece[]=[];
 for(const slot of WORLD_BOSS_GATHERING_SLOTS){
  const itemId=character.equipment?.[slot],instanceId=character.equipmentInstanceIds?.[slot];
  if(!itemId||!instanceId||seen.has(instanceId))continue;
  const piece=gatheringEquipmentDefinitionReview(itemId);
  if(!piece||piece.slot!==slot||piece.skill!==skillId)continue;
  const record=records.find(row=>row?.id===instanceId&&row.itemId===itemId);
  if(!record)continue;
  const roll=normalizeWorldBossGatheringRoll(itemId,record.rarity,record.quality,record.gatheringRoll);
  if(!roll)continue;
  seen.add(instanceId);
  pieces.push({slot,itemId,instanceId,setId:piece.setId,rarity:record.rarity,quality:record.quality!,roll});
 }
 return pieces;
}

const sum=(pieces:readonly EquippedWorldBossGatheringPiece[],stat:WorldBossGatheringBonusStat)=>
 pieces.reduce((total,piece)=>total+piece.roll.bonusStats.reduce((n,bonus)=>n+(bonus.stat===stat?bonus.bonusBasisPoints:0),0),0);
export const NO_WORLD_BOSS_GATHERING_GEAR=Object.freeze({rateMultiplier:1,xpMultiplier:1,rareChanceMultiplier:1,pieces:0,gearRatingBps:0,skillXpAffixBps:0,rareChanceAffixBps:0});
/**
 * What the worn pieces do for one gathering skill: an action-rate multiplier
 * (innate speed plus speed affixes, through the reviewed diminishing curve and
 * the 8-piece pace bonus), a Skill XP multiplier and a relative rare-find
 * multiplier (affixes plus the 2/4/6/10-piece thresholds).
 */
export function worldBossGatheringGearEffects(state:GameState,skillId:GatheringSkillId){
 const pieces=equippedWorldBossGatheringPieces(state,skillId);
 if(!pieces.length)return NO_WORLD_BOSS_GATHERING_GEAR;
 const gearRatingBps=pieces.reduce((total,piece)=>total+piece.roll.gatheringSpeedBasisPoints,0)+sum(pieces,'gathering_speed');
 const skillXpAffixBps=sum(pieces,'skill_xp'),rareChanceAffixBps=sum(pieces,'gathering_rarity_chance');
 const pace=worldBossGatheringPace({baseActionSeconds:1,toolTimeMultiplier:1,existingRateMultiplier:1,gearRatingBps,setTimeMultiplier:pieces.length>=8?.96:1});
 const channels=worldBossGatheringRewardChannels({matchingSetPieces:pieces.length,skillXpAffixBps,rareChanceAffixBps});
 return {rateMultiplier:pace.gearRateMultiplier,xpMultiplier:channels.xpMultiplier,rareChanceMultiplier:channels.rareChanceMultiplier,
  pieces:pieces.length,gearRatingBps,skillXpAffixBps,rareChanceAffixBps};
}

const SKILL_LABEL:Readonly<Record<WorldBossGatheringSkillV64,string>>={woodcutting:'Woodcutting',mining:'Mining',fishing:'Fishing'};
const BONUS_LABEL:Readonly<Record<WorldBossGatheringBonusStat,string>>={gathering_speed:'speed',gathering_rarity_chance:'rare find',skill_xp:'XP'};
const percent=(bps:number)=>`${Number((bps/100).toFixed(2))}%`;
/** Inspector lines for one rolled copy: the innate speed first, then its bonus rolls. */
export function worldBossGatheringRollLines(roll:WorldBossGatheringRoll):string[]{
 const skill=SKILL_LABEL[roll.skill];
 return [`${skill} speed +${percent(roll.gatheringSpeedBasisPoints)}`,
  ...roll.bonusStats.map(bonus=>`Gathering roll · ${skill} ${BONUS_LABEL[bonus.stat]} +${percent(bonus.bonusBasisPoints)}`)];
}

/** The equipment a chest receipt carries (`WorldBossChestReceiptV108.gear`). */
export interface WorldBossChestGearReceipt{
 instanceId:string;itemId:string;rarity:ItemRarity;quality:number;rollVersion:number;skill:string;
 gatheringSpeedBasisPoints:number;bonusStats:readonly {stat:string;skill:string;bonusBasisPoints:number}[];
}
/** The exact save record for a chest receipt. Throws rather than persist a piece that would do nothing. */
export function worldBossGearInstanceFromReceipt(gear:WorldBossChestGearReceipt,ownerCharacterId:string,createdAtMs:number):CraftedGearInstance{
 if(!gear||typeof gear.instanceId!=='string'||!gear.instanceId.startsWith(WORLD_BOSS_GEAR_INSTANCE_PREFIX)||gear.instanceId.length>180||
  typeof ownerCharacterId!=='string'||!ownerCharacterId)throw new Error('world_boss_gear_invalid_receipt');
 const gatheringRoll=normalizeWorldBossGatheringRoll(gear.itemId,gear.rarity,gear.quality,gear);
 if(!gatheringRoll)throw new Error('world_boss_gear_invalid_roll');
 return {id:gear.instanceId,itemId:gear.itemId,ownerCharacterId,rarity:gear.rarity,quality:gear.quality,locked:false,
  acquireSource:'world_boss_chest',sourceReceiptKey:gear.instanceId.slice(WORLD_BOSS_GEAR_INSTANCE_PREFIX.length),
  createdAtMs:Math.max(0,Math.floor(createdAtMs)||0),enhancement:{rank:0,failures:0,gemIds:[]},gatheringRoll};
}
/**
 * Put one chest piece into a save: its record plus one instance-tagged stack
 * in the active character's Inventory or the shared Bank. Replaying the same
 * receipt returns the state unchanged. Capacity is the caller's to check; this
 * never drops the piece, and never authorizes the grant.
 */
export function grantWorldBossGearInstance(state:GameState,gear:WorldBossChestGearReceipt,to:'inventory'|'bank',createdAtMs:number):GameState{
 if(!state.character)throw new Error('No active character');
 const records=state.account.craftedGearInstances??[];
 if(records.some(row=>row.id===gear.instanceId))return state;
 const instance=worldBossGearInstanceFromReceipt(gear,state.character.id,createdAtMs);
 const stack:ItemStack={itemId:instance.itemId,quantity:1,instanceId:instance.id};
 return {...state,account:{...state.account,craftedGearInstances:[...records,instance]},
  [to]:{...state[to],stacks:[...state[to].stacks,stack]}};
}
