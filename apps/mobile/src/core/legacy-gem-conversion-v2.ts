import {itemDef} from '../content/items';
import {V1_TO_V2_GEM_CONVERSION,gemItemIdV2,rawGemItemIdV2,gemFamilyV2,type GemGradeV2} from '../content/gems-v2';
import {gemPouch,gemStorageQuantity,consumeGemFromStorage,storePouchGem,isGemPouchItemId} from './gem-pouch';
import {workingTowardInventoryProtectionMap} from './working-toward-inventory';
import {GEM_TRANSITION_ENABLED_V2} from '../content/gem-transition-v2';
import type {GameState} from './types';
export const LEGACY_GEM_CONVERSION_MAX_ROWS=100;
export const LEGACY_GEM_CONVERSION_MAX_QUANTITY=100000;
export type LegacyGemConversionRowV2={itemId:string;quantity:number;expectedOutputId?:string};
// Historical shards/hearts/sigils are refined. Preserve actual gemTier; hearts are tier II.
const old:Readonly<Record<string,string>>={EMBER_SHARD:'stat2_might',EMBERHEART_GEM:'stat2_might',WARD_SHARD:'stat2_fortitude',WARDHEART_GEM:'stat2_fortitude',VITALITY_SHARD:'stat2_vitality',VITALITY_HEART_GEM:'stat2_vitality',SWIFT_SIGIL:'effect2_cadence',BOSSBANE_SIGIL:'effect2_predator',BULWARK_SIGIL:'effect2_bulwark'};
export function legacyGemConversionTargetV2(id:string):string|undefined{
 if(typeof id!=='string'||!isGemPouchItemId(id))return undefined;
 const m=/^(raw_gem|gem):((?:stat|effect)_[a-z_]+):g([1-5])$/.exec(id);
 if(m){
  const family=V1_TO_V2_GEM_CONVERSION[m[2]];
  if(!family||!gemFamilyV2(family))return undefined;
  return (m[1]==='raw_gem'?rawGemItemIdV2:gemItemIdV2)(family,Number(m[3]) as GemGradeV2);
 }
 if(!Object.prototype.hasOwnProperty.call(old,id))return undefined;
 const tier=itemDef(id).gemTier;
 return tier&&tier>=1&&tier<=5?gemItemIdV2(old[id],tier as GemGradeV2):undefined;
}
export function legacyGemConversionCandidatesV2(state:GameState){
 const ids=new Set([...gemPouch(state).stacks,...state.inventory.stacks,...state.bank.stacks].filter(r=>r.instanceId===undefined).map(r=>r.itemId));
 const goals=new Set(workingTowardInventoryProtectionMap(state).keys());
 // Shared gems may be needed by an inactive character. Protect their goals,
 // without making their personal inventory a conversion source.
 for(const entry of state.otherCharacters??[]){
  for(const id of workingTowardInventoryProtectionMap({...state,character:entry.character,inventory:entry.inventory,overflow:entry.overflow}).keys())goals.add(id);
 }
 return [...ids].sort().flatMap(itemId=>{
  const outputId=legacyGemConversionTargetV2(itemId),quantity=gemStorageQuantity(state,itemId);
  if(!outputId||!Number.isSafeInteger(quantity)||quantity<1)return [];
  const favorite=!!state.settings.favoriteItemIds?.includes(itemId),locked=!!state.settings.lockedItemIds?.includes(itemId),goal=goals.has(itemId);
  const protection=locked?'Locked':favorite?'Favorite':goal?'Needed for a goal':undefined;
  const pouchQuantity=gemPouch(state).stacks.find(r=>r.itemId===itemId)?.quantity??0;
  return [{itemId,outputId,quantity,pouchQuantity,protectedGem:!!protection,protection}];
 });
}
export function parseLegacyGemConversionRowsV2(value:unknown):LegacyGemConversionRowV2[]{
 if(!Array.isArray(value)||value.length<1||value.length>LEGACY_GEM_CONVERSION_MAX_ROWS)throw Error('Select 1–100 legacy gem stacks');
 const seen=new Set<string>();
 return value.map(row=>{
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(k=>k!=='itemId'&&k!=='quantity'&&k!=='expectedOutputId')||typeof row.itemId!=='string'||row.itemId.length>120||!row.itemId||seen.has(row.itemId)||!Number.isSafeInteger(row.quantity)||row.quantity<1||row.quantity>LEGACY_GEM_CONVERSION_MAX_QUANTITY||(row.expectedOutputId!==undefined&&(typeof row.expectedOutputId!=='string'||row.expectedOutputId.length>120||!row.expectedOutputId)))
   throw Error('Invalid legacy gem conversion selection');
  seen.add(row.itemId);return {itemId:row.itemId,quantity:row.quantity,...(row.expectedOutputId===undefined?{}:{expectedOutputId:row.expectedOutputId})};
 });
}
/** Read-only quote uses the same atomic custody projection as the trusted command.
 * Never consumes equipped, reserved, overflow or other-character inventory gems. */
export function previewLegacyGemConversionV2(state:GameState,selection:unknown){
 const rows=parseLegacyGemConversionRowsV2(selection);
 if(!state.character)throw Error('Create a character first');
 const candidates=new Map(legacyGemConversionCandidatesV2(state).map(row=>[row.itemId,row]));
 const outputs=new Map<string,number>();
 const details=rows.map(row=>{
  const candidate=candidates.get(row.itemId);
  if(!candidate||candidate.protectedGem||candidate.quantity<row.quantity)throw Error('Selection changed or includes protected gems; review your selection');
  if(row.expectedOutputId!==undefined&&row.expectedOutputId!==candidate.outputId)throw Error('Conversion output changed; review your selection');
  outputs.set(candidate.outputId,(outputs.get(candidate.outputId)??0)+row.quantity);
  return {...row,outputId:candidate.outputId};
 });
 let next=state;
 // Debit every selected source first so a full pouch can reuse released slots.
 for(const row of details)next=consumeGemFromStorage(next,row.itemId,row.quantity);
 for(const [itemId,quantity] of [...outputs.entries()].sort(([a],[b])=>a.localeCompare(b)))next=storePouchGem(next,itemId,quantity);
 return {state:next,rows:details,outputs:[...outputs].sort(([a],[b])=>a.localeCompare(b)).map(([itemId,quantity])=>({itemId,quantity})),
  total:details.reduce((n,r)=>n+r.quantity,0),gold:0 as const,pouchSlotsBefore:gemPouch(state).stacks.length,pouchSlotsAfter:gemPouch(next).stacks.length};
}
export function convertLegacyGemsV2(state:GameState,selection:unknown,enabled=GEM_TRANSITION_ENABLED_V2){
 if(!enabled)throw Error('Legacy gem conversion is not yet available');
 return previewLegacyGemConversionV2(state,selection);
}
