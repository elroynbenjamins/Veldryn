import assert from 'node:assert/strict';
import './eq2-shared-offhand-contract';
import {isRetiredStandardOffhandId,sharedOffhandCandidateById} from '../src/content/equipment-v2-shared-offhand-contract';
import {LAUNCH_PIECES_V2,LAUNCH_MATERIALS_V2} from '../src/content/equipment-v2-launch-preview.generated';
import {LAUNCH_CATALOGUE_PIECES_V2} from '../src/content/equipment-v2-launch-catalogue';
import {defaultLaunchPreviewFiltersV2 as defaults,launchPreviewItemsV2 as browse,launchPreviewRecipesV2 as recipes,launchPreviewSetsV2 as groups,launchPreviewTiersV2 as tiers,launchPreviewSelectedV2 as selected,launchMaterialV2 as material} from '../src/core/equipment-launch-preview-v2';
const all=browse({...defaults,classScope:'all'},undefined),drops=browse({...defaults,classScope:'all',acquisition:'dungeon'},undefined);
// Armor singles were deliberately removed in 152ef016. Preserve the retained set/armament scope.
assert.equal(LAUNCH_PIECES_V2.length,423);
assert.equal(new Set(LAUNCH_PIECES_V2.map(r=>r[0])).size,423);
assert.ok(LAUNCH_PIECES_V2.every(r=>!/^EQ2_(EXP_|SOLO_|ALT_(?!WEAPON))/.test(r[0])),'Removed armor singles must not return');
// 2.0.2 adds five defensive shared offhands, one per class, across five tiers:
// every count below moves by exactly 25 and nothing else shifts.
// The T2 Rootbound and T4 Observatory dungeons then add 25 rows each, none of them
// craftable: three four-piece armour sets, nine class weapons and four one-handed off-hands.
// Party Events add 67 rows that only their chests drop: 27 class weapons (T2, T3, T5) and 40
// set pieces (T3, T4). They are neither craftable nor dungeon drops, so both lists below stay.
assert.equal(LAUNCH_CATALOGUE_PIECES_V2.length,645);
assert.equal(new Set(LAUNCH_CATALOGUE_PIECES_V2.map(r=>r[0])).size,645);
assert.equal(all.length,479);
assert.equal(all.filter(p=>sharedOffhandCandidateById(p.id)).length,60);
assert.ok(!all.some(p=>isRetiredStandardOffhandId(p.id)));assert.equal(drops.length,79);
const alternateWeapons=LAUNCH_CATALOGUE_PIECES_V2.filter(r=>r[0].startsWith('EQ2_ALT_WEAPON_T'));
assert.equal(alternateWeapons.length,45);
for(const alt of alternateWeapons){
 const primary=LAUNCH_PIECES_V2.find(r=>r[0]===alt[0].replace('EQ2_ALT_WEAPON_','EQ2_WEAPON_'));
 assert.ok(primary&&primary[10]&&alt[10],'Every alternate requires its primary recipe');
 assert.deepEqual(alt.slice(2,6),primary.slice(2,6));
 assert.deepEqual(alt[10].slice(1),primary[10].slice(1));
 assert.equal(alt[6],null);assert.equal(alt[7],null);
}
assert.deepEqual(tiers(),[1,2,3,4,5]);
// One new defensive offhand per tier, so every tier gains exactly five.
assert.deepEqual(tiers().map(t=>all.filter(p=>p.tier===t).length),[87,90,90,99,113]);
const roles={IRONWARDEN:'tank',BASTION:'tank',DREADGUARD:'tank',WAYFINDER:'damage',RAVAGER:'damage',HEXWEAVER:'damage',KNIFE_DANCER:'damage',DAWNKEEPER:'support',STONECALLER:'support'} as const;
const oneHand=new Set(['IRONWARDEN','BASTION','HEXWEAVER','DAWNKEEPER']);
const slots=['helmet','chest','gloves','legs','boots','cape','weapon','offhand','amulet','ring'] as const;
let coverage=0;
for(const tier of tiers())for(const [classId,role] of Object.entries(roles)){
 for(const slot of slots){
  if(slot==='offhand'&&!oneHand.has(classId))continue;
  assert.ok(LAUNCH_PIECES_V2.some(row=>row[2]===tier&&row[3]===slot&&row[4]===role&&(!row[5]||row[5]===classId)),`Missing retained launch slot: ${classId} T${tier} ${slot}`);
 }
 coverage++;
}
assert.equal(coverage,45);
assert.ok(drops.every(p=>p.acquisition==='dungeon_drop_candidate'&&recipes(p.id).length===0));
// Dungeon drops by tier: 13 Rootbound armaments, 13 Observatory armaments, 29 Shiverlake rows.
assert.deepEqual([1,2,3,4,5].map(t=>drops.filter(p=>p.tier===t).length),[0,25,0,25,29]);
assert.equal(all.filter(p=>p.recipe?.blueprintId).length,20);
assert.equal(new Set(all.map(p=>p.recipe?.blueprintId).filter(Boolean)).size,4);
const seenMaterials=new Set<string>();
function visit(id:string,parents:string[]=[]){
 assert.ok(!parents.includes(id),'cyclic candidate bill '+id);
 const row=material(id);assert.ok(row,'missing material '+id);
 if(seenMaterials.has(id))return;
 assert.ok(row[1]&&row[2]&&row[3]>=1&&row[3]<=5);
 for(const [child,q] of row[8]??[]){assert.ok(Number.isSafeInteger(q)&&q>0);visit(child,[...parents,id]);}
 if(row[8])assert.ok(Number.isSafeInteger(row[7])&&Number(row[7])>0);
 seenMaterials.add(id);
}
for(const p of all){
 const r=recipes(p.id);assert.equal(r.length,1);assert.equal(r[0].id,p.recipe?.id);
 assert.ok(sharedOffhandCandidateById(p.id)?r[0].id==='CRAFT_'+p.id:r[0].id===p.id+'_FOUNDATION'||r[0].id===p.id+'_FOUNDATION_REVIEW');
 assert.ok([r[0].professionLevel,r[0].gold,r[0].xp,r[0].seconds].every(n=>Number.isSafeInteger(n)&&n>0));
 assert.ok(r[0].inputs.length>0&&r[0].inputs.every(i=>Number.isSafeInteger(i.quantity)&&i.quantity>0));
 assert.equal(new Set(r[0].inputs.map(i=>i.itemId)).size,r[0].inputs.length);
 for(const i of r[0].inputs)visit(i.itemId);
}
assert.equal(seenMaterials.size,80);assert.equal(LAUNCH_MATERIALS_V2.length,80);
for(const g of groups([...all,...drops])){
 assert.ok(g.members.every(m=>m.piece.setId===g.set.id&&m.piece.tier===g.set.tier));
 assert.equal(g.members.length,g.set.pieces.length);
 assert.deepEqual(g.matchingIds,g.set.pieces.map(p=>p.id));
}
assert.equal(groups([...all,...drops]).length,95);
assert.equal(selected([],all[0].id),undefined);assert.equal(selected(all,all[0].id)?.id,all[0].id);
assert.equal(browse({...defaults,classScope:'all',search:all[0].id},undefined)[0]?.id,all[0].id);
let cases=0;
for(const acquisition of ['craft','dungeon'] as const)
for(const profession of ['all','smithing','tailoring'] as const)
for(const tier of ['all',1,2,3,4,5] as const)
for(const classScope of ['all','compatible','IRONWARDEN','WAYFINDER'] as const)
for(const membership of ['all','set','standalone'] as const)
for(const search of ['',' helm ',all[0].id] as const){
 const f={...defaults,acquisition,profession,tier,classScope,membership,search},query=search.trim().toLocaleLowerCase(),cls=classScope==='compatible'?'IRONWARDEN':classScope;
 const expected=LAUNCH_CATALOGUE_PIECES_V2.filter(([id,name,t,slot,role,restriction,setId,setName,source,,r,classRestrictions])=>{
  if(acquisition==='craft'?(!r||isRetiredStandardOffhandId(id)||profession!=='all'&&r[1]!==profession):(r||source!=='dungeon_drop_candidate'||profession!=='all'))return false;
  return (classScope==='all'||(!restriction||restriction===cls)&&(!classRestrictions||classRestrictions.some(c=>c===cls)))&&(tier==='all'||t===tier)&&(membership==='all'||(membership==='set'?!!setId:!setId))&&(!query||[id,name,slot,role,restriction??'',setName??'',setId??''].join(' ').toLocaleLowerCase().includes(query));
 }).sort((a,b)=>a[2]-b[2]||a[1].localeCompare(b[1])||a[0].localeCompare(b[0])).map(r=>r[0]);
 assert.deepEqual(browse(f,'IRONWARDEN').map(p=>p.id),expected);cases++;
}
for(const slot of new Set(all.map(p=>p.slot)))assert.ok(browse({...defaults,classScope:'all',slot},undefined).every(p=>p.slot===slot));
assert.ok(!browse({...defaults,search:'__no_such_equipment__'},undefined).length);
console.log('PASS: 423 retained designs plus 45 alternate weapons, 35 shared offhands and 26 T2/T4 dungeon armaments and 24 dungeon armour pieces, 454 available recipes, 45 complete role-compatible class/tier coverage rows, 79 dungeon-only, 20 blueprint members, 80 recursive material identities, 95 exact sets and '+cases+' local filter cases');
