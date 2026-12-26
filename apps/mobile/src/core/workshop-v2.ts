import {recipeDef} from '../content/skills';
import {gemStorageQuantity} from './gem-pouch';
import {sharedOffhandBonusConfig,equipmentBonusRange,equipmentBonusConfig,equipmentBonusMintVersion} from './equipment-bonus-rolls';
import {EQ2_RARITY_ROLLS,forgeOdds} from './crafted-gear-rarity';
import {weaponBonusConfig,weaponBonusRange,WEAPON_BONUS_ROLL_VERSION,WEAPON_BONUS_LABELS,type WeaponBonusStat} from './weapon-bonus-rolls';
import {equipmentClassCompatible} from './equipment-class-compatibility';
import type {ClassId,GameState,GearSlot} from './types';
import type {LaunchProfessionV2} from '../content/equipment-v2-launch-preview-types';
import {workshopProfileV2,workshopStatsV2} from './equipment-v2-base-stats';
export {workshopProfileV2,workshopStatsV2} from './equipment-v2-base-stats';
import {itemDef} from '../content/items';
import {eq2SetByCatalogueId} from '../content/equipment-v2-sets';
import {EQ2_RARE_SET_MATERIAL,eq2BlueprintKnowledgeId,eq2RareSetRecipe,isEq2LivePiece,isEq2RareSet} from '../content/equipment-v2-ids';
import {
 EQUIPMENT_V2_RARITIES,
 equipmentV2QualityMultiplier,type EquipmentV2Affix,type EquipmentV2BaseStats,type EquipmentV2Profile,
} from './equipment-crafting-v2-foundation';
import {defaultLaunchPreviewFiltersV2,launchMaterialV2,launchPreviewItemsV2,type LaunchPreviewPieceV2} from './equipment-launch-preview-v2';

/** Workshop 2.0 presentation model (Codex → Set → Piece) over the live 2.0 catalogue.
 * Pure view model: crafting itself goes through the Forge (`craft` command), which uses the same
 * recipes, the 2.0 rarity table and the set bonuses shown here. Stats are the Common base roll.
 */
export type WorkshopProfessionV2=LaunchProfessionV2|'all';
export type WorkshopTabV2='sets'|'rare'|'weapons'|'drops';
/** `rare` marks a piece of a T1-T4 rare set: its stats and recipe already include the rare-set rules. */
export type WorkshopPieceV2=LaunchPreviewPieceV2&{profile:EquipmentV2Profile;rare:boolean};
export type WorkshopSetBonusV2={pieces:number;label:string};
export type WorkshopSetV2={id:string;name:string;shortName:string;tier:number;role:WorkshopPieceV2['role'];profession:LaunchProfessionV2;
 professionLevel:number;wearLevel:number|null;rareBlueprint:boolean;rare:boolean;pieces:readonly WorkshopPieceV2[];bonuses:readonly WorkshopSetBonusV2[]|null};

export const WORKSHOP_QUALITY_PRESETS_V2=[{quality:42,label:'Typical'},{quality:75,label:'Good'},{quality:100,label:'Max'}] as const;
export const WORKSHOP_SLOT_LABELS_V2:Readonly<Record<GearSlot,string>>={helmet:'Helmet',chest:'Chest',gloves:'Gloves',legs:'Legs',boots:'Boots',weapon:'Weapon',offhand:'Off-hand',cape:'Cape',amulet:'Amulet',ring:'Ring'};
export const WORKSHOP_AFFIX_LABELS_V2:Readonly<Record<EquipmentV2Affix,string>>={armor:'Armor',maxHp:'Max HP',ward:'Ward',critRate:'Crit Rate',critDamage:'Crit Damage',haste:'Speed',penetration:'Penetration',accuracy:'Accuracy',abilityDamage:'Ability Power'};
const REGION_RE=/^(\S+)\s/;


type Catalogue={craft:readonly WorkshopPieceV2[];drops:readonly WorkshopPieceV2[];byId:ReadonlyMap<string,WorkshopPieceV2>;codex:Map<string,ReturnType<typeof buildCodex>>};
const catalogues=new Map<string,Catalogue>();
function catalogue(classId:ClassId|undefined,allClasses=false):Catalogue{
 const key=(classId??'')+(allClasses?':all':''),hit=catalogues.get(key);
 if(hit)return hit;
 const load=(acquisition:'craft'|'dungeon')=>launchPreviewItemsV2({...defaultLaunchPreviewFiltersV2,classScope:allClasses?'all':'compatible',acquisition},classId).filter(isEq2LivePiece).map(p=>{
  const rare=isEq2RareSet(p.setId);
  const recipe=rare&&p.recipe?eq2RareSetRecipe(p.tier,p.recipe):p.recipe;
  // Show the inputs the craft actually charges (tier scale, reagent demand, starter discounts).
  const charged=recipeDef('CRAFT_'+p.id);
  return {...p,profile:workshopProfileV2(p),rare,recipe:recipe&&charged?{...recipe,professionLevel:charged.level,gold:charged.gold,xp:charged.xp,seconds:charged.seconds,blueprintId:charged.knowledgeItemId??null,inputs:charged.inputs}:recipe};
 });
 const craft=load('craft'),drops=load('dungeon');
 const made:Catalogue={craft,drops,byId:new Map([...craft,...drops].map(p=>[p.id,p] as const)),codex:new Map()};
 catalogues.set(key,made);
 return made;
}
const craftable=(classId:ClassId|undefined,allClasses=false)=>catalogue(classId,allClasses).craft;

export function workshopTiersV2(classId?:ClassId){
 const pieces=craftable(classId);
 return [1,2,3,4,5].map(tier=>{
  const counts=new Map<string,number>();
  for(const p of pieces)if(p.tier===tier&&p.setName){const r=REGION_RE.exec(p.setName)?.[1];if(r)counts.set(r,(counts.get(r)??0)+1);}
  const region=[...counts].sort((a,b)=>b[1]-a[1])[0]?.[0]??'Tier '+tier;
  const inTier=pieces.filter(p=>p.tier===tier);
  const levels=inTier.map(p=>p.recipe?.professionLevel??0),wear=inTier.map(p=>p.wearLevel??0);
  return {tier,region,professionLevel:levels.length?Math.min(...levels):0,wearLevel:wear.length?Math.min(...wear):0};
 });
}

/** Live static set bonuses (content/equipment-v2-sets): the same text the set runtime applies. */
function setBonuses(setId:string,_pieceIds:readonly string[]):WorkshopSetBonusV2[]|null{
 const set=eq2SetByCatalogueId(setId);
 return set?.bonusTiers.length?set.bonusTiers.map(b=>({pieces:b.pieces,label:b.text})):null;
}

export function workshopCodexV2(tier:number,profession:WorkshopProfessionV2,classId?:ClassId,allClasses=false){
 const cat=catalogue(classId,allClasses),key=tier+':'+profession,hit=cat.codex.get(key);
 if(hit)return hit;
 const made=buildCodex(tier,profession,classId,allClasses);
 cat.codex.set(key,made);
 return made;
}
function buildCodex(tier:number,profession:WorkshopProfessionV2,classId?:ClassId,allClasses=false){
 const pieces=craftable(classId,allClasses).filter(p=>p.tier===tier&&(profession==='all'||p.recipe?.profession===profession));
 const groups=new Map<string,WorkshopPieceV2[]>();
 for(const p of pieces)if(p.setId)groups.set(p.setId,[...(groups.get(p.setId)??[]),p]);
 const region=workshopTiersV2(classId).find(t=>t.tier===tier)?.region;
 const sets:WorkshopSetV2[]=[...groups].map(([id,ps])=>{
  const first=ps[0],name=first.setName??id;
  return {id,name,shortName:region&&name.startsWith(region+' ')?name.slice(region.length+1):name,tier,role:first.role,profession:first.recipe!.profession,
   professionLevel:Math.max(...ps.map(p=>p.recipe?.professionLevel??0)),wearLevel:first.wearLevel,rareBlueprint:ps.some(p=>!!p.recipe?.blueprintId),rare:isEq2RareSet(id),
   pieces:[...ps].sort((a,b)=>SLOT_ORDER.indexOf(a.slot)-SLOT_ORDER.indexOf(b.slot)),bonuses:setBonuses(id,ps.map(p=>p.id))};
 });
 const weapons=[...pieces.filter(p=>!p.setId)].sort(bySlotThenName);
 const drops=profession==='all'?[...catalogue(classId).drops.filter(p=>p.tier===tier)].sort(bySlotThenName):[];
 return {sets:sets.filter(s=>!s.rareBlueprint),rare:sets.filter(s=>s.rareBlueprint),weapons,drops};
}
export const SLOT_ORDER:readonly GearSlot[]=['helmet','chest','legs','gloves','boots','cape','weapon','offhand','amulet','ring'];
const bySlotThenName=(a:WorkshopPieceV2,b:WorkshopPieceV2)=>SLOT_ORDER.indexOf(a.slot)-SLOT_ORDER.indexOf(b.slot)||a.name.localeCompare(b.name);

export function workshopSetV2(setId:string,classId?:ClassId,allClasses=false){
 const tier=catalogue(classId,allClasses).craft.find(p=>p.setId===setId)?.tier;
 if(!tier)return undefined;
 const c=workshopCodexV2(tier,'all',classId,allClasses);
 return [...c.sets,...c.rare].find(s=>s.id===setId);
}
export function workshopPieceV2(pieceId:string,classId?:ClassId,allClasses=false){return catalogue(classId,allClasses).byId.get(pieceId);}

/** The Codex narrowed to one gear slot: sets that include it, and the loose weapons and drops of that slot. */
export function workshopSlotCodexV2(codex:ReturnType<typeof workshopCodexV2>,slot:GearSlot|undefined){
 if(!slot)return codex;
 const has=(set:WorkshopSetV2)=>set.pieces.some(p=>p.slot===slot),is=(p:WorkshopPieceV2)=>p.slot===slot;
 return {sets:codex.sets.filter(has),rare:codex.rare.filter(has),weapons:codex.weapons.filter(is),drops:codex.drops.filter(is)};
}

/** With a slot picked the Codex lists the pieces themselves: that slot's set pieces and loose gear to craft,
 * blueprint pieces last, then the slot's dungeon drops. */
export function workshopSlotPiecesV2(codex:ReturnType<typeof workshopCodexV2>,slot:GearSlot){
 const pieces=[...[...codex.sets,...codex.rare].flatMap(set=>set.pieces),...codex.weapons].filter(p=>p.slot===slot);
 return [...pieces.sort((a,b)=>Number(!!a.recipe?.blueprintId)-Number(!!b.recipe?.blueprintId)||a.name.localeCompare(b.name)),...codex.drops.filter(p=>p.slot===slot)];
}

/** Display name of the rare hunt drop a rare set of this tier needs, if the tier has rare sets. */
export function workshopRareMaterialV2(tier:number){const m=EQ2_RARE_SET_MATERIAL[tier];return m?{...m,name:readable(m.itemId)}:null;}
/** What a Common craft of this quality really carries: the live item's own base stats, which the
 * catalogue rounds to whole numbers, times quality. The unrounded budget (workshopStatsV2) reads up
 * to 12% off on low-tier pieces, so it only stands in for a piece without a live item. */
export function workshopCraftStatsV2(piece:WorkshopPieceV2,quality:number):EquipmentV2BaseStats{
 try{
  const item=itemDef(piece.id),m=equipmentV2QualityMultiplier(quality);
  return {attack:(item.attack??0)*m,defense:(item.defense??0)*m,hp:(item.hp??0)*m};
 }catch{return workshopStatsV2(piece,quality);}
}
export function workshopSumStatsV2(list:readonly EquipmentV2BaseStats[]):EquipmentV2BaseStats{
 return list.reduce((a,b)=>({attack:a.attack+b.attack,defense:a.defense+b.defense,hp:a.hp+b.hp}),{attack:0,defense:0,hp:0});
}

export function workshopPlayerV2(state:GameState){
 const level=(id:'smithing'|'tailoring')=>state.skills.find(s=>s.skillId===id)?.level??1;
 const counts=new Map<string,number>();
 for(const stack of [...state.inventory.stacks,...state.bank.stacks])counts.set(stack.itemId,(counts.get(stack.itemId)??0)+stack.quantity);
 const owned=new Set<string>([...counts.keys(),...Object.values(state.character?.equipment??{}).filter((id):id is string=>!!id)]);
 const known=new Set(state.account?.unlockedKnowledgeIds??[]);
 return {characterLevel:state.character?.level??1,gold:state.character?.gold??0,smithing:level('smithing'),tailoring:level('tailoring'),
  classId:state.character?.classId,have:(id:string)=>gemStorageQuantity(state,id),owns:(id:string)=>owned.has(id),knows:(knowledgeId:string)=>known.has(knowledgeId)};
}
export type WorkshopPlayerV2=ReturnType<typeof workshopPlayerV2>;

/** Why the current character cannot wear this gear: its class can never, or its level cannot yet. */
export function workshopWearBlockV2(gear:{classRestriction?:ClassId|null;classRestrictions?:readonly ClassId[]|null;wearLevel:number|null},player:WorkshopPlayerV2):'class'|'level'|null{
 if(!equipmentClassCompatible(gear,player.classId))return 'class';
 return gear.wearLevel&&player.characterLevel<gear.wearLevel?'level':null;
}

export function workshopRecipeV2(piece:WorkshopPieceV2,player:WorkshopPlayerV2){
 const r=piece.recipe;
 if(!r)return null;
 const inputs=r.inputs.map(({itemId,quantity})=>{
  const m=launchMaterialV2(itemId),have=player.have(itemId),missing=Math.max(0,quantity-have);
  const parts=(m?.[8]??[]).map(([id,q])=>({itemId:id,name:launchMaterialV2(id)?.[1]??readable(id),perOutput:q/(m?.[7]||1),have:player.have(id)}));
  const rareDrop=piece.rare&&itemId===EQ2_RARE_SET_MATERIAL[piece.tier]?.itemId;
  return {itemId,name:m?.[1]??readable(itemId),need:quantity,have,missing,source:rareDrop?'Rare hunt drop':sourceLabel(m?.[4]),region:m?.[2]??null,parts};
 });
 const missing=inputs.reduce((n,i)=>n+i.missing,0);
 const profLevel=r.profession==='smithing'?player.smithing:player.tailoring;
 const blockers:string[]=[];
 if(profLevel<r.professionLevel)blockers.push('Needs '+cap(r.profession)+' Lv '+r.professionLevel+' (you are Lv '+profLevel+')');
 const blueprintKnown=!r.blueprintId||player.knows(eq2BlueprintKnowledgeId(r.blueprintId)),blueprintOwned=!!r.blueprintId&&player.have(r.blueprintId)>0;
 if(!blueprintKnown&&!blueprintOwned)blockers.push('Needs the set blueprint (a rare Frostmarch hunt drop)');
 const short=inputs.filter(i=>i.missing);
 if(short.length)blockers.push(short.length===1?'Need '+short[0].missing+' more '+short[0].name:'Missing '+short.length+' materials');
 if(player.gold<r.gold)blockers.push('Not enough gold');
 return {...r,inputs,missing,profLevel,blockers,blueprintKnown,blueprintOwned,
  wearNote:piece.wearLevel&&player.characterLevel<piece.wearLevel?'Wear from Lv '+piece.wearLevel+' (you are Lv '+player.characterLevel+')':null};
}

/** Exact current Common mint pool and range; historical inspection uses receipt versions. */
export function workshopBonusStatsV2(piece:WorkshopPieceV2){
 const shared=sharedOffhandBonusConfig(piece.id,'common');
 const version=equipmentBonusMintVersion(piece.id);
 const weapon=piece.slot==='weapon'?weaponBonusConfig(piece.id,'common'):undefined;
 const equipment=piece.slot!=='weapon'?equipmentBonusConfig(piece.id,'common',version):undefined;
 const pool=weapon?.pool??equipment?.pool??[];
 const label=(stat:WeaponBonusStat)=>shared
  ?stat==='haste'?'Speed':stat==='abilityDamage'?'Ability Power':stat==='armor'?'Defense':WEAPON_BONUS_LABELS[stat]
  :stat==='armor'?'Defense':WEAPON_BONUS_LABELS[stat];
 return pool.flatMap(stat=>{
  const range=weapon?weaponBonusRange(weapon.tier,stat,WEAPON_BONUS_ROLL_VERSION,'common')
   :equipment?equipmentBonusRange(equipment.tier,stat,equipment.slot,'common',version):undefined;
  return range?[{affix:stat,label:label(stat)+(stat===shared?.preferred?' (Guaranteed)':''),range:'+'+fmt1(range[0]/100)+'–'+fmt1(range[1]/100)+'%'}]:[];
 });
}

/** P(quality ≥ q) for Q = floor(u^1.25 × 101), capped at 100. */
export function workshopQualityChanceV2(q:number){return q<=0?1:q>100?0:1-Math.pow(q/101,.8);}
/** Rarity chances of a Workshop craft at the crafter's Forge rarity bonus, from the table the Forge mints with. */
export function workshopOddsV2(forgeRarityBonusPercent=0){
 const odds=forgeOdds(forgeRarityBonusPercent,EQ2_RARITY_ROLLS);
 const rarities=EQUIPMENT_V2_RARITIES.map(r=>({rarity:r.rarity,chance:odds.find(o=>o.rarity===r.rarity)!.chance}));
 return {rarities,
  rareOrBetter:rarities.filter(r=>!['common','uncommon'].includes(r.rarity)).reduce((n,r)=>n+r.chance,0),
  goodOrBetter:workshopQualityChanceV2(75)};
}

export const workshopPercentV2=(x:number)=>x>=.995?'99%+':x>=.1?Math.round(x*100)+'%':(Math.round(x*1000)/10)+'%';
export const workshopDurationV2=(seconds:number)=>{const h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=Math.round(seconds%60);return h?h+'h '+m+'m':m?m+'m'+(s?' '+s+'s':''):s+'s';};
function sourceLabel(src:string|undefined){if(!src)return 'Gathered or bought';if(src==='smithing'||src==='tailoring'||src==='alchemy'||src==='woodcutting')return src==='woodcutting'?'Woodcutting':'Made by '+cap(src);return /gather/.test(src)?'Gathered':cap(src);}
const cap=(s:string)=>s[0].toUpperCase()+s.slice(1);
const fmt1=(n:number)=>String(Math.round(n*10)/10);
const readable=(id:string)=>id.replace(/^EQ2_/,'').toLowerCase().split('_').map(cap).join(' ');
