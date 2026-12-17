/** Player-facing grouping only. Never feed these rows back into allocation,
 * capped effect receipts or combat: historical keys remain authoritative.
 * Convert the rating aliases using the same /1400 as combat projection. */
import {statTreeLabelV2,statTreeValueV2,type StatTreeEffectV2} from './stat-tree-concept-v2';

type DisplayInput=StatTreeEffectV2&{label?:string};
export type TreeDisplayRowV2={stat:string;amount:number;label:string;value:string; tone:'positive'|'negative'|'mixed'};
const aliases:Readonly<Record<string,string>>={
 hasteBps:'speedBps',evasionBps:'speedBps',evasionFlat:'speedBps',
 accuracyFlat:'accuracyBps',shieldStrengthBps:'abilityPowerBps',
 healingPowerBps:'abilityPowerBps',healingPowerFlat:'abilityPowerFlat',
};
export function treeDisplayStatV2(stat:string){return aliases[stat]??stat;}
export function treeDisplayGroupV2(stat:string){
 const key=treeDisplayStatV2(stat);
 switch(key){
  case 'maxHpFlat':case 'maxHpBps':return 'maxHpFlat';
  case 'defenseFlat':case 'defenseBps':return 'defenseFlat';
  case 'abilityPowerFlat':case 'abilityPowerBps':return 'abilityPowerBps';
  default:return key;
 }
}
export function treeDisplayLabelV2(stat:string,fallback?:string){
 const key=treeDisplayGroupV2(stat);
 if(key==='speedBps')return 'Speed';
 if(key==='abilityPowerBps')return 'Ability Power';
 const label=statTreeLabelV2(key);
 return label===key?(fallback??key):label;
}
export function treeDisplayTotalsV2(effects:readonly DisplayInput[]):TreeDisplayRowV2[]{
 const groups=new Map<string,{label:string;parts:Map<string,number>}>();
 for(const effect of effects){
  const key=treeDisplayStatV2(effect.stat),group=treeDisplayGroupV2(key);
  const amount=effect.stat==='accuracyFlat'||effect.stat==='evasionFlat'?effect.amount*10000/1400:effect.amount;
  const entry=groups.get(group)??{label:treeDisplayLabelV2(group,effect.label),parts:new Map<string,number>()};
  entry.parts.set(key,(entry.parts.get(key)??0)+amount);groups.set(group,entry);
 }
 const rows:TreeDisplayRowV2[]=[];
 for(const [stat,entry] of groups){
  const parts=[...entry.parts].filter(([,n])=>Math.abs(n)>1e-9)
   .sort(([a],[b])=>Number(a.endsWith('Bps'))-Number(b.endsWith('Bps')));
  if(!parts.length)continue;
  const positive=parts.some(([,n])=>n>0),negative=parts.some(([,n])=>n<0);
  // Flat and percentage effects use different units and must never be added.
  const tone=positive&&negative?'mixed':negative?'negative':'positive';
  rows.push({stat,label:entry.label,amount:tone==='mixed'?0:parts[0][1],tone,
   value:parts.map(([key,n])=>statTreeValueV2(key,n)).join(' / ')});
 }
 return rows.sort((a,b)=>a.label.localeCompare(b.label)||a.stat.localeCompare(b.stat));
}
/** Decode receipt units without merging keys. The raw record is consumed by
 * the existing runtime projection; display grouping never becomes authority. */
export function treeReceiptRawEffectsV2(effects:readonly {stat:string;value:number}[]){
 const record:Record<string,number>=Object.create(null);
 for(const effect of effects){
  if(Object.hasOwn(record,effect.stat)||!Number.isFinite(effect.value))throw Error('invalid_tree_receipt_effect');
  const raw=effect.stat.endsWith('Bps')?Math.round(effect.value*100):effect.value;
  if(!Number.isSafeInteger(raw))throw Error('invalid_tree_receipt_effect');
  record[effect.stat]=raw;
 }
 return record;
}
/** The receipt provides already capped percentages, not raw basis points. */
export function confirmedTreeDisplayTotalsV2(effects:readonly {stat:string;value:number;label:string}[]){
 return treeDisplayTotalsV2(effects.map(effect=>({stat:effect.stat,label:effect.label,
  amount:effect.stat.endsWith('Bps')?Math.round(effect.value*100):effect.value})));
}
