import {itemDef} from '../content/items';
import {gemFamilyV2,V1_TO_V2_GEM_CONVERSION,normalizeGemRollPercentV2} from '../content/gems-v2';
import {mobileGemFamilyV1} from '../content/gems-v1';
import {requireNativeStatSocketCopyV2} from './native-gem-stat-preview-v2';
import type {GameState,GearSlot} from './types';
import {soloHuntKeystoneEffectsV2} from './stat-tree-stat-projection-v2';
import {KEYSTONE_EFFECT_GRADE_V2} from './stat-tree-concept-v2';

export type WornEffectGemCopyV2={instanceId:string;gemId:string;rollPercent:number};
/** Effect copies granted by the allocated keystones of the active hunt's frozen
 * build. A keystone is not worn gear, so these are not socket copies: they carry
 * no instance of their own and are exempt from the worn-set socket rules. The
 * combat runtime resolves a copy's family and grade from its id, which is why a
 * keystone needs no gem item to exist in order to grant a working effect. */
export function keystoneEffectGemCopiesV2(state:GameState):WornEffectGemCopyV2[]{
 return soloHuntKeystoneEffectsV2(state).map(familyId=>({instanceId:'keystone:'+familyId,gemId:'gem:'+familyId+':g'+KEYSTONE_EFFECT_GRADE_V2,rollPercent:100}));
}
export const nativeEffectGemItemV2=(id:unknown):id is string=>typeof id==='string'&&/^gem:effect2_/.test(id);
function validEffectId(id:unknown):id is string{
 if(typeof id!=='string'||id==='RENEWAL_SIGIL')return false;
 try{const item=itemDef(id);return item.type==='gem'&&(item.gemKind??(item.gemEffect?'effect':'stat'))==='effect';}catch{return false;}
}
function familyInfo(id:string){
 const m=/^gem:(effect2?_[a-z_]+):g([1-5])$/.exec(id);
 if(!m)return undefined;
 const native=m[1].startsWith('effect2_'),family=native?gemFamilyV2(m[1]):mobileGemFamilyV1(m[1]);
 const successor=native?m[1]:V1_TO_V2_GEM_CONVERSION[m[1]];
 if(!family||family.kind!=='effect'||!successor||gemFamilyV2(successor)?.kind!=='effect')throw Error('invalid_effect_gem_identity');
 return {familyId:m[1],native,successor};
}
/** Canonical legacy effect families retain their independent cap and existing
 * legacy-only builds. A successor with a native gem cannot exceed three
 * copies in total. Pre-catalogue passive sigils remain a separate system. */
export function validateNativeEffectWornCopiesV2(copies:readonly WornEffectGemCopyV2[]){
 const seen=new Set<string>(),families=new Map<string,number>(),successors=new Map<string,number>(),native=new Set<string>();
 for(const copy of copies){
  const info=familyInfo(copy.gemId);
  if(!info||!copy.instanceId||seen.has(copy.instanceId)||normalizeGemRollPercentV2(copy.rollPercent)===undefined)throw Error('invalid_effect_gem_copy');
  seen.add(copy.instanceId);
  families.set(info.familyId,(families.get(info.familyId)??0)+1);
  successors.set(info.successor,(successors.get(info.successor)??0)+1);
  if(info.native)native.add(info.successor);
 }
 if([...families.values()].some(n=>n>3))throw Error('effect_gem_resonance_cap');
 for(const key of native)if((successors.get(key)??0)>3)throw Error('mixed_effect_successor_cap');
 return {families,successors};
}
/** Physical worn sockets have priority at the existing rank-III ceiling.
 * A virtual Keystone grants one grade-3 copy only when its successor has
 * capacity. It never replaces a physical item, creates a fourth rank, or
 * participates in the worn-item ownership rules. */
export function appendKeystoneEffectCopiesV2(worn:readonly WornEffectGemCopyV2[],keystones:readonly WornEffectGemCopyV2[]):WornEffectGemCopyV2[]{
 const output=[...worn],successors=new Map<string,number>(),seen=new Set(worn.map(c=>c.instanceId));
 for(const copy of worn){const info=familyInfo(copy.gemId);if(info)successors.set(info.successor,(successors.get(info.successor)??0)+1);}
 for(const copy of keystones){
  const info=familyInfo(copy.gemId);
  if(!info?.native||copy.instanceId!=='keystone:'+info.familyId||copy.gemId!=='gem:'+info.familyId+':g'+KEYSTONE_EFFECT_GRADE_V2||copy.rollPercent!==100||seen.has(copy.instanceId))continue;
  const count=successors.get(info.successor)??0;
  if(count>=3)continue;
  output.push({...copy});seen.add(copy.instanceId);successors.set(info.successor,count+1);
 }
 return output;
}
/** Read exact native sockets from the equipped copy, never its original
 * crafter or an item-ID mirror. Legacy slots keep their historical fallback.
 * Do not change any stored socket, even when a final set is rejected. */
export function projectWornEffectGemCopiesV2(state:GameState):WornEffectGemCopyV2[]{
 const character=state.character;if(!character)return [];
 const copies:WornEffectGemCopyV2[]=[];
 for(const [slot,itemId] of Object.entries(character.equipment)){
  if(!itemId)continue;
  const marker=character.equipmentInstanceIds?.[slot as GearSlot];
  const exact=marker?(state.account.craftedGearInstances??[]).find(r=>r.id===marker&&r.itemId===itemId):undefined;
  const raw=exact?.enhancement??character.gearEnhancements?.[itemId];
  const mirrors=Array.isArray(raw?.gemIds)?raw.gemIds:[];
  const nativeIds=[raw?.statGemId,raw?.effectGemId,...mirrors].filter(nativeEffectGemItemV2);
  if(nativeIds.length){
   const record=requireNativeStatSocketCopyV2(state,itemId);
   const id=record.enhancement.effectGemId,roll=record.enhancement.effectGemRollPercent;
   if(!nativeEffectGemItemV2(id)||record.enhancement.statGemId===id||nativeIds.some(g=>g!==id)||roll===undefined||normalizeGemRollPercentV2(roll)===undefined||!familyInfo(id))throw Error('invalid_native_effect_socket');
   copies.push({instanceId:record.id,gemId:id,rollPercent:roll});
   continue;
  }
  const id=validEffectId(raw?.effectGemId)?raw!.effectGemId!:mirrors.find(validEffectId);
  if(!id||!familyInfo(id))continue;
  const roll=raw?.effectGemId===id?(normalizeGemRollPercentV2(raw?.effectGemRollPercent)??100):100;
  copies.push({instanceId:marker??'legacy-slot:'+slot,gemId:id,rollPercent:roll});
 }
 if(copies.some(c=>nativeEffectGemItemV2(c.gemId)))validateNativeEffectWornCopiesV2(copies);
 return appendKeystoneEffectCopiesV2(copies,keystoneEffectGemCopiesV2(state));
}
export function assertNativeEffectFinalWornSetV2(state:GameState){
 projectWornEffectGemCopiesV2(state);
}
/** Everything about the uniquely identified gear that existed before a command. */
function gearCustodyV2(state:GameState,known:ReadonlySet<string>){
 const c=state.character,tagged=(rows:readonly {instanceId?:string}[]|undefined)=>(rows??[]).filter(row=>row.instanceId!==undefined&&known.has(row.instanceId));
 return JSON.stringify([c?.id,c?.equipment,c?.equipmentInstanceIds,Object.values(c?.equipment??{}).map(id=>id&&c?.gearEnhancements?.[id]),(state.otherCharacters??[]).map(row=>[row.character.id,row.character.equipment,row.character.equipmentInstanceIds]),
  (state.account.craftedGearInstances??[]).filter(row=>known.has(row.id)),tagged(state.inventory?.stacks),tagged(state.bank?.stacks),tagged(state.overflow?.stacks)]);
}
/** A command may not end in a worn set that breaks the native gem rules. A save
 * that already broke them is not the command's doing: such gems grant nothing,
 * and refusing every command would also refuse to end the hunt. It may go on as
 * long as it leaves all of that gear exactly where and how it was. */
export function assertNativeEffectCommandWornSetV2(before:GameState,after:GameState){
 try{assertNativeEffectFinalWornSetV2(after);}
 catch(error){
  try{assertNativeEffectFinalWornSetV2(before);}
  catch{
   const known=new Set([...(before.account.craftedGearInstances??[]).map(row=>row.id),...[before.inventory,before.bank,before.overflow].flatMap(place=>(place?.stacks??[]).flatMap(row=>row.instanceId??[]))]);
   if(gearCustodyV2(before,known)===gearCustodyV2(after,known))return;
  }
  throw error;
 }
}
