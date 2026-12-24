import type {ItemRarity} from './item-rarity';
import type {GatheringToolTier} from './types';
import {gatheringToolDef} from '../content/gathering-tools';
import {deterministicCraftRarityRoll} from './crafted-gear-rarity';

/** One immutable roll per physical gathering tool. Legacy untracked tools keep
 * their original tier bonus (equivalent to Rare / Quality 50), without a
 * fabricated bonus roll. Speed receipts retain their original raw roll scale;
 * displayed and applied speed bonuses use the current rarity-based balance;
 * XP and rare-find receipts also retain their historical raw ranges. */
export type GatheringToolBonusStat='speed'|'rarity'|'xp';
export interface GatheringToolBonus {stat:GatheringToolBonusStat;basisPoints:number}
export interface CraftedGatheringTool {
 id:string;itemId:string;ownerCharacterId:string;rarity:ItemRarity;
 quality:number;bonus:GatheringToolBonus;sourceReceiptKey:string;createdAtMs:number;
}
/** Raw combined tool reduction is capped at 100%, before diminishing returns. */
export const GATHERING_TOOL_MAX_EFFECTIVE_REDUCTION=1;
export const GATHERING_TOOL_DIMINISHING_START=.3;
export const GATHERING_TOOL_DIMINISHING_END_EFFICIENCY=.7;
/** Marginal effectiveness decreases linearly from 100% at 30% raw to 70% at
 * 100% raw. Integrating the slope gives a continuous, monotone curve. */
export function gatheringToolEffectiveReduction(raw:number){
 const capped=Math.max(0,Math.min(GATHERING_TOOL_MAX_EFFECTIVE_REDUCTION,raw));
 const excess=Math.max(0,capped-GATHERING_TOOL_DIMINISHING_START);
 return capped-(1-GATHERING_TOOL_DIMINISHING_END_EFFICIENCY)*excess*excess/(2*(GATHERING_TOOL_MAX_EFFECTIVE_REDUCTION-GATHERING_TOOL_DIMINISHING_START));
}
/** Preserve additive tier contributions and multiplicative remaining-time affixes,
 * then apply diminishing returns once to their combined raw reduction. */
export function gatheringToolRawReduction(baseReduction:number,speedMultiplier=1){
 return Math.max(0,Math.min(GATHERING_TOOL_MAX_EFFECTIVE_REDUCTION,1-Math.max(0,1-baseReduction)*speedMultiplier));
}
export function gatheringToolCombinedReduction(baseReduction:number,speedMultiplier=1){
 return gatheringToolEffectiveReduction(gatheringToolRawReduction(baseReduction,speedMultiplier));
}
/** Other buffs can still shorten actions; settlement retains a finite cycle floor. */
export const MIN_GATHERING_ACTION_SECONDS=1;
export const clampGatheringActionSeconds=(seconds:number)=>Math.max(MIN_GATHERING_ACTION_SECONDS,seconds);
/** Keep the stored speed receipt on its historical scale: no reroll, migration,
 * invalidated old copy or change to deterministic mint identity is needed. */
export const GATHERING_TOOL_STORED_SPEED_RANGE_BPS=[200,800] as const;
export const GATHERING_TOOL_SPEED_RANGE_BPS_BY_RARITY:Readonly<Record<ItemRarity,readonly [number,number]>>={
 common:[100,150],uncommon:[150,200],rare:[200,250],
 epic:[250,300],legendary:[300,400],mythic:[400,500],
};
export const GATHERING_TOOL_RARITY_RANGE_BPS=[200,500] as const;
/** Additive across distinct equipped tool tiers for one skill; future T5–T9
 * tool catalogs can expand the pool without unbounded XP multiplication. */
export const GATHERING_TOOL_MAX_XP_BONUS_BPS=3000;
/** Rare-find rolls add across every equipped tier, exactly as XP rolls do, so
 * they need the same ceiling. Without it the rarity-based bands below let a
 * full set of high-rarity tools sum past the reviewed 1.25 cap and the
 * settlement review rejects the whole preview. Mirrors the XP constant: the
 * review ceiling is 1.25, so the most a tool set may add is 2500 bps. */
export const GATHERING_TOOL_MAX_RARITY_BONUS_BPS=2500;
/** Skill-specific XP affix ranges, in basis points, by tool tier (T1–T5). */
export const GATHERING_TOOL_XP_RANGE_BPS_BY_TIER:Readonly<Record<GatheringToolTier,readonly [number,number]>>={
 1:[200,400],2:[300,500],3:[400,600],4:[500,800],5:[600,900],
};
function gatheringToolStoredBonusRange(itemId:string,stat:GatheringToolBonusStat):readonly [number,number]|undefined{
 if(stat==='speed')return GATHERING_TOOL_STORED_SPEED_RANGE_BPS;
 if(stat==='rarity')return GATHERING_TOOL_RARITY_RANGE_BPS;
 const tier=gatheringToolDef(itemId)?.tier;
 return tier?GATHERING_TOOL_XP_RANGE_BPS_BY_TIER[tier]:undefined;
}
/** Effective bonus bands; historical stored ranges above remain immutable. */
export const GATHERING_TOOL_XP_RANGE_BPS_BY_RARITY:Readonly<Record<ItemRarity,readonly [number,number]>>={
 common:[300,350],uncommon:[350,400],rare:[400,450],
 epic:[450,500],legendary:[500,600],mythic:[600,700],
};
export const GATHERING_TOOL_RARE_FIND_RANGE_BPS_BY_RARITY:Readonly<Record<ItemRarity,readonly [number,number]>>={
 common:[200,300],uncommon:[300,400],rare:[400,500],
 epic:[500,600],legendary:[600,800],mythic:[800,1000],
};
/** Player-facing and gameplay range, not the immutable stored receipt scale. */
export function gatheringToolBonusRange(itemId:string,stat:GatheringToolBonusStat,rarity:ItemRarity='common'):readonly [number,number]|undefined{
 const tier=gatheringToolDef(itemId)?.tier;
 if(!tier)return undefined;
 const bands=stat==='speed'?GATHERING_TOOL_SPEED_RANGE_BPS_BY_RARITY:stat==='rarity'?GATHERING_TOOL_RARE_FIND_RANGE_BPS_BY_RARITY:GATHERING_TOOL_XP_RANGE_BPS_BY_RARITY;
 const [min,max]=bands[rarity];
 // Higher tiers widen all bonus rolls without increasing their rarity-based floors.
 const capOffset=tier>=4?200:tier>=2?100:0;
 return [min,max+capOffset];
}
/** Convert the immutable receipt's roll position to the effective range.
 * Applies identically to existing and newly minted tools at 0.1% precision. */
export function gatheringToolBonusBasisPoints(copy:Pick<CraftedGatheringTool,'itemId'|'rarity'|'bonus'>){
 const stored=gatheringToolStoredBonusRange(copy.itemId,copy.bonus.stat);
 const effective=gatheringToolBonusRange(copy.itemId,copy.bonus.stat,copy.rarity);
 if(!stored||!effective)return 0;
 const [rawMin,rawMax]=stored;
 const [min,max]=effective;
 const position=Math.max(0,Math.min(1,(copy.bonus.basisPoints-rawMin)/(rawMax-rawMin)));
 return Math.round((min+(max-min)*position)/10)*10;
}
/** Fixed percentage-point adjustment to each tool's authored base, regardless of tier. */
export const GATHERING_TOOL_RARITY_OFFSETS:Readonly<Record<ItemRarity,number>>={
 common:-.02,uncommon:-.01,rare:0,epic:.01,legendary:.02,mythic:.03,
};
export function gatheringToolQualityMultiplier(quality:number){
 const q=Number.isFinite(quality)?Math.max(0,Math.min(100,quality)):50;
 return 1+(q-50)*.002; // Q0=90%, Q50=100%, Q100=110%.
}
/** Quality adjusts the authored base; rarity adds fixed points afterwards. */
export function gatheringToolBaseReduction(base:number,roll?:Pick<CraftedGatheringTool,'rarity'|'quality'>){
 if(!roll)return base;
 return Math.max(0,base*gatheringToolQualityMultiplier(roll.quality)+(GATHERING_TOOL_RARITY_OFFSETS[roll.rarity]??0));
}
export function validateGatheringToolRoll(raw:unknown,itemId:string):CraftedGatheringTool|undefined{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return undefined;
 const row=raw as Partial<CraftedGatheringTool>,bonus=row.bonus;
 if(typeof row.id!=='string'||!row.id||row.itemId!==itemId||typeof row.ownerCharacterId!=='string'||!row.ownerCharacterId
  ||typeof row.quality!=='number'||!Number.isInteger(row.quality)||row.quality<0||row.quality>100
  ||!row.rarity||!(Object.prototype.hasOwnProperty.call(GATHERING_TOOL_RARITY_OFFSETS,row.rarity))
  ||typeof row.sourceReceiptKey!=='string'||!Number.isFinite(row.createdAtMs)
  ||!bonus||!['speed','rarity','xp'].includes(bonus.stat)||!Number.isInteger(bonus.basisPoints))return undefined;
 const range=gatheringToolStoredBonusRange(itemId,bonus.stat);
 if(!range)return undefined;
 const [min,max]=range;
 if(bonus.basisPoints<min||bonus.basisPoints>max||bonus.basisPoints%10!==0)return undefined;
 return row as CraftedGatheringTool;
}
/** Tool-only crafting odds, shared by authoritative minting and UI preview.
 * Regular equipment retains its independent Forge rarity table. */
export const GATHERING_TOOL_RARITY_CHANCES:Readonly<Record<ItemRarity,number>>={
 common:.59,uncommon:.23,rare:.10,
 epic:.04,legendary:.025,mythic:.015,
};
export function gatheringToolRarityFromRoll(sample:number):ItemRarity{
 const bands:readonly ItemRarity[]=['mythic','legendary','epic','rare','uncommon'];
 let limitBps=0;
 for(const rarity of bands){limitBps+=Math.round(GATHERING_TOOL_RARITY_CHANCES[rarity]*10000);if(sample<limitBps/10000)return rarity}
 return 'common';
}
export function mintGatheringTool(itemId:string,characterId:string,receiptKey:string,createdAtMs:number):CraftedGatheringTool{
 const seed='gathering-tool:v2:'+characterId+':'+itemId+':'+receiptKey;
 const draw=(part:string)=>deterministicCraftRarityRoll(seed+':'+part);
 const statSample=draw('stat');
 const stat:GatheringToolBonusStat=statSample<1/3?'speed':statSample<2/3?'rarity':'xp';
 const range=gatheringToolStoredBonusRange(itemId,stat);
 if(!range)throw new Error('Unknown gathering tool bonus range');
 const [min,max]=range;
 const rarity=gatheringToolRarityFromRoll(draw('rarity'));
 const quality=Math.min(100,Math.floor(draw('quality')*101));
 // Only XP rolls use a slight rarity/quality bias; speed receipts preserve
 // their original random roll position, mapped to the current rarity range.
 const scarcityScore:Readonly<Record<ItemRarity,number>>={common:0,uncommon:.2,rare:.4,epic:.6,legendary:.8,mythic:1};
 const sample=stat==='xp'?Math.min(.999999,draw('bonus')*.8+quality/100*.15+scarcityScore[rarity]*.05):draw('bonus');
 const steps=(max-min)/10;
 return {
  id:'gtool:'+characterId+':'+receiptKey,itemId,ownerCharacterId:characterId,
  rarity,quality,
  bonus:{stat,basisPoints:min+10*Math.floor(sample*(steps+1))},
  sourceReceiptKey:receiptKey,createdAtMs,
 };
}
/** `translate` receives the bare stat name, so the number stays in front in every language. */
export function gatheringToolBonusLabel(copy:CraftedGatheringTool,translate:(source:string)=>string=source=>source){
 const label=copy.bonus.stat==='speed'?'Gathering Speed':copy.bonus.stat==='rarity'?'Gathering Rarity Chance':
  (({mining:'Mining',woodcutting:'Woodcutting',fishing:'Fishing'} as const)[gatheringToolDef(copy.itemId)?.skillId as 'mining'|'woodcutting'|'fishing']??'Skill')+' XP';
 return '+'+(gatheringToolBonusBasisPoints(copy)/100).toFixed(1)+'% '+translate(label);
}
