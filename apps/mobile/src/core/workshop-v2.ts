import {sharedOffhandCandidateById,sharedOffhandBaseStats} from '../content/equipment-v2-shared-offhand-contract';
import {sharedOffhandBonusConfig,equipmentBonusRange} from './equipment-bonus-rolls';
import type {ClassId,GameState,GearSlot} from './types';
import type {LaunchProfessionV2} from '../content/equipment-v2-launch-preview-types';
import {EQUIPMENT_V2_PIECES,EQUIPMENT_V2_CLASS_WEAPONS,EQUIPMENT_V2_CLASS_ALT_WEAPONS} from '../content/equipment-v2-catalog';
import {eq2SetByCatalogueId} from '../content/equipment-v2-sets';
import {EQ2_RARE_SET_MATERIAL,EQ2_RARE_SET_STAT_MULTIPLIER,eq2BlueprintKnowledgeId,eq2RareSetRecipe,eq2TierScaledRecipe,isEq2LivePiece,isEq2RareSet} from '../content/equipment-v2-ids';
import {
 EQUIPMENT_V2_AFFIX_RANGES,EQUIPMENT_V2_HP_PER_BUDGET_POINT,EQUIPMENT_V2_PROFILES,EQUIPMENT_V2_RARITIES,
 EQUIPMENT_V2_T1_SLOT_BUDGET,EQUIPMENT_V2_TIER_BUDGET_FACTOR,equipmentV2QualityMultiplier,
 type EquipmentV2Affix,type EquipmentV2BaseStats,type EquipmentV2Profile,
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
export const WORKSHOP_AFFIX_LABELS_V2:Readonly<Record<EquipmentV2Affix,string>>={armor:'Armor',maxHp:'Max HP',ward:'Ward',tenacity:'Tenacity',critRate:'Crit Rate',critDamage:'Crit Damage',haste:'Haste',penetration:'Penetration',accuracy:'Accuracy',potency:'Potency',abilityDamage:'Ability Damage',healingPower:'Healing Power'};
/** Mirrors the server role pools (equipment-crafting-v2-rolls ROLE_WEIGHTS), names only. */
const ROLE_AFFIXES:Readonly<Record<'tank'|'damage'|'support',readonly EquipmentV2Affix[]>>={
 tank:['armor','maxHp','ward','tenacity'],
 damage:['critRate','critDamage','haste','penetration','abilityDamage','accuracy'],
 support:['potency','healingPower','ward','haste','maxHp'],
};
const ROLE_PROFILE_ORDER:Readonly<Record<WorkshopPieceV2['role'],readonly EquipmentV2Profile[]>>={
 tank:['defense_health','defense','health','attack_defense'],
 damage:['attack','attack_health','attack_defense'],
 support:['health','attack_health','defense_health'],
 all:['attack_defense','defense_health','attack_health','attack','defense','health'],
};
const REGION_RE=/^(\S+)\s/;

// Class weapons are separate from the armour/set catalogue. Register both the primary
// and alternate archetypes explicitly so the Workshop never guesses their profile from role.
const catalogueProfiles=new Map([
 ...EQUIPMENT_V2_PIECES.map(p=>[p.id,p.profile] as const),
 ...EQUIPMENT_V2_CLASS_WEAPONS.flatMap(p=>([1,2,3,4,5] as const).map(tier=>[
  'EQ2_WEAPON_T'+tier+'_'+p.classId,p.profile,
 ] as const)),
 ...EQUIPMENT_V2_CLASS_ALT_WEAPONS.flatMap(p=>([1,2,3,4,5] as const).map(tier=>[
  'EQ2_ALT_WEAPON_T'+tier+'_'+p.classId,p.profile,
 ] as const)),
]);
const catalogueWeaponHands=new Map([
 ...EQUIPMENT_V2_CLASS_WEAPONS.flatMap(p=>([1,2,3,4,5] as const).map(tier=>[
  'EQ2_WEAPON_T'+tier+'_'+p.classId,p.hands,
 ] as const)),
 ...EQUIPMENT_V2_CLASS_ALT_WEAPONS.flatMap(p=>([1,2,3,4,5] as const).map(tier=>[
  'EQ2_ALT_WEAPON_T'+tier+'_'+p.classId,p.hands,
 ] as const)),
]);
export function workshopProfileV2(piece:Pick<LaunchPreviewPieceV2,'id'|'slot'|'role'>):EquipmentV2Profile{
 const shared=sharedOffhandCandidateById(piece.id);if(shared)return shared.profile;
 const allowed=EQUIPMENT_V2_PROFILES[piece.slot],known=catalogueProfiles.get(piece.id);
 if(known&&allowed.includes(known))return known;
 return ROLE_PROFILE_ORDER[piece.role].find(p=>allowed.includes(p))??allowed[0];
}

type Catalogue={craft:readonly WorkshopPieceV2[];drops:readonly WorkshopPieceV2[];byId:ReadonlyMap<string,WorkshopPieceV2>;codex:Map<string,ReturnType<typeof buildCodex>>};
const catalogues=new Map<string,Catalogue>();
function catalogue(classId:ClassId|undefined,allClasses=false):Catalogue{
 const key=(classId??'')+(allClasses?':all':''),hit=catalogues.get(key);
 if(hit)return hit;
 const load=(acquisition:'craft'|'dungeon')=>launchPreviewItemsV2({...defaultLaunchPreviewFiltersV2,classScope:allClasses?'all':'compatible',acquisition},classId).filter(isEq2LivePiece).map(p=>{
  const rare=isEq2RareSet(p.setId);
  const recipe=rare&&p.recipe?eq2RareSetRecipe(p.tier,p.recipe):p.recipe;
  return {...p,profile:workshopProfileV2(p),rare,recipe:recipe&&sharedOffhandCandidateById(p.id)?eq2TierScaledRecipe(p.tier,recipe):recipe};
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
const SLOT_ORDER:readonly GearSlot[]=['helmet','chest','legs','gloves','boots','cape','weapon','offhand','amulet','ring'];
const bySlotThenName=(a:WorkshopPieceV2,b:WorkshopPieceV2)=>SLOT_ORDER.indexOf(a.slot)-SLOT_ORDER.indexOf(b.slot)||a.name.localeCompare(b.name);

export function workshopSetV2(setId:string,classId?:ClassId,allClasses=false){
 const tier=catalogue(classId,allClasses).craft.find(p=>p.setId===setId)?.tier;
 if(!tier)return undefined;
 const c=workshopCodexV2(tier,'all',classId,allClasses);
 return [...c.sets,...c.rare].find(s=>s.id===setId);
}
export function workshopPieceV2(pieceId:string,classId?:ClassId,allClasses=false){return catalogue(classId,allClasses).byId.get(pieceId);}

/** Common base roll at the given quality. */
export function workshopStatsV2(piece:Pick<WorkshopPieceV2,'id'|'tier'|'slot'|'profile'>&{rare?:boolean},quality:number):EquipmentV2BaseStats{
 const shared=sharedOffhandCandidateById(piece.id);if(shared)return sharedOffhandBaseStats(shared.tier,shared.profile,quality);
 const hands=piece.slot==='weapon'?catalogueWeaponHands.get(piece.id):undefined;
 const handBudget=hands&&hands!=='one'
  ?(EQUIPMENT_V2_T1_SLOT_BUDGET.weapon+EQUIPMENT_V2_T1_SLOT_BUDGET.offhand)
   /EQUIPMENT_V2_T1_SLOT_BUDGET.weapon:1;
 const total=EQUIPMENT_V2_T1_SLOT_BUDGET[piece.slot]*piece.tier*EQUIPMENT_V2_TIER_BUDGET_FACTOR
  *equipmentV2QualityMultiplier(quality)*(piece.rare?EQ2_RARE_SET_STAT_MULTIPLIER:1)*handBudget;
 const p=piece.profile,split=p==='attack'?[1,0,0]:p==='defense'?[0,1,0]:p==='health'?[0,0,1]:p==='attack_defense'?[.6,.4,0]:p==='attack_health'?[.6,0,.4]:[0,2/3,1/3];
 return {attack:total*split[0],defense:total*split[1],hp:total*split[2]*EQUIPMENT_V2_HP_PER_BUDGET_POINT};
}
/** Display name of the rare hunt drop a rare set of this tier needs, if the tier has rare sets. */
export function workshopRareMaterialV2(tier:number){const m=EQ2_RARE_SET_MATERIAL[tier];return m?{...m,name:readable(m.itemId)}:null;}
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
  classId:state.character?.classId,have:(id:string)=>counts.get(id)??0,owns:(id:string)=>owned.has(id),knows:(knowledgeId:string)=>known.has(knowledgeId)};
}
export type WorkshopPlayerV2=ReturnType<typeof workshopPlayerV2>;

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

/** Roll-pool stats under the simplified Combat 2.0 names. Stats that now mean the same thing share one row
 * (Potency, Healing Power and Ability Damage → Ability Power; Haste → Speed); Tenacity has no simplified stat and is hidden. */
const SIMPLIFIED_AFFIX_LABEL_V2:Readonly<Record<EquipmentV2Affix,string|null>>={armor:'Armor',maxHp:'Max HP',ward:'Ward',tenacity:null,
 critRate:'Crit Rate',critDamage:'Crit Damage',haste:'Speed',penetration:'Penetration',accuracy:'Accuracy',
 potency:'Ability Power',abilityDamage:'Ability Power',healingPower:'Ability Power'};
export function workshopBonusStatsV2(piece:WorkshopPieceV2){
 const shared=sharedOffhandBonusConfig(piece.id,'common');
 if(shared)return shared.pool.flatMap(affix=>{
  const label=SIMPLIFIED_AFFIX_LABEL_V2[affix as EquipmentV2Affix],range=equipmentBonusRange(shared.tier,affix,'offhand','common',8);
  return label&&range?[{affix:affix as EquipmentV2Affix,label:label+(affix===shared.preferred?' (Guaranteed)':''),range:'+'+fmt1(range[0]/100)+'–'+fmt1(range[1]/100)+'%'}]:[];
 });
 const role=piece.role==='all'?'damage':piece.role,common=EQUIPMENT_V2_RARITIES[0].rollBand;
 const rows=new Map<string,{affix:EquipmentV2Affix;label:string;lo:number;hi:number}>();
 for(const affix of ROLE_AFFIXES[role]){
  const label=SIMPLIFIED_AFFIX_LABEL_V2[affix];if(!label)continue;
  const base=EQUIPMENT_V2_AFFIX_RANGES[affix][Math.min(piece.tier,4)-1],scale=piece.tier===5?1.2:1;
  const lo=base[0]*scale,w=(base[1]-base[0])*scale,min=lo+w*common[0],max=lo+w*common[1],row=rows.get(label);
  rows.set(label,row?{...row,lo:Math.min(row.lo,min),hi:Math.max(row.hi,max)}:{affix,label,lo:min,hi:max});
 }
 return [...rows.values()].map(r=>({affix:r.affix,label:r.label,range:'+'+fmt1(r.lo)+'–'+fmt1(r.hi)+'%'}));
}

/** P(quality ≥ q) for Q = floor(u^1.25 × 101), capped at 100. */
export function workshopQualityChanceV2(q:number){return q<=0?1:q>100?0:1-Math.pow(q/101,.8);}
export function workshopOddsV2(){
 return {rarities:EQUIPMENT_V2_RARITIES.map(r=>({rarity:r.rarity,chance:r.chance})),
  rareOrBetter:EQUIPMENT_V2_RARITIES.filter(r=>!['common','uncommon'].includes(r.rarity)).reduce((n,r)=>n+r.chance,0),
  goodOrBetter:workshopQualityChanceV2(75)};
}

export const workshopPercentV2=(x:number)=>x>=.995?'99%+':x>=.1?Math.round(x*100)+'%':(Math.round(x*1000)/10)+'%';
export const workshopDurationV2=(seconds:number)=>{const h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=Math.round(seconds%60);return h?h+'h '+m+'m':m?m+'m'+(s?' '+s+'s':''):s+'s';};
function sourceLabel(src:string|undefined){if(!src)return 'Gathered or bought';if(src==='smithing'||src==='tailoring'||src==='alchemy'||src==='woodcutting')return src==='woodcutting'?'Woodcutting':'Made by '+cap(src);return /gather/.test(src)?'Gathered':cap(src);}
const cap=(s:string)=>s[0].toUpperCase()+s.slice(1);
const fmt1=(n:number)=>String(Math.round(n*10)/10);
const readable=(id:string)=>id.replace(/^EQ2_/,'').toLowerCase().split('_').map(cap).join(' ');
