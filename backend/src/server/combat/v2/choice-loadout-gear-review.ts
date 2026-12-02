/** Review-only equipment picker. Trusted inventory and display receipts must
 * come from the same locked context. No mint, transfer, stat calculation or CP. */
import {GEAR_SLOTS_V2,validateBuildV2,type BuildSelectionV2,type GearSlotV2} from './build-contract';
import type {ChoiceLoadoutContextV2} from './choice-loadout-review';
export type LoadoutGearV2=BuildSelectionV2['equipment'];
export type GearDisplayRowV2={key:string;label:string;value:number;unit:'flat'|'percent'|'percentage_points'};
export type GearDisplayV2={instanceId:string;label:string;rarity:string;quality:number;hands?:'one'|'two'|'dual';primary:readonly GearDisplayRowV2[];bonus:readonly GearDisplayRowV2[];innate:readonly GearDisplayRowV2[]};
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v);
export function parseLoadoutGearV2(v:unknown):LoadoutGearV2|null{
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.getPrototypeOf(v)!==Object.prototype||Object.keys(v).length>GEAR_SLOTS_V2.length)return null;
 const out:LoadoutGearV2={};
 for(const [slot,value] of Object.entries(v)){if(!(GEAR_SLOTS_V2 as readonly string[]).includes(slot)||!id(value))return null;out[slot as GearSlotV2]=value;}
 return new Set(Object.values(out)).size===Object.keys(out).length?out:null;
}
/** Offhand compatibility must come from trusted item metadata, not class guesses. */
export function checkLoadoutGearHandsV2(gear:LoadoutGearV2,ctx:ChoiceLoadoutContextV2){
 if(!gear.offhand)return true;
 return !!gear.weapon&&ctx.gearDisplayById?.[gear.weapon]?.instanceId===gear.weapon&&ctx.gearDisplayById[gear.weapon].hands==='one';
}
export function projectLoadoutGearOptionsV2(ctx:ChoiceLoadoutContextV2){
 // Use the existing authoritative item validator, not a second role/level policy.
 const bare:BuildSelectionV2={specializationId:ctx.verified.level>=10?Object.values(ctx.catalog.specializationsById).find(s=>s.classId===ctx.verified.classId)?.id??null:null,equipment:{},activeSkills:[],talentRanks:{},signaturePassiveIds:[],capstoneId:null};
 return [...ctx.verified.ownedInstanceIds].flatMap(instanceId=>{
  const item=ctx.catalog.itemsByInstanceId[instanceId];
  if(!item||item.instanceId!==instanceId||!GEAR_SLOTS_V2.includes(item.slot))return [];
  const eligible=validateBuildV2(ctx.verified,{...bare,equipment:{[item.slot]:instanceId}},ctx.catalog).valid;
  const d=ctx.gearDisplayById?.[instanceId];
  const rows=(r:readonly GearDisplayRowV2[])=>r.filter(x=>id(x.key)&&typeof x.label==='string'&&Number.isFinite(x.value)&&['flat','percent','percentage_points'].includes(x.unit)).map(({key,label,value,unit})=>({key,label,value,unit}));
  const display=d&&d.instanceId===instanceId&&typeof d.label==='string'&&typeof d.rarity==='string'&&Number.isFinite(d.quality)&&d.quality>=0&&d.quality<=100?{label:d.label,rarity:d.rarity,quality:d.quality,hands:d.hands==='one'||d.hands==='two'||d.hands==='dual'?d.hands:null,primary:rows(d.primary),bonus:rows(d.bonus),innate:rows(d.innate)}:null;
  return [{instanceId,slot:item.slot,tier:item.tier??null,requiredLevel:item.requiredLevel??null,eligible,display}];
 }).sort((a,b)=>a.slot.localeCompare(b.slot)||(a.display?.label??'').localeCompare(b.display?.label??'')||a.instanceId.localeCompare(b.instanceId));
}
