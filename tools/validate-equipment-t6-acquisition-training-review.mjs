import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
function build(e,c,v,b){
const recipes=[...e.equipmentRecipes,...v.items.map(x=>x.recipe)],cost=new Map(c.rows.map(x=>[x.id,x.proposed])),sources=new Map(e.sources.map(x=>[x.materialId,x])),components=new Map(e.componentRecipes.map(x=>[x.outputId,x]));
const tally=(obj,k,n)=>{obj[k]=(obj[k]??0)+n;};
function basket(rs){
 const demand={},raw={},rare={},batches={},leftover={},professionXp={};let assemblySeconds=0,processingSeconds=0,gatherSeconds=0,assemblyGold=0,processingGold=0;
 for(const r of rs){const q=cost.get(r.outputId);if(!q)throw Error(r.outputId);assemblySeconds+=q.seconds;assemblyGold+=q.gold;tally(professionXp,r.profession,Math.round(q.seconds*6600/3600));for(const i of r.inputs)tally(demand,i.materialId,i.quantity);}
 for(const [id,n] of Object.entries(demand)){const q=components.get(id);if(!q){tally(raw,id,n);continue;}const count=Math.ceil(n/q.outputQuantity);batches[id]=count;leftover[id]=count*q.outputQuantity-n;processingSeconds+=count*q.seconds;processingGold+=count*q.gold;tally(professionXp,q.profession,count*q.xp);for(const i of q.inputs){if(components.has(i.materialId))throw Error("nested "+i.materialId);tally(raw,i.materialId,i.quantity*count);}}
 for(const [id,n] of Object.entries(raw)){const s=sources.get(id);if(!s)throw Error(id);if(s.secondsPerUnit===null){rare[id]=n;continue;}gatherSeconds+=n*s.secondsPerUnit;}
 return {itemCount:rs.length,rawDemand:raw,componentBatches:batches,leftover,rareDemand:rare,assemblySeconds,processingSeconds,gatherSeconds,knownSequentialSeconds:assemblySeconds+processingSeconds+gatherSeconds,assemblyGold,processingGold,totalGold:assemblyGold+processingGold,professionXp,completeAcquisitionSeconds:Object.keys(rare).length?null:assemblySeconds+processingSeconds+gatherSeconds};
}
const rows=recipes.map(r=>{const q=cost.get(r.outputId),x=basket([r]);return {id:r.outputId,profession:r.profession,previousXp:r.xp,proposedXp:Math.round(q.seconds*6600/3600),assemblyXpPerHour:Math.round(q.seconds*6600/3600)*3600/q.seconds,knownChainProfessionXpPerHour:x.professionXp[r.profession]*3600/x.knownSequentialSeconds,...x,registered:false};});
const sets=[...b.sets,...v.sets].filter(s=>s.pieceIds.every(id=>cost.has(id))).map(s=>({id:s.id,name:s.name,...basket(s.pieceIds.map(id=>recipes.find(r=>r.outputId===id)))}));
const median=xs=>{const a=xs.sort((x,y)=>x-y);return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;};
const ordinary=rows.filter(x=>Object.keys(x.rareDemand).length===0);
return {rows,sets,summary:{recipes:rows.length,ordinary:ordinary.length,rare:rows.length-ordinary.length,sets:sets.length,assemblyXpPerHourRange:[Math.min(...rows.map(x=>x.assemblyXpPerHour)),Math.max(...rows.map(x=>x.assemblyXpPerHour))],ordinaryMedianKnownChainXpPerHour:Object.fromEntries(["smithing","tailoring"].map(p=>[p,median(ordinary.filter(x=>x.profession===p).map(x=>x.knownChainProfessionXpPerHour))])),ordinaryMedianHours:median(ordinary.map(x=>x.knownSequentialSeconds/3600)),rareMedianKnownHours:median(rows.filter(x=>Object.keys(x.rareDemand).length).map(x=>x.knownSequentialSeconds/3600))}};
}
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const d=read('docs/equipment-2-0/t6-ashlands-acquisition-training-review-v1.json');
assert.equal(d.policy.releaseActivation,false);
assert.deepEqual(build(...d.pins.map(x=>read(x.path))),{rows:d.rows,sets:d.sets,summary:d.summary});
assert.equal(d.rows.length,120);assert.equal(d.summary.ordinary,76);assert.ok(d.summary.assemblyXpPerHourRange.every(x=>Math.abs(x-6600)<5));
console.log('PASS Ashlands acquisition and training review');
