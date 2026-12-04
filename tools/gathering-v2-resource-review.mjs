// HIDDEN 2.0 review only. Never import into a runtime reward or inventory path.
import { readFileSync } from 'node:fs';
const path = new URL('../docs/2-0/gathering-v2-resource-families-review-v1.json', import.meta.url);
const freeze = x => { if (x && typeof x === 'object') { for (const v of Object.values(x)) freeze(v); Object.freeze(x); } return x; };
export const catalogue = freeze(JSON.parse(readFileSync(path, 'utf8')));
const skills = ['herbalism','mining','woodcutting','fishing'];
export const families = freeze({
 herbalism:['herb','fibre','sap','root_fungus','rare_blossom'],
 mining:['ore','stone','crystal','mineral','rare_gem'],
 woodcutting:['timber','bark','branch','wood_resin','rare_heartwood'],
 fishing:['food_fish','oily_fish','aquatic_material','shellfish','rare_catch']
});
const idPattern = /^[A-Z][A-Z0-9_]*$/;
const byId = new Map(catalogue.resources.map(r=>[r.itemId,r]));
export function validateCatalogue(c = catalogue) {
 const problems = [];
 if (c.releaseEnabled !== false || c.policy?.mayGrant !== false || c.policy?.mayTrade !== false) problems.push('release_fence');
 if (!Array.isArray(c.resources) || !Array.isArray(c.tiers)) return ['malformed_catalogue'];
 const ids = new Set(), nodes = new Set();
 const tierMap = new Map(c.tiers.map(t=>[t.tier,t]));
 if(c.tiers.length!==5 || tierMap.size!==5 || ![1,2,3,4,5].every(n=>tierMap.has(n))) problems.push('tier_shape');
 for (const r of c.resources) {
  if (!r || typeof r !== 'object') {problems.push('malformed_resource');continue;}
  if (typeof r.itemId!=='string' || !idPattern.test(r.itemId) || ids.has(r.itemId)) problems.push('item_identity');
  ids.add(r.itemId);
  if (!skills.includes(r.skill) || !tierMap.has(r.tier) || !families[r.skill]?.includes(r.family)) problems.push('family_identity');
  if (r.releaseEnabled!==false || r.mayGrant!==false || r.mayTrade!==false || r.source?.requiresSourceRegistration!==true) problems.push('source_fence');
  if (r.identityKind==='new_candidate' && !r.itemId.startsWith('EQ2_GATHER_')) problems.push('new_identity_namespace');
  if (!Array.isArray(r.uses) || !r.uses.length) problems.push('missing_sink');
  const p=r.preview, s=r.source;
  if (!p || !s) {problems.push('missing_source');continue;}
  if(s.kind==='targeted_node'){
   if(p.rareReferenceSeconds!==undefined&&(!Number.isSafeInteger(p.rareReferenceSeconds)||p.rareReferenceSeconds<p.seconds))problems.push('rare_reference_seconds');
   const location=s.existingNodeId?s.authoredLocation:s.locationCandidate;
   if(!location||typeof location.zoneId!=='string'||!Number.isSafeInteger(location.unlockLevel)||location.unlockLevel<1) problems.push('location_identity');
   if(s.existingNodeId&&s.locationCandidate!==null)problems.push('location_identity');
  } else if(s.authoredLocation!==null||s.locationCandidate!==null)problems.push('location_identity');
  if (s.kind==='targeted_node') {
   if (typeof s.candidateNodeId!=='string' || !idPattern.test(s.candidateNodeId) || nodes.has(s.candidateNodeId) || (s.existingNodeId!==null && s.existingNodeId!==s.candidateNodeId)) problems.push('node_identity');
   nodes.add(s.candidateNodeId);
   if (!Number.isSafeInteger(p.seconds) || p.seconds<1 || !Number.isSafeInteger(p.quantityMin) || !Number.isSafeInteger(p.quantityMax) || p.quantityMin<1 || p.quantityMax<p.quantityMin || p.bonusChance!==null) problems.push('target_preview');
  } else if (s.kind==='bonus_discovery') {
   if(s.candidateNodeId!==null || s.existingNodeId!==null || p.seconds!==null || p.quantityMin!==null || p.quantityMax!==null || !Number.isFinite(p.bonusChance) || p.bonusChance<=0 || p.bonusChance>=1) problems.push('rare_preview');
  } else problems.push('unknown_source_kind');
 }
 for(const skill of skills) for(let tier=1;tier<=5;tier++){
  const group=c.resources.filter(r=>r?.skill===skill&&r.tier===tier);
  if(group.length!==5 || new Set(group.map(r=>r.family)).size!==5 || group.filter(r=>r.source?.kind==='bonus_discovery').length!==1 || group.find(r=>r.family===families[skill][4])?.source?.kind!=='bonus_discovery') problems.push('group_coverage');
 }
 if(c.resources.length!==100) problems.push('catalogue_size');
 if(!Array.isArray(c.equipmentAlchemyHandoff)) problems.push('missing_handoff');
 else for(const link of c.equipmentAlchemyHandoff) if(!Array.isArray(link.materials)||!Array.isArray(link.outputRefs)||!link.outputRefs.length||link.materials.some(id=>!c.resources.some(r=>r?.itemId===id&&r.tier===link.tier))) problems.push('bad_handoff');
 const planIds=new Set(),covered=new Set();
 const resourceMap=new Map(c.resources.filter(r=>r&&typeof r==='object').map(r=>[r.itemId,r]));
 const plans=c.recipeReview?.plans;
 if(!Array.isArray(plans)||plans.length!==55) problems.push('recipe_coverage');
 else for(const plan of plans){
  if(!plan||typeof plan!=='object'){problems.push('recipe_identity');continue;}
  if(typeof plan.candidateRecipeId!=='string'||!plan.candidateRecipeId.startsWith('EQ2_GATHER_REVIEW_')||planIds.has(plan.candidateRecipeId)||!tierMap.has(plan.tier)||typeof plan.outputRef!=='string'||!idPattern.test(plan.outputRef))problems.push('recipe_identity');
  planIds.add(plan.candidateRecipeId);
  if(plan.mayCraft!==false||plan.mayMint!==false||plan.mayTrade!==false||plan.balanceApproved!==false||plan.requiresSecondarySkill!==false||plan.requiresCombatLevel!==false||plan.requiresRegisteredSourceReceipts!==true)problems.push('recipe_fence');
  if(!Array.isArray(plan.inputs)||!plan.inputs.length){problems.push('recipe_input');continue;}
  let rareCount=0;const local=new Set();
  for(const input of plan.inputs){
   const r=resourceMap.get(input?.itemId);
   if(!r||r.tier!==plan.tier||local.has(input?.itemId)||!Number.isSafeInteger(input?.quantity)||input.quantity<1){problems.push('recipe_input');continue;}
   local.add(input.itemId);covered.add(input.itemId);
   if(r.source?.kind==='bonus_discovery')rareCount++;
  }
  if((plan.optionalRare===true?rareCount!==1:plan.optionalRare!==false||rareCount!==0))problems.push('rare_recipe_boundary');
 }
 if(covered.size!==c.resources.length)problems.push('recipe_coverage');
 return problems;
}
const fail = reason => ({reason,releaseEnabled:false,mayGrant:false,mayStartActivity:false,mayTrade:false});
export function gatheringReviewView(skill,tier) {
 if(!skills.includes(skill)||!Number.isInteger(tier)||tier<1||tier>5) return [];
 return catalogue.resources.filter(r=>r.skill===skill&&r.tier===tier);
}
/** Candidate per-action chance calibrated against base cycle (not boosted
 * duration). Speed bonuses still increase discovery opportunities. Method
 * and rare modifiers apply once; round only the final probability. */
export function rareDiscoveryBasisPoints(target,rare,methodRareBps=10000,rareBonusBps=0){
 if(target.source.kind!=='targeted_node'||rare.source.kind!=='bonus_discovery'||target.skill!==rare.skill||target.tier!==rare.tier)throw Error('rare_source_mismatch');
 const reference=target.preview.rareReferenceSeconds??target.preview.seconds;
 if(!Number.isSafeInteger(reference)||reference<target.preview.seconds||!Number.isSafeInteger(methodRareBps)||methodRareBps<0||!Number.isSafeInteger(rareBonusBps)||rareBonusBps<0)throw Error('invalid_rare_policy');
 return Math.min(10000,Math.round(Math.round(rare.preview.bonusChance*10000)*target.preview.seconds/reference*(methodRareBps/10000)*(1+rareBonusBps/10000)));
}
// Expected values are illustration only, not a simulator, RNG, or a grant.
// Legacy-node pace is deliberately NOT replaced; these are new balance candidates.
export function previewGathering(itemId, professionLevel) {
 if(typeof itemId!=='string'||!byId.has(itemId)) return fail('unknown_item');
 if(!Number.isSafeInteger(professionLevel)||professionLevel<1) return fail('invalid_profession_level');
 const r=byId.get(itemId), tier=catalogue.tiers.find(t=>t.tier===r.tier);
 if(r.source.kind!=='targeted_node') return fail('rare_discovery_not_targetable');
 const location=r.source.authoredLocation??r.source.locationCandidate;
 if(professionLevel<location.unlockLevel) return fail('provisional_profession_floor');
 const rare=gatheringReviewView(r.skill,r.tier).find(x=>x.source.kind==='bonus_discovery');
 const actionsPerHour=3600/r.preview.seconds;
 return {...fail('review_only'),itemId:r.itemId,sourceId:r.source.candidateNodeId,existingNodeId:r.source.existingNodeId,
  professionLevelCandidate:location.unlockLevel,groupingLevelCandidate:tier.reviewLevel,location,requiresAuthoritativeTravelEntitlement:true,
  expectedActionsPerHour:actionsPerHour,expectedBaseUnitsPerHour:actionsPerHour*(r.preview.quantityMin+r.preview.quantityMax)/2,
  bonusDiscovery:{itemId:rare.itemId,chancePerAction:rareDiscoveryBasisPoints(r,rare)/10000,expectedUnitsPerHour:actionsPerHour*rareDiscoveryBasisPoints(r,rare)/10000}};
}
if(validateCatalogue().length) throw new Error('Invalid gathering review catalogue: '+validateCatalogue().join(', '));
