// Read-only acquisition sensitivity, not a loot table or runtime configuration.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {SOURCE_BLOB,projectRecipe,expandKnownProcessing} from './review-eq2-slower-pacing.mjs';

// Hypothetical effective rates after normalization; never reuse as a live award policy.
// Each row has an independent single-material budget. Do not add across rows:
// shared enemy drops can overlap and gathering/processing/food time is omitted.
export const ASSUMPTIONS=Object.freeze({
 EQ2_BOAR_TUSK:{chance:.40,min:1,max:2,kind:'hunt'},
 IRONWOOD_FANG:{chance:.40,min:1,max:2,kind:'hunt'},
 EQ2_TROLL_SINEW:{chance:.12,min:1,max:1,kind:'hunt'},
 EQ2_SUNSCAR_SCALE:{chance:.35,min:1,max:2,kind:'hunt'},
 EQ2_MIRAGEFANG_CORE:{chance:.12,min:1,max:1,kind:'hunt'},
 EQ2_GLASSBOUND_PLATE:{chance:.35,min:1,max:2,kind:'hunt'},
 EQ2_GLASSHEART_FRAGMENT:{chance:.10,min:1,max:1,kind:'hunt'},
 EQ2_SUNSCAR_HIDE:{chance:.65,min:2,max:4,kind:'hunt'},
 EQ2_GLASSBOUND_DUST:{chance:1,min:1,max:2,kind:'gather'},
});
export const THROUGHPUT=Object.freeze({hunt:[20,40,60],gather:[20,40,60]});
// Exact finite-state absorbing distribution with an explicit one-roll model.
// Probability of reaching target by attempt n = mass in absorbing state.
export function attemptsFor(target,chance,min,max){
 if(!Number.isSafeInteger(target)||target<1||target>10000||!Number.isFinite(chance)||chance<=0||chance>1||!Number.isSafeInteger(min)||!Number.isSafeInteger(max)||min<1||max<min||max>100)throw Error('Invalid acquisition assumption');
 const weights=Array.from({length:max-min+1},(_,i)=>[i+min,chance/(max-min+1)]);
 let current=new Float64Array(target+1);current[0]=1;
 let n=0,p50=0,p90=0;
 while(!p90&&n<100000){
  n++;
  const next=new Float64Array(target+1);
  next[target]=current[target];
  for(let i=0;i<target;i++){
   const mass=current[i];if(!mass)continue;
   next[i]+=mass*(1-chance);
   for(const [qty,p] of weights)next[Math.min(target,i+qty)]+=mass*p;
  }
  current=next;
  if(!p50&&current[target]>=.5-1e-12)p50=n;
  if(current[target]>=.9-1e-12)p90=n;
 }
 if(!p90)throw Error('Acquisition quantile exceeded review bound');
 // Fluid mean ignores final-roll overshoot when quantities can exceed one.
 return {fluidMeanAttempts:target/(chance*(min+max)/2),p50Attempts:p50,p90Attempts:p90};
}
const round=n=>Math.round(n*100)/100;
export function acquisitionAudit(dataset){
 assert.equal(dataset.schema,'eq2-t1-t4-48-set-unified-recipe-review-v3');
 const processing=new Map(dataset.processingReview.map(row=>[row.output,row]));
 const candidates=new Map();
 const sets=new Map();
 const routeIds=new Set();
 for(const recipe of dataset.recipes){
  if(routeIds.has(recipe.id))throw Error('Duplicate recipe');
  routeIds.add(recipe.id);
  if(recipe.route!=='foundation')continue;
  const draft=projectRecipe(recipe);
  const expanded=expandKnownProcessing(draft.inputs,processing);
  for(const [id,quantity] of Object.entries(expanded)){
   if(!ASSUMPTIONS[id])continue;
   const key=recipe.tier+':'+id;
   const current=candidates.get(key);
   if(!current||quantity>current.quantity)candidates.set(key,{tier:recipe.tier,id,quantity,pieceId:recipe.pieceId});
  }
  if(recipe.group==='expanded_48_sets'&&recipe.setId){
   const set=sets.get(recipe.setId)??{tier:recipe.tier,id:recipe.setId,pieces:0,materials:{}};
   set.pieces++;sets.set(recipe.setId,set);
   for(const [id,q] of Object.entries(expanded))set.materials[id]=(set.materials[id]??0)+q;
  }
 }
 const estimate=(id,q)=>{
  const a=ASSUMPTIONS[id],target=Math.ceil(q);
  const attempts=attemptsFor(target,a.chance,a.min,a.max);
  return {material:id,quantity:target,assumption:a,...attempts,
   scenarios:THROUGHPUT[a.kind].map(rate=>({attemptsPerHour:rate,fluidMeanHours:round(attempts.fluidMeanAttempts/rate),p50Hours:round(attempts.p50Attempts/rate),p90Hours:round(attempts.p90Attempts/rate)}))};
 };
 const worstPieces=[...candidates.values()].map(row=>({tier:row.tier,pieceId:row.pieceId,...estimate(row.id,row.quantity)}));
 const maxSets=[];
 for(const [key,row] of candidates){
  const matching=[...sets.values()].filter(s=>s.tier===row.tier&&s.materials[row.id]>0);
  if(!matching.length)continue;
  const set=matching.reduce((a,b)=>a.materials[row.id]>=b.materials[row.id]?a:b);
  maxSets.push({tier:row.tier,setId:set.id,pieces:set.pieces,...estimate(row.id,set.materials[row.id])});
 }
 return {status:'REVIEW_ONLY_NOT_AUTHORIZED',routeCount:routeIds.size,expandedSetCount:sets.size,
  throughput:THROUGHPUT,worstFoundationPieces:worstPieces,maxExpandedSetDemand:maxSets,
  caveats:'Hypothetical rates and throughput, not class-specific combat measurements. Per-material marginal quantiles, not total time; ignores overlapping drops, processing, binders, batch ceilings, unlocks, pity, food and interruptions. Unknown materials not assigned a rate. T5 not projected.'};
}
export function selfTest(){
 assert.deepEqual(attemptsFor(3,1,1,1),{fluidMeanAttempts:3,p50Attempts:3,p90Attempts:3});
 assert.equal(attemptsFor(1,.1,1,1).p90Attempts,22);
 assert.equal(attemptsFor(1,.5,1,1).p50Attempts,1);
 assert.equal(attemptsFor(2,1,2,4).p90Attempts,1);
 assert.throws(()=>attemptsFor(0,.1,1,1));
 assert.throws(()=>attemptsFor(2,0,1,1));
 assert(attemptsFor(10,.2,1,1).p90Attempts>attemptsFor(10,.4,1,1).p90Attempts);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 selfTest();
 const filename=process.argv[2];if(!filename)throw Error('Usage: node tools/review-eq2-acquisition-time.mjs <pinned-v3-json>');
 const raw=readFileSync(filename);
 if(createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex')!==SOURCE_BLOB)throw Error('Recipe source changed');
 console.log(JSON.stringify(acquisitionAudit(JSON.parse(raw.toString('utf8'))),null,2));
}
