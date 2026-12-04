// Hidden Equipment 2.0 pacing review only. Never import into runtime crafting.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

export const POLICY=Object.freeze({
 1:{bulk:100,scarce:100,assembly:100},
 2:{bulk:110,scarce:110,assembly:105},
 3:{bulk:120,scarce:115,assembly:110},
 4:{bulk:125,scarce:120,assembly:115},
 5:{bulk:130,scarce:125,assembly:120},
});
export const SOURCE_BLOB='0c8b9f0c0209ea3bf075664e37d864b64cc9a792';
const bulk=new Set([
 'EQ2_COPPER_BAR','EQ2_GREENWOOD_PLANK','EQ2_BOAR_LEATHER','EQ2_MOSS_CLOTH',
 'EQ2_IRON_BAR','EQ2_IRONWOOD_PLANK','EQ2_WOLF_LEATHER','EQ2_THORN_CLOTH',
 'EQ2_SUNSCAR_LEATHER','EQ2_DUNE_CLOTH','EQ2_TREATED_DUNEWOOD','SUNSTONE_INGOT',
 'EQ2_GLASSBOUND_ALLOY_BAR','EQ2_REINFORCED_DUNEWOOD','EQ2_HARDENED_SUNSCAR_LEATHER','EQ2_SOULWEAVE_CLOTH',
]);
const scarce=new Set([
 'EQ2_BOAR_TUSK','EQ2_RIVERSTONE','IRONWOOD_FANG','EQ2_TROLL_SINEW','EQ2_THORNSTONE',
 'EQ2_SUNSCAR_SCALE','EQ2_MIRAGEFANG_CORE','AMBERGLASS','EQ2_GLASSBOUND_PLATE','EQ2_GLASSHEART_FRAGMENT','EQ2_GLASSBOUND_SHARD',
]);
const fixed=new Set(['VERDANT_BINDING_RESIN','IRONWOOD_BINDING_RESIN','SUNSCAR_DUNE_BINDER','GLASSBOUND_BINDER']);
export function materialClass(id){
 if(bulk.has(id))return 'bulk';
 if(scarce.has(id))return 'scarce';
 if(fixed.has(id))return 'fixed';
 throw new Error('Unclassified material; review before scaling: '+id);
}
function safe(n){return Number.isSafeInteger(n)&&n>0;}
function scale(n,pct){if(!safe(n)||!safe(pct)||!Number.isSafeInteger(n*pct))throw Error('Invalid cost');return Math.max(n,Math.round(n*pct/100));}
export function projectRecipe(recipe){
 if(recipe.reviewOnly!==true||recipe.craftable!==false||recipe.mayMint!==false)throw Error('Only disabled review recipes may be projected');
 const p=POLICY[recipe.tier];
 if(!p||recipe.tier===5)throw Error('T5 policy proposed only: no reconciled T5 recipe basis');
 const seen=new Set();
 const inputs=recipe.inputs.map(input=>{
  if(seen.has(input.itemId))throw Error('Duplicate ingredient '+input.itemId);
  seen.add(input.itemId);
  const kind=materialClass(input.itemId);
  return {...input,quantity:scale(input.quantity,kind==='fixed'?100:p[kind])};
 });
 return {...recipe,inputs,seconds:scale(recipe.seconds,p.assembly),reviewOnly:true,craftable:false,mayMint:false};
}
// Expand only known review processing recipes. A fractional value is a
// long-run batch equivalent, not a literal crafting requirement or a payout.
export function expandKnownProcessing(inputs,processing){
 const expanded={};
 const expand=(id,quantity,ancestors)=>{
  if(ancestors.has(id))throw Error('Processing cycle '+id);
  const row=processing.get(id);
  if(!row){expanded[id]=(expanded[id]??0)+quantity;return;}
  if(!safe(row.quantity))throw Error('Invalid processing output '+id);
  const next=new Set([...ancestors,id]);
  for(const [key,n] of Object.entries(row.inputs)){
   if(!safe(n))throw Error('Invalid processing input '+key);
   expand(key,quantity*n/row.quantity,next);
  }
 };
 for(const {itemId,quantity} of inputs)expand(itemId,quantity,new Set());
 return expanded;
}
const ratio=(a,b)=>b?Math.round((a/b-1)*10000)/100:null;
export function audit(dataset){
 assert.equal(dataset.schema,'eq2-t1-t4-48-set-unified-recipe-review-v3');
 const processing=new Map(dataset.processingReview.map(row=>[row.output,row]));
 assert.equal(processing.size,dataset.processingReview.length);
 const ids=new Set();
 const totals=new Map();
 const pairs=new Map();
 for(const recipe of dataset.recipes){
  assert(!ids.has(recipe.id));ids.add(recipe.id);
  const next=projectRecipe(recipe);
  assert.equal(next.gold,recipe.gold);assert.equal(next.xp,recipe.xp);
  assert.equal(next.craftCombatLevelRequired,recipe.craftCombatLevelRequired);
  const pair=pairs.get(recipe.pieceId)??[];
  pair.push({before:recipe,after:next});pairs.set(recipe.pieceId,pair);
  const tier=totals.get(recipe.tier)??{routes:0,bulkBefore:0,bulkAfter:0,scarceBefore:0,scarceAfter:0,secondsBefore:0,secondsAfter:0,expandedBefore:{},expandedAfter:{}};
  tier.routes++;
  for(const [i,input] of recipe.inputs.entries()){
   const kind=materialClass(input.itemId);
   if(kind==='fixed'){assert.equal(next.inputs[i].quantity,input.quantity);continue;}
   tier[kind+'Before']+=input.quantity;tier[kind+'After']+=next.inputs[i].quantity;
  }
  tier.secondsBefore+=recipe.seconds;tier.secondsAfter+=next.seconds;
  for(const [field,inputs] of [['expandedBefore',recipe.inputs],['expandedAfter',next.inputs]]){
   for(const [id,q] of Object.entries(expandKnownProcessing(inputs,processing)))tier[field][id]=(tier[field][id]??0)+q;
  }
  totals.set(recipe.tier,tier);
 }
 // Preserve the draft's route parity for mandatory scarce components and binders.
 const preexistingRouteDifferences=[];
 for(const [pieceId,pair] of pairs){
  assert.equal(pair.length,2);
  assert.equal(new Set(pair.map(x=>x.after.route)).size,2);
  const signature=r=>JSON.stringify(r.inputs.filter(i=>materialClass(i.itemId)!=='bulk').map(i=>[i.itemId,i.quantity]).sort((a,b)=>a[0].localeCompare(b[0])));
  if(signature(pair[0].before)===signature(pair[1].before))assert.equal(signature(pair[0].after),signature(pair[1].after));
  else preexistingRouteDifferences.push(pieceId);
 }
 const result=[...totals].map(([tier,t])=>({tier,routes:t.routes,bulkChangePct:ratio(t.bulkAfter,t.bulkBefore),scarceChangePct:ratio(t.scarceAfter,t.scarceBefore),assemblyChangePct:ratio(t.secondsAfter,t.secondsBefore),
  knownExpandedMaterialChanges:Object.keys(t.expandedBefore).sort().map(id=>({id,before:t.expandedBefore[id],after:t.expandedAfter[id],changePct:ratio(t.expandedAfter[id],t.expandedBefore[id])}))}));
 return {status:'REVIEW_ONLY_NOT_AUTHORIZED',recipes:ids.size,pieces:pairs.size,tiers:result,preexistingRouteDifferences,t5:'Targets only; no reconciled recipe authority',limits:'Equal recipe-route weighting, not player demand; known processing only, binders not expanded; no source yield, pity, gold income, combat sustain or live custody verification.'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const filename=process.argv[2];if(!filename)throw Error('Usage: node tools/review-eq2-slower-pacing.mjs <pinned-v3-json>');
 const raw=readFileSync(filename);
 const sha=createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex');
 if(sha!==SOURCE_BLOB)throw Error('Recipe source changed: review provenance and material classification before recalibration');
 console.log(JSON.stringify(audit(JSON.parse(raw.toString('utf8'))),null,2));
}
