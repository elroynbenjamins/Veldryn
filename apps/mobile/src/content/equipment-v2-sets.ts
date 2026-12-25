import type {ClassId} from '../core/types';
import {LAUNCH_CATALOGUE_PIECES_V2} from './equipment-v2-launch-catalogue';
import {EQUIPMENT_V2_SETS} from './equipment-v2-catalog';
import {EQ2_RARE_SET_BONUS_MULTIPLIER,EQ2_DUNGEON_SET_BONUS_MULTIPLIER,eq2RuntimeSetId,isEq2RareSet,isEq2DungeonSet} from './equipment-v2-ids';
import catalog from './equipment_catalog_t1_t9_v33.json';
import {EQ2_PARTY_EVENT_SET_BONUS_MULTIPLIER,PARTY_EVENT_ARMOUR_TIERS,PARTY_EVENT_SETS,partyEventArmourId,partyEventSetCatalogueId} from './party-event-equipment';

/** Live static set bonuses for every Equipment 2.0 set.
 *
 * - The 15 sets authored in EQUIPMENT_V2_SETS keep their exact bonuses.
 * - T5 class sets recover the historical T5 set stats for their class and role: the 2pc/4pc
 *   stats as written, and the 6pc trigger reduced to the static stat it granted.
 * - Every other set is authored from role × tier: 2/4/6 pieces (plus a full-set step for 3- and
 *   5-piece sets), scaling from +1% at T1 to +6% at T5, matching the historical T5 magnitude.
 * - Rare sets of T1-T4 (isEq2RareSet) get 1.5x the bonus of an ordinary set of their tier and role.
 * Text uses the `+N% Stat` form the live set runtime parses; there are no proc effects.
 */

/** The simplified Combat 2.0 set stats. Retired labels (Power, Potency, Haste, Evasion, Tenacity) are folded in by `simplifyStats`. */
export type Eq2StatLabel='Max HP'|'Armor'|'Ward'|'Speed'|'Ability Power'|'Accuracy'|'Penetration'|'Crit Rate'|'Crit Damage';
export interface Eq2SetBonusTier{pieces:number;text:string}
export interface Eq2SetDef{
 id:string;catalogueSetId:string;name:string;tier:number;role:'tank'|'damage'|'support'|'all';classId?:ClassId;
 itemIds:string[];bonusTiers:Eq2SetBonusTier[];region:string;
}

/** Retired stats map onto the simplified set: Power, Potency and healing → Ability Power (ability damage, healing
 * and shields); Haste and Evasion → Speed (Speed also grants a little evasion); Tenacity → Armor. */
const AFFIX_LABEL:Record<string,Eq2StatLabel>={armor:'Armor',maxHp:'Max HP',ward:'Ward',critRate:'Crit Rate',critDamage:'Crit Damage',
 penetration:'Penetration',accuracy:'Accuracy',
 power:'Ability Power',abilityDamage:'Ability Power',healingPower:'Ability Power',potency:'Ability Power',
 haste:'Speed',evasion:'Speed',tenacity:'Armor'};
const RETIRED:Readonly<Record<string,Eq2StatLabel>>={power:'Ability Power',potency:'Ability Power',haste:'Speed',evasion:'Speed',tenacity:'Armor'};
/** Rewrites retired stat names in a bonus text ("+3% Potency" → "+3% Ability Power"). */
const simplifyStats=(text:string)=>text.replace(/(%\s+)(Power|Potency|Haste|Evasion|Tenacity)\b/gi,(_m,pre:string,stat:string)=>pre+RETIRED[stat.toLowerCase()]);
/** The stats an ordinary set of each role grants, smallest set size first. */
export const EQUIPMENT_SET_ROLE_STATS:Record<Eq2SetDef['role'],readonly [Eq2StatLabel,Eq2StatLabel,Eq2StatLabel]>={
 tank:['Armor','Max HP','Ward'],
 damage:['Accuracy','Ability Power','Crit Damage'],
 support:['Ability Power','Max HP','Speed'],
 all:['Max HP','Armor','Ability Power'],
};
/** 2pc magnitude per tier; 4pc matches it, 6pc and full-set steps are 1.5×. */
const TIER_PERCENT=[0,1,1.5,2.5,4,6];
/** Crit Rate and Crit Damage are worth more per point than flat-stat percentages. */
const STAT_WEIGHT:Partial<Record<Eq2StatLabel,number>>={'Crit Rate':.5,'Crit Damage':1.5};
const pct=(n:number)=>Math.max(.5,Math.round(n*10)/10);
const text=(percent:number,stat:Eq2StatLabel)=>`+${pct(percent*(STAT_WEIGHT[stat]??1))}% ${stat}`;

const classIdByName:Record<string,ClassId>={Ironwarden:'IRONWARDEN',Bastion:'BASTION',Dreadguard:'DREADGUARD',Dawnkeeper:'DAWNKEEPER',
 Wayfinder:'WAYFINDER',Ravager:'RAVAGER',Hexweaver:'HEXWEAVER','Knife Dancer':'KNIFE_DANCER',Stonecaller:'STONECALLER'};
const STAT_RE=/\+(\d+(?:\.\d+)?)%\s+(Max HP|Armor|Ward|Tenacity|Haste|Ability Power|Power|Accuracy|Penetration|Potency|Crit Rate|Crit Damage|Evasion)/i;
const canon=(label:string)=>(RETIRED[label.toLowerCase()]??Object.values(AFFIX_LABEL).find(v=>v.toLowerCase()===label.toLowerCase())??label) as Eq2StatLabel;
/** Historical T5 bonuses per class, in catalogue order (two sets per class). */
const HISTORICAL_T5=new Map<ClassId,{two:string;four:string;six:string}[]>();
for(const set of (catalog.sets as Array<Record<string,string|number>>).filter(s=>s.Tier==='T5')){
 const classId=classIdByName[String(set.Class)];if(!classId)continue;
 const six=STAT_RE.exec(String(set['6pc Bonus v33']));
 const list=HISTORICAL_T5.get(classId)??[];
 list.push({two:String(set['2pc Bonus v33']),four:String(set['4pc Bonus v33']),six:six?`+${six[1]}% ${canon(six[2])}`:''});
 HISTORICAL_T5.set(classId,list);
}
const ROLE_RANK:Record<Eq2SetDef['role'],number>={tank:0,support:0,damage:1,all:0};

function thresholds(count:number){
 const steps=[2,4,6].filter(n=>n<=count);
 if(count>2&&!steps.includes(count)&&count<6)steps.push(count);
 return steps;
}
function authoredTiers(setId:string,itemIds:readonly string[]):Eq2SetBonusTier[]|null{
 const authored=EQUIPMENT_V2_SETS.find(s=>s.id===setId);
 if(!authored||!authored.bonuses.length||authored.pieces.length!==itemIds.length||!authored.pieces.every(p=>itemIds.includes(p.id)))return null;
 return [...authored.bonuses].sort((a,b)=>a.pieces-b.pieces).map(b=>({pieces:b.pieces,text:`+${b.percent}% ${AFFIX_LABEL[b.affix]??'Max HP'}`}));
}
function historicalTiers(classId:ClassId|undefined,role:Eq2SetDef['role'],count:number):Eq2SetBonusTier[]|null{
 if(!classId)return null;
 const list=HISTORICAL_T5.get(classId);const row=list?.[Math.min(list.length-1,ROLE_RANK[role])];
 if(!row||!STAT_RE.test(row.two))return null;
 const texts=[row.two,row.four,row.six||row.four];
 return thresholds(count).map((pieces,i)=>({pieces,text:texts[Math.min(i,2)]}));
}
/** 2.0.2: distinguish protection and mobility sets without adding bonus slots. */
function generatedTiers(tier:number,role:Eq2SetDef['role'],count:number,rare=false,setId='',dungeon=false):Eq2SetBonusTier[]{
 const base=(TIER_PERCENT[tier]??1)*(rare?EQ2_RARE_SET_BONUS_MULTIPLIER:1)*(dungeon?EQ2_DUNGEON_SET_BONUS_MULTIPLIER:1),stats:readonly Eq2StatLabel[]=
  /^eq2_t[1-4]_rootshield$|^eq2_t5_winterroot$/.test(setId)?['Armor','Ward','Ability Power']:
  /^eq2_t[1-4]_quickstep$|^eq2_t5_whitefang$/.test(setId)?['Speed','Armor','Crit Damage']:
  /^eq2_t[1-4]_blackscript$|^eq2_t5_nightglass$/.test(setId)?['Ability Power','Armor','Crit Damage']:
  EQUIPMENT_SET_ROLE_STATS[role];
 return thresholds(count).map((pieces,i)=>({pieces,text:text(i===0?base:i===1?base:base*1.5,stats[Math.min(i,2)])}));
}

const grouped=new Map<string,{name:string;tier:number;role:Eq2SetDef['role'];classId?:ClassId;itemIds:string[]}>();
// The live catalogue, not the pinned design file: every row added after the pin (alternate
// weapons, shared off-hands, T2/T4 dungeon armaments) carries no setId, so only the T2/T4
// dungeon armour sets change what this groups.
for(const [id,name,tier,,role,classRestriction,setId,setName] of LAUNCH_CATALOGUE_PIECES_V2){
 // Party Event sets have authored flat bonuses and are added once, below.
 if(!setId||setId.startsWith('eq2_party_'))continue;
 const row=grouped.get(setId)??{name:setName??name,tier,role,...(classRestriction?{classId:classRestriction}:{}),itemIds:[]};
 row.itemIds.push(id);grouped.set(setId,row);
}

export const EQ2_SETS:Eq2SetDef[]=[...grouped].map(([catalogueSetId,row])=>({
 id:eq2RuntimeSetId(row.tier,catalogueSetId),catalogueSetId,name:row.name,tier:row.tier,role:row.role,
 ...(row.classId?{classId:row.classId}:{}),itemIds:row.itemIds,region:row.name.split(' ')[0],
 // Every source passes through simplifyStats, so no retired stat name reaches the runtime or the UI.
 bonusTiers:(authoredTiers(catalogueSetId,row.itemIds)
  ??(row.tier===5?historicalTiers(row.classId,row.role,row.itemIds.length):null)
  ??generatedTiers(row.tier,row.role,row.itemIds.length,isEq2RareSet(catalogueSetId),catalogueSetId,isEq2DungeonSet(catalogueSetId))).map(b=>({...b,text:simplifyStats(b.text)})),
}));
/** Party Event sets: one authored flat stat per threshold, at 1.5x an ordinary set of the tier.
 * The first threshold of a three-piece set and the only threshold of a two-piece set are equal;
 * completing a three-piece set pays 1.5x again, like the full-set step of any other set. */
for(const tier of PARTY_EVENT_ARMOUR_TIERS)for(const set of PARTY_EVENT_SETS){
 const base=(TIER_PERCENT[tier]??1)*EQ2_PARTY_EVENT_SET_BONUS_MULTIPLIER,catalogueSetId=partyEventSetCatalogueId(tier,set.key);
 EQ2_SETS.push({
  id:eq2RuntimeSetId(tier,catalogueSetId),catalogueSetId,name:set.name,tier,role:'all',
  itemIds:set.pieces.map(piece=>partyEventArmourId(tier,set.key,piece.slot)),region:'Party Event',
  bonusTiers:set.bonusStats.map((stat,i)=>({pieces:i+2,text:text(i===0?base:base*1.5,stat)})),
 });
}
const byCatalogueId=new Map(EQ2_SETS.map(set=>[set.catalogueSetId,set] as const));
export function eq2SetByCatalogueId(catalogueSetId:string){return byCatalogueId.get(catalogueSetId);}
