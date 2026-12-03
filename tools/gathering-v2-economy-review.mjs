// Isolated expected-value economics, not live pricing or an economy authorization.
import {catalogue,previewGathering,rareDiscoveryBasisPoints} from './gathering-v2-resource-review.mjs';
const resources=new Map(catalogue.resources.map(r=>[r.itemId,r]));
const plans=new Map(catalogue.recipeReview.plans.map(p=>[p.candidateRecipeId,p]));
const deny=reason=>({reason,balanceApproved:false,mayCraft:false,mayMint:false,mayTrade:false});
function normalRate(r){const floor=(r.source.authoredLocation??r.source.locationCandidate).unlockLevel;return previewGathering(r.itemId,floor).expectedBaseUnitsPerHour;}
// Rare discoveries can occur incidentally on the SAME skill/tier node.
// For a targeted route, use the fastest available node in that group for residual rares.
// This is expected gathering effort, not a guarantee or elapsed-time simulation.
export function estimateRecipeEffort(id,batches=1){
 const plan=plans.get(id);
 if(!plan)return deny('unknown_recipe');
 if(!Number.isSafeInteger(batches)||batches<1||batches>10000)return deny('invalid_batches');
 const effort=Object.create(null),rows=[],rareInputs=[];
 for(const input of plan.inputs){
  const r=resources.get(input.itemId),quantity=input.quantity*batches;
  if(r.source.kind==='bonus_discovery'){rareInputs.push({r,quantity});continue;}
  const hours=quantity/normalRate(r);
  effort[r.skill]=(effort[r.skill]??0)+hours;
  rows.push({itemId:r.itemId,skill:r.skill,quantity,expectedGatherHours:hours,kind:'targeted'});
 }
 for(const {r,quantity} of rareInputs){
  const regular=rows.filter(x=>x.skill===r.skill&&x.kind==='targeted'&&resources.get(x.itemId).tier===r.tier);
  const incidental=regular.reduce((sum,x)=>sum+x.expectedGatherHours*(3600/resources.get(x.itemId).preview.seconds)*rareDiscoveryBasisPoints(resources.get(x.itemId),r)/10000,0);
  const fastestRareRate=Math.max(...catalogue.resources.filter(x=>x.skill===r.skill&&x.tier===r.tier&&x.source.kind==='targeted_node').map(x=>3600/x.preview.seconds*rareDiscoveryBasisPoints(x,r)/10000));
  const hours=Math.max(0,quantity-incidental)/fastestRareRate;
  effort[r.skill]=(effort[r.skill]??0)+hours;
  rows.push({itemId:r.itemId,skill:r.skill,quantity,expectedGatherHours:hours,expectedIncidental:incidental,kind:'rare_residual'});
 }
 return {...deny('review_only'),id,tier:plan.tier,batches,optionalRare:plan.optionalRare,inputs:rows,effortBySkill:effort,totalGatherHours:Object.values(effort).reduce((a,b)=>a+b,0),processingTimeIncluded:false};
}
export function economyAudit(){
 const recipes=catalogue.recipeReview.plans.map(p=>estimateRecipeEffort(p.candidateRecipeId));
 return {balanceApproved:false,releaseEnabled:false,recipes,tiers:catalogue.tiers.map(t=>{
  const regular=recipes.filter(r=>r.tier===t.tier&&!r.optionalRare),rare=recipes.filter(r=>r.tier===t.tier&&r.optionalRare);
  return {tier:t.tier,regularRoutes:regular.length,optionalRareRoutes:rare.length,standardMinMinutes:Math.min(...regular.map(r=>r.totalGatherHours))*60,standardMaxMinutes:Math.max(...regular.map(r=>r.totalGatherHours))*60,rareMinMinutes:Math.min(...rare.map(r=>r.totalGatherHours))*60,rareMaxMinutes:Math.max(...rare.map(r=>r.totalGatherHours))*60};
 })};
}
