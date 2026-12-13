/**
 * Equipment held by loadout slots. The properties under test are the ones a bug
 * here would break in the worst way: a switch must never create or destroy a
 * copy, and reconciling presets written before slots held anything must never
 * destroy one either, however many slots claim it.
 */
import assert from 'node:assert/strict';
import type {GameState,GearSlot} from '../src/core/types';
import {physicalCopyCounts,heldCopyCounts,allCopyCounts,reconcileLoadoutHoldings,applyLoadoutReconciliation,swapActiveLoadoutEquipment} from '../src/core/loadout-held-equipment';

const CHEST='T5_OATHPLATE_CHEST',HELM='T5_OATHPLATE_HELM',BOOTS='T4_VIGILHIDE_BOOTS';

type Preset={id:string;slotIndex:number;name:string;classId:string;equipment:Partial<Record<GearSlot,string>>;equipmentInstanceIds?:Partial<Record<GearSlot,string>>};
function build({worn={},presets=[],inventory=[],bank=[]}:{
 worn?:Partial<Record<GearSlot,string>>;presets?:Preset[];
 inventory?:{itemId:string;quantity:number}[];bank?:{itemId:string;quantity:number}[];
}):GameState{
 return {
  character:{id:'hero-1',classId:'IRONWARDEN',equipment:{...worn},equipmentInstanceIds:{},
   equipmentPouch:{stacks:[]},savedLoadouts:presets},
  inventory:{stacks:inventory},bank:{stacks:bank},overflow:{stacks:[]},otherCharacters:[],
 } as unknown as GameState;
}
const total=(counts:Map<string,number>)=>[...counts.values()].reduce((sum,v)=>sum+v,0);
const sameCounts=(a:Map<string,number>,b:Map<string,number>,message:string)=>{
 const keys=new Set([...a.keys(),...b.keys()]);
 for(const key of keys)assert.equal(a.get(key)??0,b.get(key)??0,`${message}: ${key}`);
};

// A switch is a pure exchange between the worn set and the slot ------------------
{
 const state=build({
  worn:{chest:CHEST,helmet:HELM},
  presets:[{id:'loadout-1',slotIndex:0,name:'Bosses',classId:'IRONWARDEN',equipment:{boots:BOOTS}}],
 });
 const before=allCopyCounts(state);
 const next=swapActiveLoadoutEquipment(state,'loadout-1');
 sameCounts(before,allCopyCounts(next),'a switch changed how many copies exist');
 assert.equal(next.character!.equipment.boots,BOOTS,'the equipped build must be worn');
 assert.equal(next.character!.equipment.chest,undefined,'the previous chest must leave the worn set');
 const slot=next.character!.savedLoadouts!.find(p=>p!.id==='loadout-1')!;
 assert.equal(slot.equipment.chest,CHEST,'the slot must now hold what was worn');
 assert.equal(slot.equipment.boots,undefined,'the slot must give up what it held');
 // Switching back returns exactly the original arrangement.
 const back=swapActiveLoadoutEquipment(next,'loadout-1');
 sameCounts(before,allCopyCounts(back),'switching back changed how many copies exist');
 assert.equal(back.character!.equipment.chest,CHEST);
 assert.equal(back.character!.equipment.helmet,HELM);
 assert.equal(back.character!.savedLoadouts!.find(p=>p!.id==='loadout-1')!.equipment.boots,BOOTS);
}

// Switching never reaches storage, so a full bag and an empty one behave alike ---
{
 const state=build({
  worn:{chest:CHEST},
  presets:[{id:'loadout-1',slotIndex:0,name:'B',classId:'IRONWARDEN',equipment:{chest:HELM}}],
 });
 const next=swapActiveLoadoutEquipment(state,'loadout-1');
 assert.deepEqual(next.inventory.stacks,[],'a switch must not touch Inventory');
 assert.deepEqual(next.bank.stacks,[],'a switch must not touch Bank');
}

// Combat still blocks a switch --------------------------------------------------
{
 const state=build({presets:[{id:'loadout-1',slotIndex:0,name:'B',classId:'IRONWARDEN',equipment:{}}]});
 const fighting={...state,activity:{kind:'combat'}} as GameState;
 assert.throws(()=>swapActiveLoadoutEquipment(fighting,'loadout-1'),/Stop combat/);
 assert.throws(()=>swapActiveLoadoutEquipment(state,'missing'),/Loadout not found/);
}

// Two slots claiming one copy: the lower slot keeps it, nothing is destroyed -----
{
 const state=build({
  worn:{chest:CHEST},
  presets:[
   {id:'loadout-1',slotIndex:0,name:'A',classId:'IRONWARDEN',equipment:{chest:CHEST}},
   {id:'loadout-2',slotIndex:1,name:'B',classId:'IRONWARDEN',equipment:{chest:CHEST}},
  ],
 });
 const result=reconcileLoadoutHoldings(state);
 assert.equal(result.held.length,1,'exactly one claim is backed by the single copy');
 assert.equal(result.held[0].slotIndex,0,'the lower slot keeps the gear');
 assert.equal(result.cleared.length,1,'the unbacked claim is reported');
 assert.equal(result.cleared[0].slotIndex,1);
 const next=applyLoadoutReconciliation(state,result);
 assert.equal(next.character!.savedLoadouts![0].equipment.chest,CHEST,'slot 0 still holds it');
 assert.equal(next.character!.savedLoadouts![1].equipment.chest,undefined,'slot 1 becomes an empty slot');
 // The copy itself is untouched: still worn, still exactly one in the account.
 assert.equal(next.character!.equipment.chest,CHEST,'reconciling must not unequip anything');
 assert.equal(physicalCopyCounts(next).get(CHEST),1,'reconciling must not destroy a copy');
 assert.deepEqual(next.inventory.stacks,[],'reconciling must not move a copy into Inventory');
}

// Enough copies for every slot: nothing is cleared -------------------------------
{
 const state=build({
  worn:{chest:CHEST},
  presets:[
   {id:'loadout-1',slotIndex:0,name:'A',classId:'IRONWARDEN',equipment:{chest:CHEST}},
   {id:'loadout-2',slotIndex:1,name:'B',classId:'IRONWARDEN',equipment:{chest:CHEST}},
  ],
  inventory:[{itemId:CHEST,quantity:1}],
 });
 const result=reconcileLoadoutHoldings(state);
 assert.equal(result.cleared.length,0,'two copies back two claims');
 assert.equal(result.held.length,2);
 assert.equal(applyLoadoutReconciliation(state,result),state,'nothing to clear leaves state identical');
}

// An exact instance claim is honoured before a bare item claim in the same slot --
{
 const state=build({
  worn:{chest:CHEST},
  presets:[
   {id:'loadout-1',slotIndex:0,name:'A',classId:'IRONWARDEN',equipment:{helmet:CHEST}},
   {id:'loadout-2',slotIndex:0,name:'B',classId:'IRONWARDEN',equipment:{chest:CHEST},
    equipmentInstanceIds:{chest:'copy-1'}},
  ],
 });
 const result=reconcileLoadoutHoldings(state);
 assert.equal(result.held.length,1);
 assert.equal(result.held[0].instanceId,'copy-1','the claim naming one copy wins');
}

// Counting: a holding is a copy, a claim is not ----------------------------------
{
 const state=build({
  worn:{chest:CHEST},
  presets:[{id:'loadout-1',slotIndex:0,name:'A',classId:'IRONWARDEN',equipment:{boots:BOOTS}}],
 });
 assert.equal(physicalCopyCounts(state).get(BOOTS),undefined,'storage counting excludes slots');
 assert.equal(heldCopyCounts(state).get(BOOTS),1,'the slot holds one');
 assert.equal(allCopyCounts(state).get(BOOTS),1,'and it counts once overall');
 assert.equal(total(allCopyCounts(state)),2,'one worn chest and one held boots');
}

console.log('PASS: loadout slots hold equipment without creating, destroying or moving a copy');
