'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),app=path.join(root,'apps/mobile');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const readJSON=p=>JSON.parse(read(p));
const cat=read('apps/mobile/src/content/equipment-v2-launch-preview.generated.ts');
const [gear,materials]=cat.split('export const LAUNCH_MATERIALS_V2');
const tuples=s=>s.split('\n').filter(l=>l.startsWith('["')).map(l=>JSON.parse(l.replace(/,$/,'')));
const pieces=tuples(gear),rows=tuples(materials),ids=new Set(rows.map(r=>r[0]));
assert.equal(pieces.length,423);assert.equal(ids.size,80);
assert.equal(new Set(pieces.map(p=>p[0])).size,423);
assert.ok(pieces.every(p=>!/^EQ2_(EXP_|SOLO_|ALT_(?!WEAPON))/.test(p[0])));
const registryNames=['resource-assets','core-material-assets','crafted-item-assets','ingredient-assets','cross-profession-assets','consumable-assets','misc-item-assets','asterfall-ingredient-assets','asterfall-ore-assets','asterfall-gathering-assets','arcane-material-assets','regional-resource-assets','guild-upgrade-component-art'];
const registries=registryNames.map(name=>[name,read('apps/mobile/src/theme/'+name+'.ts')]);
const handoff=readJSON('docs/art/eq2-material-recovery-crosswalk.json').items;
assert.equal(handoff.length,29);
const archived=new Set(handoff.filter(r=>r.launchMatch).map(r=>r.itemId));
assert.equal(archived.size,18);
const generatedManifest=readJSON('docs/art/eq2-material-generated-accepted.json').items;
const generated=new Set(generatedManifest.map(r=>r.id));
assert.equal(generated.size,generatedManifest.length);
for(const r of generatedManifest){assert.ok(ids.has(r.id),'unknown generated material '+r.id);assert.equal(r.assetPath,'apps/mobile/assets/material-icons-2-0/accepted/'+r.id+'.webp');}
for(const r of handoff)assert.equal(ids.has(r.itemId),r.launchMatch,r.itemId);
const byId=new Map(rows.map(r=>[r[0],r])),direct=new Map(),recursive=new Map();
const add=(m,key,id)=>{if(!m.has(key))m.set(key,new Set());m.get(key).add(id);};
function visit(id,seen,stack){
 assert.ok(byId.has(id),'Unknown material '+id);
 assert.ok(!stack.has(id),'Cycle '+id);
 if(seen.has(id))return;seen.add(id);
 for(const [input] of byId.get(id)[8]??[])visit(input,seen,new Set([...stack,id]));
}
for(const p of pieces){
 const recipe=p[10];if(!recipe)continue;
 const seen=new Set();
 for(const [id] of recipe[7]){add(direct,id,p[0]);visit(id,seen,new Set());}
 for(const id of seen)add(recursive,id,p[0]);
}
const materialMap=read('apps/mobile/src/theme/eq2-material-review-art.generated.ts');
const bindings=[...materialMap.matchAll(/^\s*([A-Z][A-Z0-9_]+):\s*require\('([^']+)'\),/gm)];
const bound=new Set();
for(const [,id,file] of bindings){
 assert.ok(ids.has(id)&&generated.has(id),'unexpected material binding '+id);
 assert.ok(!bound.has(id),'duplicate material binding '+id);bound.add(id);
 assert.equal(file,'../../assets/material-icons-2-0/accepted/'+id+'.webp');
 assert.ok(fs.existsSync(path.resolve(app,'src/theme',file)),'missing bound image '+id);
}
const expected=readJSON('docs/art/eq2-launch-material-art-coverage.json');
assert.equal(expected.rows.length,80);
const computed=rows.map(m=>{
 const [id,name,,tier,source]=m;
 const existingRegistry=registries.filter(([,text])=>new RegExp('^\\s*'+id+':','m').test(text)).map(([key])=>key);
 return {id,name,tier,source,existingRegistry,acceptedHandoff:archived.has(id),acceptedRuntime:generated.has(id),status:generated.has(id)?'accepted_runtime_art':existingRegistry.length?'existing_exact_id':archived.has(id)?'archive_needed':'art_source_needed',directRecipeCount:direct.get(id)?.size??0,recursiveRecipeCount:recursive.get(id)?.size??0};
});
assert.deepEqual(expected.rows,computed,'material coverage inventory drifted');
const priority=computed.filter(r=>r.status==='art_source_needed').sort((a,b)=>b.recursiveRecipeCount-a.recursiveRecipeCount||a.tier-b.tier||a.id.localeCompare(b.id)).map(r=>r.id);
assert.deepEqual(expected.priority,priority);
const counts=Object.fromEntries(['accepted_runtime_art','existing_exact_id','archive_needed','art_source_needed'].map(k=>[k,computed.filter(r=>r.status===k).length]));
const report={scope:'exact source declarations; binary/device QA separate',counts,acceptedRuntimeBindings:bound.size,remainingArchive:[...archived].filter(id=>!generated.has(id)).length,byTier:[1,2,3,4,5].map(t=>({tier:t,existing:computed.filter(r=>r.tier===t&&r.status==='existing_exact_id').length,archive:computed.filter(r=>r.tier===t&&r.status==='archive_needed').length,missing:computed.filter(r=>r.tier===t&&r.status==='art_source_needed').length})),priority};
console.log(JSON.stringify(report,null,2));
