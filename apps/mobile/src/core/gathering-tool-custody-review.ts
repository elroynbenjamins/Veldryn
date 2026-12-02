/** Hidden, non-authorizing readback of the proposed cumulative tool save
 * schema. No normalization, mint, movement, reward or persistence mutation.
 * Legacy single-tool pointers are physical only when no tier map for that
 * skill exists. Never invent rolls or silently drop a conflicting pointer. */
import {gatheringToolDef} from '../content/gathering-tools';
import {validateGatheringToolRoll,type CraftedGatheringTool} from './gathering-tool-rolls';

const skills=['mining','woodcutting','fishing'] as const;
type Skill=typeof skills[number];
type Row=Record<string,unknown>;
type Place='active'|'reserve'|'inventory'|'bank'|'overflow';
type Copy={itemId:string;instanceId?:string;characterId:string|null;place:Place;skill?:Skill;tier?:number;quantity:number};
const object=(x:unknown):x is Row=>!!x&&typeof x==='object'&&!Array.isArray(x)&&
 (Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
const id=(x:unknown):x is string=>typeof x==='string'&&x.length>0&&x.length<=180&&
 !['constructor','prototype','__proto__'].includes(x);
const own=(x:Row,k:string)=>Object.prototype.hasOwnProperty.call(x,k);
const fail=(why:string):never=>{throw Error('tool_custody_'+why)};
function map(x:unknown):Row{if(x===undefined)return {};if(!object(x))return fail('invalid_map');return x;}
function array(x:unknown):unknown[]{if(!Array.isArray(x))return fail('invalid_array');return x;}
function row(x:unknown):Row{if(!object(x))return fail('invalid_row');return x;}
function toolSlot(item:unknown,skill:Skill,tier?:number){
 const def=id(item)?gatheringToolDef(item):undefined;
 if(!def||def.skillId!==skill||(tier!==undefined&&def.tier!==tier))return fail('wrong_tool_slot');
 return def;
}
export function reviewGatheringToolCustody(snapshot:unknown,ownedCharacterIds:readonly string[],qaEnabled=false){
 if(qaEnabled!==true)fail('disabled');
 const state=row(snapshot),account=row(state.account);
 if((state.version!==6&&state.version!==11)||!Array.isArray(ownedCharacterIds)||
    !ownedCharacterIds.length||!ownedCharacterIds.every(id)||new Set(ownedCharacterIds).size!==ownedCharacterIds.length)
  fail('invalid_roster');
 const owners=new Set<string>(),ledger=new Map<string,CraftedGatheringTool>();
 const copies:Copy[]=[],seen=new Set<string>(),receipts=new Set<string>(),gearIds=new Set<string>();
 for(const raw of array(account.craftedGearInstances??[])){
  const g=row(raw);if(!id(g.id))fail('invalid_gear_id');
  gearIds.add(g.id as string);
 }
 for(const raw of array(account.craftedGatheringToolInstances??[])){
  const t=row(raw),item=t.itemId;
  const roll=id(item)&&gatheringToolDef(item)?validateGatheringToolRoll(t,item):undefined;
  if(!roll||!id(roll.id)||!id(roll.ownerCharacterId)||!id(roll.sourceReceiptKey)||
     !Object.prototype.hasOwnProperty.call({common:1,uncommon:1,rare:1,epic:1,legendary:1,mythic:1},roll.rarity)||
     !Number.isSafeInteger(roll.createdAtMs)||roll.createdAtMs<0||
     roll.id!=='gtool:'+roll.ownerCharacterId+':'+roll.sourceReceiptKey)return fail('invalid_roll');
  const receipt=JSON.stringify([roll.ownerCharacterId,roll.sourceReceiptKey]);
  if(ledger.has(roll.id)||receipts.has(receipt)||gearIds.has(roll.id))fail('duplicate_ledger');
  ledger.set(roll.id,roll);receipts.add(receipt);
 }
 function record(c:Copy){
  if(c.instanceId!==undefined){
   if(!id(c.instanceId)||seen.has(c.instanceId))fail('duplicate_copy');
   const roll=ledger.get(c.instanceId);
   if(!roll||roll.itemId!==c.itemId||c.quantity!==1)fail('unverified_copy');
   // ownerCharacterId in immutable craft receipts is the original crafter.
   // Shared bank and another owned character may hold the physical copy.
   seen.add(c.instanceId);
  }
  copies.push(c);
 }
 function scan(container:unknown,place:Place|'pouch',characterId:string|null){
  for(const raw of array(row(container).stacks)){
   const s=row(raw);
   const itemId=s.itemId,instanceId=s.instanceId;
   const isTool=id(itemId)&&!!gatheringToolDef(itemId);
   const marker=typeof instanceId==='string'&&(instanceId.startsWith('gtool:')||ledger.has(instanceId));
   if(!isTool&&!marker)continue;
   if(!isTool||place==='pouch'||!Number.isSafeInteger(s.quantity)||(s.quantity as number)<1||
      (instanceId!==undefined&&!id(instanceId)))return fail('invalid_physical_stack');
   record({itemId:itemId as string,instanceId:instanceId as string|undefined,characterId,place,quantity:s.quantity as number});
  }
 }
 function scanCharacter(raw:unknown,inventory:unknown,overflow:unknown){
  const c=row(raw);if(!id(c.id)||owners.has(c.id))return fail('invalid_character');
  const characterId=c.id;owners.add(characterId);
  scan(inventory,'inventory',characterId);scan(overflow,'overflow',characterId);
  if(c.equipmentPouch!==undefined)scan(c.equipmentPouch,'pouch',characterId);
  for(const value of Object.values(map(c.equipmentInstanceIds))){
   if(typeof value==='string'&&(value.startsWith('gtool:')||ledger.has(value)))fail('tool_in_gear_slot');
  }
  const legacy=map(c.equippedToolIds),active=map(c.equippedToolIdsByTier),activeIds=map(c.equippedToolInstanceIdsByTier),
   reserve=map(c.savedToolIdsByTier),reserveIds=map(c.savedToolInstanceIdsByTier);
  for(const group of [legacy,active,activeIds,reserve,reserveIds]){
   if(Object.keys(group).some(k=>!skills.includes(k as Skill)))fail('unknown_skill');
  }
  for(const skill of skills){
   const slots=map(active[skill]),exact=map(activeIds[skill]),saved=map(reserve[skill]),savedExact=map(reserveIds[skill]);
   for(const group of [slots,exact,saved,savedExact]){
    if(Object.keys(group).some(k=>!['1','2','3','4'].includes(k)))fail('unknown_tier');
   }
   for(const [items,ids,place] of [[slots,exact,'active'],[saved,savedExact,'reserve']] as const){
    if(Object.keys(ids).some(k=>!own(items,k)))fail('orphan_slot_id');
    for(const [key,itemId] of Object.entries(items)){
     const tier=Number(key),def=toolSlot(itemId,skill,tier),instanceId=ids[key];
     if(instanceId!==undefined&&!id(instanceId))return fail('invalid_slot_id');
     record({itemId:def.id,instanceId,characterId,place,skill,tier,quantity:1});
    }
   }
   if(own(active,skill)){
    const highest=Object.keys(slots).sort((a,b)=>Number(b)-Number(a))[0];
    if(legacy[skill]!==undefined&&legacy[skill]!==slots[highest])fail('legacy_pointer_conflict');
   }else if(legacy[skill]!==undefined){
    const def=toolSlot(legacy[skill],skill);
    record({itemId:def.id,characterId,place:'active',skill,tier:def.tier,quantity:1});
   }
  }
 }
 scan(state.bank,'bank',null);
 scanCharacter(state.character,state.inventory,state.overflow);
 for(const raw of array(state.otherCharacters??[])){
  const entry=row(raw);scanCharacter(entry.character,entry.inventory,entry.overflow);
 }
 if(owners.size!==ownedCharacterIds.length||ownedCharacterIds.some(c=>!owners.has(c)))fail('roster_mismatch');
 if([...ledger.values()].some(t=>!owners.has(t.ownerCharacterId)))fail('foreign_crafter');
 if(seen.size!==ledger.size)fail('unlocated_copy');
 const exactCopies=copies.filter(c=>c.instanceId!==undefined).map(c=>({...c,roll:structuredClone(ledger.get(c.instanceId!)!)}));
 return {exactCopies,legacyCopies:copies.filter(c=>c.instanceId===undefined).map(c=>({...c})),
  physicalQuantity:copies.reduce((n,c)=>n+c.quantity,0),releaseReady:false as const,canCommit:false as const,rewardGranted:false as const};
}
