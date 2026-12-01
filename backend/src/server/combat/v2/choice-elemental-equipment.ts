/** Private 2.0 candidate equipment effects. Existing affix count is shared.
 * A stored roll is supplied by the trusted item reader, never player JSON.
 * No minting, RNG, reroll, custody verification or production registration. */
import type {GearSlotV2} from './build-contract';
import type {StoredEquipmentInstanceV2,EquipmentBaseDefinitionV2} from './equipment-base-stats';
// Only the already verified ordinary roll count/identity is read here.
// Do not pull the Node-only Forge mint/transaction implementation through
// the shared combat engine's mobile TypeScript dependency graph.
interface ElementalOrdinaryAffixBudgetV2 {
 readonly instanceId:string;readonly tier:string;readonly rarity:string;
 readonly quality:number;readonly slot:GearSlotV2;
 readonly affixes:readonly unknown[];
}
interface ElementalRollBudgetPolicyV2 {
 readonly countsByTierRarity:Readonly<Record<string,number>>;
}
export const ELEMENTAL_EQUIPMENT_VERSION='choice-elemental-equipment-v1' as const;
export const ELEMENTS=['fire','ice','shadow','arcane','nature'] as const;
export type Element=typeof ELEMENTS[number];
export type ElementTotals=Readonly<Partial<Record<Element,number>>>;
export interface StoredElementalRollV2{
 readonly version:typeof ELEMENTAL_EQUIPMENT_VERSION;
 readonly instanceId:string;readonly itemId:string;readonly ownerCharacterId:string;
 readonly tier:string;readonly rarity:string;readonly quality:number;
 readonly element:Element;readonly kind:'damage'|'resistance';readonly bps:number;
}
export interface ElementalGearEvidenceV2{
 readonly actorId:string;
 readonly characterId:string;
 readonly sources:readonly Readonly<StoredElementalRollV2>[];
 readonly outgoing:ElementTotals;readonly resistance:ElementTotals;
 readonly rawOutgoing:ElementTotals;readonly rawResistance:ElementTotals;
}
const damageSlots:readonly GearSlotV2[]=['weapon','offhand','amulet','ring','gloves'];
const resistanceSlots:readonly GearSlotV2[]=['helmet','chest','legs','boots','cape','offhand','amulet','ring'];
// Candidate per-roll ranges, percentage basis points. Not an additional roll.
const ranges:Readonly<Record<string,readonly [number,number]>>={T1:[100,200],T2:[150,250],T3:[200,300],T4:[250,350],T5:[300,400]};
export const ELEMENTAL_GEAR_CAP_BPS=1200;
export const COMBINED_ELEMENTAL_DAMAGE_CAP_BPS=2500;
export const COMBINED_ELEMENTAL_RESISTANCE_CAP_BPS=2000;
function fail(reason:string):never{throw Error('choice_elemental_equipment_'+reason);}
const compiledEvidence=new WeakSet<object>();
export const isCompiledElementalGearV2=(e:unknown):e is ElementalGearEvidenceV2=>!!e&&typeof e==='object'&&compiledEvidence.has(e);
export function compileElementalGearV2(actorId:string,characterId:string,
 selected:Readonly<Partial<Record<GearSlotV2,string>>>,
 instances:Readonly<Record<string,StoredEquipmentInstanceV2>>,
 definitions:Readonly<Record<string,EquipmentBaseDefinitionV2>>,
 ordinary:Readonly<Record<string,ElementalOrdinaryAffixBudgetV2>>,
 affixPolicy:ElementalRollBudgetPolicyV2,
 rows:Readonly<Record<string,StoredElementalRollV2>>={}):ElementalGearEvidenceV2{
 const slots=new Map(Object.entries(selected).map(([slot,id])=>[id,slot as GearSlotV2]));
 const outgoing:Partial<Record<Element,number>>={},resistance:Partial<Record<Element,number>>={};
 const sources:Readonly<StoredElementalRollV2>[]=[];
 if(!rows||typeof rows!=='object'||Array.isArray(rows)||Object.keys(rows).length>10)fail('invalid_rows');
 for(const [key,r] of Object.entries(rows).sort(([a],[b])=>a.localeCompare(b))){
  const item=instances[key],def=item&&definitions[item.itemId],normal=ordinary[key],slot=slots.get(key);
  if(!r||!slot||!item||!def||!normal||r.version!==ELEMENTAL_EQUIPMENT_VERSION||
   r.instanceId!==key||item.id!==key||r.itemId!==item.itemId||r.ownerCharacterId!==characterId||item.ownerCharacterId!==characterId||
   r.tier!==item.tier||r.rarity!==item.rarity||r.quality!==item.quality||normal.instanceId!==key||
   normal.tier!==item.tier||normal.rarity!==item.rarity||normal.quality!==item.quality||normal.slot!==slot||
   def.itemId!==item.itemId||def.slot!==slot||def.tier!==item.tier)fail('source_mismatch');
  const range=ranges[r.tier],limit=affixPolicy.countsByTierRarity[r.tier+':'+r.rarity];
  if(!range||!ELEMENTS.includes(r.element)||!['damage','resistance'].includes(r.kind)||
   !Number.isSafeInteger(r.bps)||r.bps<range[0]||r.bps>range[1]||
   !(r.kind==='damage'?damageSlots:resistanceSlots).includes(slot))fail('invalid_roll');
  if(!Number.isSafeInteger(limit)||!Array.isArray(normal.affixes)||normal.affixes.length+1>limit)fail('shared_roll_budget');
  const dest=r.kind==='damage'?outgoing:resistance;
  dest[r.element]=(dest[r.element]??0)+r.bps;
  sources.push(Object.freeze({...r}));
 }
 const capped=(raw:Partial<Record<Element,number>>):ElementTotals=>Object.freeze(Object.fromEntries(Object.entries(raw).map(([element,bps])=>[element,Math.min(ELEMENTAL_GEAR_CAP_BPS,bps)])));
 // A legitimate loadout must remain usable when a stat cap is reached.
 // Preserve raw totals and source rows for a future inspector to explain excess.
 const evidence=Object.freeze({actorId,characterId,sources:Object.freeze(sources),outgoing:capped(outgoing),resistance:capped(resistance),rawOutgoing:Object.freeze(outgoing),rawResistance:Object.freeze(resistance)});
 compiledEvidence.add(evidence);return evidence;
}
