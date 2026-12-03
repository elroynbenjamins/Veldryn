import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const data=JSON.parse(readFileSync(new URL('../docs/equipment-2-0/t6-catalogue-foundation-review-v1.json',import.meta.url),'utf8'));
const {items,sets,materials,release,legacyReconciliation}=data;
const unique=(rows,key)=>assert.equal(new Set(rows.map(x=>x[key])).size,rows.length);
unique(items,'id');unique(sets,'id');unique(materials,'id');unique(items,'sourceT5Id');unique(items.filter(x=>x.recipe).map(x=>x.recipe),'id');
assert.equal(items.length,125);assert.equal(sets.length,26);assert.equal(materials.length,14);
assert.equal(release.activation,false);assert.equal(release.combatLaunchCap,60);assert.equal(release.region,'ASHLANDS');assert.equal(release.regionApprovedByOwner,true);assert.equal(release.levelApprovalRequired,true);assert.deepEqual(release.legacyMapLevelRange,[71,90]);assert.equal(release.combatLevelRange,null);
const mat=new Map(materials.map(x=>[x.id,x]));
const item=new Map(items.map(x=>[x.id,x]));
const set=new Map(sets.map(x=>[x.id,x]));
const classRoles={IRONWARDEN:'tank',BASTION:'tank',DREADGUARD:'tank',WAYFINDER:'damage',RAVAGER:'damage',HEXWEAVER:'damage',KNIFE_DANCER:'damage',DAWNKEEPER:'support',STONECALLER:'support'};
const slots=new Set(['helmet','chest','gloves','legs','boots','weapon','offhand','cape','amulet','ring']);
for(const x of items){
 assert.equal(x.tier,6);assert.ok(slots.has(x.slot));assert.equal(x.wearLevel,null);assert.equal(x.craftLevel,null);assert.equal(x.sourceId,null);assert.equal(x.baseStats,null);assert.equal(x.innateStats,null);
 for(const k of ['mayMint','mayCraft','mayDrop','mayEquip','mayTrade','releaseApproved'])assert.equal(x[k],false);
 if(x.classRestriction)assert.equal(x.role,classRoles[x.classRestriction]);
 if(x.setId)assert.ok(set.get(x.setId)?.pieceIds.includes(x.id));
 if(x.acquisition==='dungeon_drop_candidate'){assert.equal(x.recipe,null);assert.equal(x.profession,null);}
 else{
  assert.ok(['smithing','tailoring'].includes(x.profession));assert.ok(x.recipe);assert.ok(x.recipe.inputs.length>=2);
  assert.equal(new Set(x.recipe.inputs).size,x.recipe.inputs.length);
  for(const id of x.recipe.inputs)assert.ok(mat.has(id));
  assert.equal(x.recipe.blueprintRequired,x.acquisition==='rare_blueprint_craft_candidate');
  for(const k of ['quantities','gold','xp','seconds'])assert.equal(x.recipe[k],null);
 }
}
for(const s of sets){
 assert.equal(new Set(s.pieceIds.map(id=>item.get(id)?.slot)).size,s.pieceIds.length);
 for(const id of s.pieceIds){const p=item.get(id);assert.equal(p?.setId,s.id);assert.equal(p?.role,s.role);assert.equal(p?.acquisition,s.acquisition);}
 assert.deepEqual(s.thresholds.map(t=>t.pieces),[2,4,6,8,10].filter(n=>n<=s.pieceIds.length));
 assert.ok(s.thresholds.every(t=>t.effects===null));
}
const count=(f)=>items.filter(f).length;
assert.equal(count(x=>x.acquisition==='craft_candidate'),76);
assert.equal(count(x=>x.acquisition==='rare_blueprint_craft_candidate'),20);
assert.equal(count(x=>x.acquisition==='dungeon_drop_candidate'),29);
assert.equal(count(x=>x.profession==='smithing'),46);assert.equal(count(x=>x.profession==='tailoring'),50);
for(const c of Object.keys(classRoles)){
 assert.equal(count(x=>x.classRestriction===c&&x.slot==='weapon'&&x.recipe!==null),1);
 assert.equal(count(x=>x.classRestriction===c&&x.slot==='weapon'&&x.recipe===null),1);
}
for(const x of materials){assert.equal(x.registered,false);assert.equal(x.quantity,null);for(const id of x.inputCandidates)assert.ok(mat.has(id));}
const visit=(id,seen=new Set())=>{assert.ok(!seen.has(id),'cyclic component');const next=new Set([...seen,id]);for(const input of mat.get(id).inputCandidates)visit(input,next);};
for(const x of materials){visit(x.id);assert.ok(items.some(y=>y.recipe?.inputs.includes(x.id))||materials.some(y=>y.inputCandidates.includes(x.id)), 'unused material '+x.id);}
assert.equal(legacyReconciliation.sets.length,18);
const old=legacyReconciliation.sets.flatMap(s=>s.pieceIds);assert.equal(old.length,180);assert.equal(new Set(old).size,180);assert.ok(old.every(id=>!item.has(id)));
console.log('PASS Ashlands T6 catalogue review: 125 candidates, 26 sets, 96 single recipes, 29 drop-only, 14 materials, 180 legacy IDs held; no release authority');
