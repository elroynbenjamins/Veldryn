/** Review-only coverage audit. No equipment definitions, minting or combat authority.
 * Do not import this from runtime code. */
import assert from 'node:assert/strict';
const roles={IRONWARDEN:'tank',BASTION:'tank',DREADGUARD:'tank',WAYFINDER:'damage',RAVAGER:'damage',HEXWEAVER:'damage',KNIFE_DANCER:'damage',DAWNKEEPER:'support',STONECALLER:'support'};
const slots=['helmet','chest','gloves','legs','boots','cape','weapon','offhand','amulet','ring'];
const oneHand=new Set(['IRONWARDEN','BASTION','HEXWEAVER','DAWNKEEPER']);
const profile=new Set(['attack','defense','health','attack_defense','attack_health','defense_health']);
export function auditChoiceEquipmentSourcesV2(s){
 assert.equal(s.schema,'choice-equipment-source-review-v1');
 assert.equal(s.authority,'READ_ONLY_REVIEW_NO_RUNTIME');assert.equal(s.releaseActivation,false);
 assert.equal(s.sourceCommit,'087be0d98978c7fdf4889f9a1c4f74c13cafb233');
 assert.equal(s.sources.length,4);assert.ok(s.sources.every(x=>/^[a-f0-9]{40}$/.test(x.blobSha)));
 const items=new Map(s.entries.map(x=>[x.id,x])),sets=new Map(s.sets.map(x=>[x.id,x])),forge=new Map(s.forge.map(x=>[x.id,x])),recipes=new Map(s.recipes.map(x=>[x.id,x]));
 assert.equal(items.size,479);assert.equal(items.size,s.entries.length);assert.equal(sets.size,95);assert.equal(sets.size,s.sets.length);assert.equal(forge.size,94);assert.equal(forge.size,s.forge.length);assert.equal(recipes.size,188);assert.equal(recipes.size,s.recipes.length);
 // The December 7 removal eliminated exactly 75 standalone Forge pieces and
 // their 150 recipe routes. Their absence is a required current-scope invariant.
 const retiredArmor=id=>/^EQ2_(EXP|ALT|SOLO)_/.test(id);
 assert.ok([...items.keys(),...forge.keys(),...recipes.values()].every(x=>!retiredArmor(typeof x==='string'?x:x.pieceId)));
 assert.equal(s.retired.length,10);assert.equal(new Set(s.retired).size,10);for(const id of s.retired)assert.ok(!items.has(id)&&!forge.has(id));
 for(const x of items.values()){
  assert.ok(slots.includes(x.slot)&&Number.isInteger(x.tier)&&x.tier>=1&&x.tier<=5);
  assert.equal(x.mayMint,false);assert.equal(x.mayEquip,false);assert.equal(x.combatEnabled,false);
  if(x.setId!==null){const set=sets.get(x.setId);assert.ok(set&&set.tier===x.tier&&set.members.includes(x.id));}
  if(x.group==='pinned_forge_169'){
   const f=forge.get(x.id);assert.ok(f&&f.tier===x.tier&&f.slot===x.slot&&(f.setId??null)===x.setId);
   assert.ok(profile.has(f.profile)&&Object.values(roles).includes(f.role));
   assert.equal(x.recipeIds.length,2);
   const routes=x.recipeIds.map(id=>recipes.get(id));assert.ok(routes.every(r=>r&&r.pieceId===x.id&&r.tier===x.tier));assert.deepEqual(routes.map(r=>r.route).sort(),['alternate','foundation']);
  }else assert.ok(!forge.has(x.id));
 }
 let thresholds=0;for(const set of sets.values()){
  assert.equal(set.combatEnabled,false);assert.equal(set.members.length,new Set(set.members).size);
  assert.ok(set.members.every(id=>items.get(id)?.setId===set.id));assert.ok(set.thresholds.every(n=>Number.isInteger(n)&&n>=2&&n<=set.members.length));thresholds+=set.thresholds.length;
 }
 assert.equal(thresholds,195);
 for(const r of recipes.values())assert.ok(forge.has(r.pieceId)&&items.get(r.pieceId).recipeIds.includes(r.id));
 const coverage=[];for(let tier=1;tier<=5;tier++)for(const [classId,role] of Object.entries(roles)){
  const required=slots.filter(slot=>slot!=='offhand'||oneHand.has(classId));
  const candidates=required.map(slot=>{
   const original=[...forge.values()].filter(x=>x.tier===tier&&x.slot===slot&&x.role===role&&(!x.classRestriction||x.classRestriction===classId));
   const review=[...items.values()].filter(x=>x.tier===tier&&x.slot===slot&&(slot==='weapon'||slot==='offhand'?x.classId===classId:x.role===role));
   return {slot,original:original.map(x=>x.id).sort(),reviewOnly:review.filter(x=>!forge.has(x.id)).map(x=>x.id).sort()};
  });
  const weapon=candidates.find(x=>x.slot==='weapon');if(tier<=4){assert.equal(weapon.original.length,1);const w=forge.get(weapon.original[0]);assert.equal(w.hands==='one',oneHand.has(classId));if(classId==='KNIFE_DANCER')assert.equal(w.hands,'dual');}
  coverage.push({tier,classId,role,requiredSlots:required.length,sourceBackedSlots:candidates.filter(x=>x.original.length).length,missingOriginal:candidates.filter(x=>!x.original.length).map(x=>x.slot),missingRoleTaggedReview:candidates.filter(x=>!x.original.length&&!x.reviewOnly.length).map(x=>x.slot),candidates});
 }
 const byTier=[1,2,3,4,5].map(tier=>({tier,review:[...items.values()].filter(x=>x.tier===tier).length,original:[...forge.values()].filter(x=>x.tier===tier).length,fullOriginalClassLoadouts:coverage.filter(x=>x.tier===tier&&x.requiredSlots===x.sourceBackedSlots).length}));
 return {byTier,coverage,oldCombatCraftGates:s.recipes.filter(r=>r.characterLevel>1).length,bossOnly:s.entries.filter(x=>x.status==='EXACT_FROZEN_BOSS_POOL_REVIEW_ONLY').length,missingBlueprint:s.entries.filter(x=>x.status==='BLUEPRINT_UNLOCK_AND_CANONICAL_RECIPE_MISSING').length,t5MissingAlternate:s.entries.filter(x=>x.status==='T5_SINGLE_DRAFT_RECIPE_NEEDS_ALTERNATE').length,thresholds,releaseActivation:false};
}
