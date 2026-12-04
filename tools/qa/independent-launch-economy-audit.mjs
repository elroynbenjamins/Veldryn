#!/usr/bin/env node
// Read-only launch catalogue audit. No game state, network, grants or DB access.
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
const root=new URL('../../',import.meta.url);
const file=readFileSync(new URL('apps/mobile/src/content/equipment-v2-launch-preview.generated.ts',root),'utf8');
const parts=file.split('export const LAUNCH_MATERIALS_V2');
assert.equal(parts.length,2);
const parse=s=>s.split('\n').filter(l=>l.startsWith('[')).map(l=>JSON.parse(l.replace(/,\s*$/,'')));
const pieces=parse(parts[0]),materials=parse(parts[1]);
const unique=rows=>new Set(rows.map(r=>r[0])).size===rows.length;
assert(unique(pieces)&&unique(materials),'duplicate canonical identity');
const index=new Map(materials.map(r=>[r[0],r]));
const expand=(id,quantity,bag,stack=[])=>{
 const row=index.get(id);
 assert(row,'unregistered input: '+id);
 assert(!stack.includes(id),'cyclic component: '+[...stack,id].join(' -> '));
 assert(Number.isFinite(quantity)&&quantity>0,'invalid quantity');
 if(row[8]){
   assert(Number.isSafeInteger(row[7])&&row[7]>0,'invalid batch output: '+id);
   for(const [input,n] of row[8])expand(input,quantity*n/row[7],bag,[...stack,id]);
 }else bag.set(id,(bag.get(id)??0)+quantity);
};
const rows=pieces.filter(p=>p[10]).map(p=>{
 const recipe=p[10],bag=new Map();
 for(const [id,n] of recipe[7])expand(id,n,bag);
 return {id:p[0],tier:p[2],set:p[6],acquisition:p[8],gold:recipe[3],xp:recipe[4],seconds:recipe[5],rawUnits:[...bag.values()].reduce((s,n)=>s+n,0),huntDependent:[...bag.keys()].some(id=>/hunt|enemy/i.test(index.get(id)[4])),rawIds:[...bag.keys()].sort()};
});
const summary=values=>{
 const sorted=[...values].sort((a,b)=>a-b);
 if(!sorted.length)return null;
 return {min:sorted[0],lowerMedian:sorted[Math.floor((sorted.length-1)/2)],max:sorted.at(-1),sum:sorted.reduce((s,n)=>s+n,0)};
};
const sets=new Map();
for(const row of rows.filter(r=>r.set)){
 const s=sets.get(row.set)??{id:row.set,tier:row.tier,pieces:0,gold:0,seconds:0};
 assert.equal(s.tier,row.tier);
 s.pieces++;s.gold+=row.gold;s.seconds+=row.seconds;sets.set(row.set,s);
}
const tiers=[...new Set(pieces.map(p=>p[2]))].sort((a,b)=>a-b).map(tier=>{
 const a=rows.filter(r=>r.tier===tier),s=[...sets.values()].filter(r=>r.tier===tier);
 return {tier,recipes:a.length,assemblyGold:summary(a.map(r=>r.gold)),assemblySeconds:summary(a.map(r=>r.seconds)),amortizedRawUnits:summary(a.map(r=>r.rawUnits)),huntDependent:a.filter(r=>r.huntDependent).length,standardHuntDependent:a.filter(r=>r.huntDependent&&r.acquisition!=='rare_blueprint_craft_candidate').length,setCount:s.length,setAssemblyGold:summary(s.map(r=>r.gold))};
});
console.log(JSON.stringify({scope:'REVIEW_ONLY_NOT_AUTHORIZED',pieces:pieces.length,recipes:rows.length,materials:materials.length,tiers,unresolvedSourceLabels:materials.filter(r=>/unresolved/.test(r[4])).map(r=>({id:r[0],affectedRecipes:rows.filter(x=>x.rawIds.includes(r[0])).map(x=>x.id)})),rows,limits:['Lower median for even samples.','Amortized raw inputs may be fractional; whole-batch inventory and leftovers not simulated.','Hunt dependency reflects preview source labels, not verified live exclusivity.','Assembly gold/time excludes processing, travel, combat, gathering, income, roll retries and market.','Set summaries include only craftable members; not necessarily complete mixed-source sets.']},null,2));
