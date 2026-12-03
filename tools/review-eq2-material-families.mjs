// Review-only: validates design graph, does not register items or award loot.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export function reviewMaterialFamilies(data,regionalContent){
 assert.equal(data.schema,'eq2-sunscar-material-family-review-v1');
 assert.equal(data.status,'REVIEW_ONLY_NOT_AUTHORIZED');
 assert.equal(data.releaseEnabled,false);
 for(const key of ['sourceGrantAuthorized','materialRegistrationAuthorized','recipeMintAuthorized'])assert.equal(data.rules[key],false);
 const sources=new Map(data.sources.map(s=>[s.id,s]));
 const components=new Map(data.components.map(c=>[c.id,c]));
 assert.equal(sources.size,data.sources.length);assert.equal(components.size,data.components.length);
 for(const id of sources.keys())assert(!components.has(id),'Duplicate raw/component identity '+id);
 const enemyRows=new Map([...regionalContent.matchAll(/id:'(SUNMON_\d+)',name:'([^']+)',level:(\d+).*?drops:\[([^\]]*)\]/g)].map(m=>[m[1],{level:Number(m[3]),hooks:[...m[4].matchAll(/'([^']+)'/g)].map(h=>h[1])}]));
 assert(enemyRows.size>0,'Missing enemy evidence');
 const pendingHooks=[];
 for(const s of sources.values()){
  assert(['bulk','uncommon','rare'].includes(s.scarcity));
  assert(['existing_identity','prior_draft','new_candidate'].includes(s.status));
  if(s.source.enemies){
   assert(s.source.enemies.length>0);
   for(const e of s.source.enemies){
    const row=enemyRows.get(e.id);assert(row,'Unknown enemy '+e.id);
    assert.equal(row.level,e.level,'Enemy level changed '+e.id);
    if(e.hook===null)pendingHooks.push({material:s.id,enemy:e.id,reason:'NEW_HOOK_REQUIRED'});
    else assert(row.hooks.includes(e.hook),'Unknown hook '+e.id+':'+e.hook);
   }
  }else if(s.source.regionalHook){
   assert(regionalContent.includes("id:'"+s.source.regionalHook+"'"),'Unknown regional resource '+s.id);
  }else assert.equal(s.source.kind,'gather_candidate');
 }
 const positive=n=>Number.isSafeInteger(n)&&n>0;
 const usages=new Map([...sources.keys(),...components.keys()].map(id=>[id,0]));
 for(const c of components.values()){
  assert(positive(c.output));
  for(const [id,q] of Object.entries(c.inputs)){assert(positive(q));assert(usages.has(id),'Unknown component input '+id);assert((sources.get(id)??components.get(id)).tier<=c.tier,'Higher tier prerequisite '+id);usages.set(id,usages.get(id)+1);}
 }
 const expand=(id,q,ancestors,raw,used)=>{
  assert(!ancestors.has(id),'Component cycle '+id);
  if(sources.has(id)){raw[id]=(raw[id]??0)+q;return;}
  const c=components.get(id);assert(c,'Unknown ingredient '+id);used.add(id);
  for(const [key,n] of Object.entries(c.inputs))expand(key,q*n/c.output,new Set([...ancestors,id]),raw,used);
 };
 // Verify even components not used by a particular sample.
 for(const id of components.keys())expand(id,1,new Set(),{},new Set());
 const billIds=new Set();
 const bills=data.bills.map(b=>{
  assert(!billIds.has(b.id));billIds.add(b.id);
  const raw={},used=new Set();
  for(const [id,q] of Object.entries(b.inputs)){
   assert(positive(q));assert(usages.has(id));assert((sources.get(id)??components.get(id)).tier<=b.tier);usages.set(id,usages.get(id)+1);
   expand(id,q,new Set(),raw,used);
  }
  const materials=Object.keys(raw).map(id=>sources.get(id));
  const minSourceLevel=Math.max(...materials.map(m=>m.source.enemies?Math.min(...m.source.enemies.map(e=>e.level)):m.source.level));
  assert(minSourceLevel<=b.candidateEarliestLevel,'Candidate source level exceeds bill level '+b.id);
  const rare=materials.filter(s=>s.scarcity==='rare').map(s=>s.id);
  const families=[...new Set(materials.map(s=>s.family))].sort();
  const candidateSources=materials.filter(s=>s.source.kind.endsWith('_candidate')).map(s=>s.id);
  return {id:b.id,tier:b.tier,kind:b.kind,underlyingResourceCount:materials.length,directComponentCount:Object.keys(b.inputs).filter(id=>components.has(id)).length,recursiveComponentCount:used.size,rare,materialFamilies:families,minSourceLevel,candidateEarliestLevel:b.candidateEarliestLevel,candidateSources,rawBatchEquivalent:raw};
 });
 return {status:data.status,sources:sources.size,components:components.size,newRawCandidates:data.sources.filter(s=>s.status==='new_candidate').length,pendingHooks,bills,unused:[...usages].filter(([id,n])=>!n).map(([id])=>id),limits:'Source hooks and levels are design evidence only. No verified grants, node IDs, item registry, source effort shares, craft skill gates, batch ceilings or final bill balance. Source-level check ignores combat/region unlock and actual runtime coverage.'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const data=JSON.parse(readFileSync(path.join(root,'docs/2-0/sunscar-material-family-review-v1.json'),'utf8'));
 const regional=readFileSync(path.join(root,'backend/src/server/content/sunscar-region-v20.ts'),'utf8');
 console.log(JSON.stringify(reviewMaterialFamilies(data,regional),null,2));
}
