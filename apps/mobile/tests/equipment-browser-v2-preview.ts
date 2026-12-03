import assert from 'node:assert/strict';
import {EQUIPMENT_V2_SETS,EQUIPMENT_V2_CLASS_WEAPONS} from '../src/content/equipment-v2-catalog';
import {EQUIPMENT_V2_ALL_CRAFTABLE_PIECES,EQUIPMENT_V2_RECIPES} from '../src/content/equipment-v2-recipes';
import {defaultEquipmentBrowserFiltersV2 as defaults,equipmentBrowserClassV2 as classOf,equipmentBrowserItemsV2 as browse,equipmentBrowserRecipesV2 as routes,equipmentBrowserSelectedV2 as selected,equipmentBrowserSetsV2 as groups,equipmentBrowserTiersV2 as tiers} from '../src/core/equipment-browser-v2-preview';
const all=browse({...defaults,classScope:'all'},'IRONWARDEN');
const eligible=EQUIPMENT_V2_ALL_CRAFTABLE_PIECES.filter(p=>p.tier<=5&&EQUIPMENT_V2_RECIPES.some(r=>r.outputId===p.id));
assert.deepEqual(new Set(all.map(p=>p.id)),new Set(eligible.map(p=>p.id)));
assert.equal(all.length,new Set(all.map(p=>p.id)).size);
assert.ok(all.length>0);
for(const piece of all){
 const canonical=routes(piece.id);
 assert.equal(canonical.length,1,'One recipe per craftable item '+piece.id);
 assert.equal(canonical[0].route,'foundation');
 assert.equal(canonical[0].id,piece.id+'_FOUNDATION');
}
for(const tier of tiers()){
 const filtered=browse({...defaults,classScope:'all',tier},undefined);
 assert.ok(filtered.length>0&&filtered.every(p=>p.tier===tier));
}
for(const {classId} of EQUIPMENT_V2_CLASS_WEAPONS){
 const compatible=browse(defaults,classId),explicit=browse({...defaults,classScope:classId},undefined);
 assert.deepEqual(compatible,explicit);
 assert.ok(compatible.every(p=>!classOf(p)||classOf(p)===classId));
 assert.deepEqual(new Set(compatible.filter(p=>!classOf(p)).map(p=>p.id)),new Set(all.filter(p=>!classOf(p)).map(p=>p.id)));
}
assert.ok(browse(defaults,undefined).every(p=>!classOf(p)));
for(const slot of new Set(all.map(p=>p.slot))){
 const filtered=browse({...defaults,classScope:'all',slot},undefined);
 assert.ok(filtered.length>0&&filtered.every(p=>p.slot===slot));
 for(const group of groups(filtered)){
  assert.deepEqual(group.members.map(p=>p.piece.id),group.set.pieces.map(p=>p.id));
  assert.ok(group.matchingIds.every(id=>filtered.some(p=>p.id===id)));
 }
}
for(const profession of ['smithing','tailoring'] as const){
 const filtered=browse({...defaults,classScope:'all',profession},undefined);
 assert.ok(filtered.length>0&&filtered.every(p=>routes(p.id,profession).length>0));
 assert.ok(filtered.every(p=>routes(p.id,profession).every(r=>r.profession===profession)));
}
const setPieces=browse({...defaults,classScope:'all',membership:'set'},undefined);
const standalone=browse({...defaults,classScope:'all',membership:'standalone'},undefined);
assert.equal(setPieces.length+standalone.length,all.length);
assert.ok(setPieces.every(p=>!!p.setId)&&standalone.every(p=>!p.setId));
assert.deepEqual(groups(setPieces).map(g=>g.set.id),EQUIPMENT_V2_SETS.filter(s=>s.pieces.some(p=>setPieces.some(q=>q.id===p.id))).map(s=>s.id));
for(const group of groups(setPieces)){
 assert.equal(group.members.length,group.set.pieces.length);
 assert.deepEqual(group.set.bonuses,EQUIPMENT_V2_SETS.find(s=>s.id===group.set.id)!.bonuses);
}
assert.equal(browse({...defaults,classScope:'all',search:all[0].id},undefined)[0]?.id,all[0].id);
assert.equal(browse({...defaults,classScope:'all',search:'__no_such_item__'},undefined).length,0);
assert.equal(selected([],all[0].id),undefined);
assert.equal(selected(all,'__missing__')?.id,all[0].id);
console.log('PASS: canonical recipe scope, filters, class compatibility, real set membership and selection fallback',all.length,'items',groups(setPieces).length,'sets',tiers());

 // Compare lazy index to the original direct filtering/sorting semantics.
 type Filters=Parameters<typeof browse>[0];
 const direct=(filters:Filters,activeClass:Parameters<typeof browse>[1])=>{
  const search=filters.search.trim().toLocaleLowerCase();
  const requested=filters.classScope==='compatible'?activeClass:filters.classScope;
  return EQUIPMENT_V2_ALL_CRAFTABLE_PIECES.filter(piece=>{
   if(piece.tier>5||!routes(piece.id,filters.profession).length)return false;
   const restriction=classOf(piece);
   if(filters.classScope!=='all'&&restriction&&restriction!==requested)return false;
   if(filters.tier!=='all'&&piece.tier!==filters.tier)return false;
   if(filters.slot!=='all'&&piece.slot!==filters.slot)return false;
   if(filters.membership==='set'&&!piece.setId||filters.membership==='standalone'&&piece.setId)return false;
   const set=piece.setId?EQUIPMENT_V2_SETS.find(s=>s.id===piece.setId):undefined;
   return !search||[piece.name,piece.id,piece.slot,piece.role,restriction??'',set?.name??''].join(' ').toLocaleLowerCase().includes(search);
  }).sort((a,b)=>a.tier-b.tier||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
 };
 let indexCases=0;
 for(const profession of ['all','smithing','tailoring'] as const)
 for(const tier of ['all',1,3,5] as const)
 for(const membership of ['all','set','standalone'] as const)
 for(const classScope of ['all','compatible','IRONWARDEN'] as const)
 for(const search of ['',' SWORD ',all[0].id,'__missing__']){
  const filters={...defaults,profession,tier,membership,classScope,search};
  assert.deepEqual(browse(filters,'IRONWARDEN'),direct(filters,'IRONWARDEN'));
  indexCases++;
 }
 console.log('PASS: indexed browse preserves direct filtering and order across',indexCases,'cases');
