/** Hidden exact-source audit, never grant or equip authority. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {LAUNCH_ZONE_BANDS,LAUNCH_REGIONAL_ENEMY_LEVELS}=require(process.argv[2]??'../backend/dist/server/progression/v2/combat-launch-balance.js');
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const report=read('docs/2-0/frostmarch-launch60-source-review-v1.json');
const f=read('docs/2-0/asterfall-frostmarch-material-family-review-v1.json').regions.find(r=>r.region==='Frostmarch');
assert.equal(report.releaseEnabled,false);assert.equal(report.sourceAuthorityVerified,false);
assert.equal(report.sources.length,f.sources.length);assert.equal(report.bills.length,f.bills.length);
const sources=new Map(report.sources.map(r=>[r.id,r]));
assert.equal(sources.size,f.sources.length);
const components=new Map(f.components.map(c=>[c.id,c]));
function leaves(id,stack=[]){
 assert(!stack.includes(id),'component cycle');
 if(sources.has(id))return [id];
 const c=components.get(id);assert(c,'missing component '+id);
 return Object.keys(c.inputs).flatMap(i=>leaves(i,[...stack,id]));
}
for(const s of f.sources){
 const r=sources.get(s.id);assert(r);assert.equal(r.sourceAuthorityVerified,false);
 if(s.source.enemies){
  assert.equal(r.kind,'combat');assert.deepEqual(r.sourceIds,s.source.enemies.map(e=>e.id));
  const mapped=r.sourceIds.map(id=>{const e=LAUNCH_REGIONAL_ENEMY_LEVELS.find(e=>e.id===id);assert(e);return e.level;});
  assert.equal(r.candidateCombatFloor,Math.min(...mapped));assert(r.candidateCombatFloor<60);
 }else if(s.source.kind==='boss_exclusive_candidate'){
  assert.equal(r.kind,'post_boss');assert.equal(r.candidateCombatFloor,60);
 }else{
  assert.equal(r.kind,'gather');assert.equal(r.professionLevel,s.source.level);
  const area=LAUNCH_ZONE_BANDS.find(z=>z.id===r.areaId&&z.region==='FROSTMARCH');assert(area);
  assert.equal(r.candidateCombatFloor,area.min);assert.equal(r.safeProfessionRouteRequired,true);
 }
}
for(const b of f.bills){
 const r=report.bills.find(r=>r.id===b.id);assert(r);
 const rawIds=[...new Set(Object.keys(b.inputs).flatMap(i=>leaves(i)))];
 assert.deepEqual(r.rawIds,rawIds);const s=rawIds.map(i=>sources.get(i));
 assert.equal(r.candidateCombatFloor,Math.max(...s.map(x=>x.candidateCombatFloor)));
 assert.equal(r.postBoss,s.some(x=>x.kind==='post_boss'));
 if(b.kind!=='prestige_boss_review'){assert.equal(r.postBoss,false);assert(r.candidateCombatFloor<60);}
}
console.log('PASS: '+report.sources.length+' exact Frostmarch material source candidates and '+report.bills.length+' example bill graphs; actual source authority still unverified');
