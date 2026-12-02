// Offline, non-authorizing data audit. No registration or game-state mutations.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export function reviewRegions(data,{legacyMonsters,legacySkills,frostContent}){
 assert.equal(data.schema,'eq2-asterfall-frostmarch-material-families-v1');
 assert.equal(data.status,'REVIEW_ONLY_NOT_AUTHORIZED');
 for(const k of ['releaseEnabled','sourceGrantAuthorized','materialRegistrationAuthorized','recipeMintAuthorized'])assert.equal(data[k],false);
 const positive=n=>Number.isSafeInteger(n)&&n>0;
 const legacy=new Map([...legacyMonsters.matchAll(/id:'([^']+)',name:'[^']+',level:(\d+).*?unlockLevel:(\d+).*?drops:\[([^\]]*)\]/g)].map(m=>[m[1],{level:Number(m[3]),items:[...m[4].matchAll(/itemId:'([^']+)'/g)].map(x=>x[1])}]));
 const nodes=new Map([...legacySkills.matchAll(/id:'([^']+)',skillId:'[^']+',name:'[^']+',unlockLevel:(\d+).*?itemId:'([^']+)'/g)].map(m=>[m[1],{level:Number(m[2]),item:m[3]}]));
 const frost=new Map([...frostContent.matchAll(/id:'(FRMON_\d+)',name:'[^']+',level:(\d+).*?drops:\[([^\]]*)\]/g)].map(m=>[m[1],{level:Number(m[2]),hooks:[...m[3].matchAll(/'([^']+)'/g)].map(x=>x[1])}]));
 const frostResources=new Map([...frostContent.matchAll(/id:'(FRRES_\d+)',name:'[^']+',source:'[^']+',skill:'[^']+',requiredLevel:(\d+)/g)].map(m=>[m[1],Number(m[2])]));
 assert(legacy.size&&nodes.size&&frost.size&&frostResources.size,'Missing source evidence');
 const seenIds=new Set(),seenBills=new Set(),results=[];
 for(const region of data.regions){
  const raw=new Map(region.sources.map(s=>[s.id,s])),components=new Map(region.components.map(c=>[c.id,c]));
  assert.equal(raw.size,region.sources.length);assert.equal(components.size,region.components.length);
  const uses=new Map();
  for(const s of [...raw.values(),...components.values()]){assert(!seenIds.has(s.id),'Duplicate identity '+s.id);seenIds.add(s.id);uses.set(s.id,0);}
  const sourceLevel=new Map(),unresolved=new Map();
  for(const s of raw.values()){
   const o=s.source;let level=o.level??null,reason=null;
   assert(['bulk','uncommon','rare'].includes(s.scarcity));
   switch(o.kind){
    case 'existing_gather_definition':{
     const node=nodes.get(o.node);assert(node,'Missing node '+o.node);assert.equal(node.item,s.id);assert.equal(node.level,o.level);
     break;}
    case 'legacy_enemy_candidate':{
     const enemy=legacy.get(o.enemy);assert(enemy,'Missing legacy enemy '+o.enemy);assert.equal(enemy.level,o.level);
     if(o.existingDrop)assert(enemy.items.includes(s.id),'Missing legacy drop '+s.id);
     else reason='NEW_DROP_OR_ALIAS_REQUIRED';
     break;}
    case 'unresolved_gather_candidate':reason='GATHER_SOURCE_UNRESOLVED';break;
    case 'frostmarch_enemy_candidate':
     assert(o.enemies.length);for(const e of o.enemies){const row=frost.get(e.id);assert(row,'Missing frost enemy '+e.id);assert.equal(row.level,e.level);if(e.hook!==null)assert(row.hooks.includes(e.hook),'Missing hook '+e.hook);}
     level=Math.min(...o.enemies.map(e=>e.level));reason=o.enemies.some(e=>e.hook===null)?'NEW_HOOK_REQUIRED':'DRAFT_HOOK_NOT_GRANT';break;
    case 'frostmarch_gather_candidate':assert.equal(frostResources.get(o.hook),o.level);reason='DRAFT_RESOURCE_NOT_GRANT';break;
    case 'boss_exclusive_candidate':assert(frostContent.includes("id:'"+o.boss+"'"));assert.equal(frostResources.get(o.hook),o.level);reason='BOSS_REWARD_AUTHORITY_UNVERIFIED';break;
    default:throw Error('Unknown source kind');
   }
   sourceLevel.set(s.id,level);if(reason)unresolved.set(s.id,reason);
  }
  for(const c of components.values()){
   assert(positive(c.output));
   for(const [id,q] of Object.entries(c.inputs)){assert(positive(q));assert(uses.has(id),'Unknown input '+id);assert((raw.get(id)??components.get(id)).tier<=c.tier);uses.set(id,uses.get(id)+1);}
  }
  const expand=(id,q,ancestors,out,used)=>{
   assert(!ancestors.has(id),'Processing cycle '+id);
   if(raw.has(id)){out[id]=(out[id]??0)+q;return;}
   const c=components.get(id);assert(c);used.add(id);
   for(const [key,n] of Object.entries(c.inputs))expand(key,q*n/c.output,new Set([...ancestors,id]),out,used);
  };
  for(const id of components.keys())expand(id,1,new Set(),{},new Set());
  const bills=region.bills.map(b=>{
   assert(!seenBills.has(b.id));seenBills.add(b.id);
   const expanded={},used=new Set();
   for(const [id,q] of Object.entries(b.inputs)){assert(positive(q));assert(uses.has(id));assert((raw.get(id)??components.get(id)).tier<=b.tier);uses.set(id,uses.get(id)+1);expand(id,q,new Set(),expanded,used);}
   const ids=Object.keys(expanded),levels=ids.map(id=>sourceLevel.get(id));
   const knownFloor=Math.max(...levels.filter(n=>n!==null));
   assert(knownFloor<=b.candidateLevel,'Source after candidate level '+b.id);
   const rare=ids.filter(id=>raw.get(id).scarcity==='rare');
   const bossInputs=ids.filter(id=>raw.get(id).source.kind==='boss_exclusive_candidate');
   if(b.kind==='starter'||b.kind==='ordinary_entry'){assert.equal(rare.length,0);assert.equal(bossInputs.length,0);}
   if(b.kind.startsWith('ordinary'))assert.equal(bossInputs.length,0);
   return {id:b.id,kind:b.kind,underlyingResources:ids.length,directComponents:Object.keys(b.inputs).filter(id=>components.has(id)).length,rare,knownFloor,unknownFloor:levels.includes(null),unverifiedSources:ids.filter(id=>unresolved.has(id)),rawBatchEquivalent:expanded};
  });
  results.push({region:region.region,sources:raw.size,components:components.size,newRawCandidates:[...raw.values()].filter(s=>s.status==='new_candidate').length,bills,unused:[...uses].filter(([id,n])=>!n).map(([id])=>id),unresolved:Object.fromEntries(unresolved)});
 }
 return {status:data.status,regions:results,limits:'Source definitions and floor checks only; region/skill access, real grants, source aliases, final tier ladder, recipe rates, crafting skill gates and independent profession routes remain unverified. Batch equivalent quantities are not literal discrete costs.'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const read=p=>readFileSync(path.join(root,p),'utf8');
 console.log(JSON.stringify(reviewRegions(JSON.parse(read('docs/2-0/asterfall-frostmarch-material-family-review-v1.json')),{legacyMonsters:read('apps/mobile/src/content/monsters.ts'),legacySkills:read('apps/mobile/src/content/skills.ts'),frostContent:read('backend/src/server/content/frostmarch-region-v21.ts')}),null,2));
}
