import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
function audit(data, foundation) {
 const errors=[];const check=(v,m)=>{if(!v)errors.push(m);};
 const unique=(rows,key)=>new Set(rows.map(x=>x[key])).size===rows.length;
 const {sources,componentRecipes,equipmentRecipes,nonEquipmentDemandCandidates}=data;
 const materials=new Map(foundation.materials.map(x=>[x.id,x]));
 const items=new Map(foundation.items.map(x=>[x.id,x]));
 const raw=new Map(sources.map(x=>[x.materialId,x]));
 const comp=new Map(componentRecipes.map(x=>[x.outputId,x]));
 check(data.releaseActivation===false&&foundation.release.activation===false,'release gates');
 check(sources.length===8&&unique(sources,'materialId')&&componentRecipes.length===6&&unique(componentRecipes,'outputId'),'source and component counts');
 check(equipmentRecipes.length===96&&unique(equipmentRecipes,'outputId')&&unique(equipmentRecipes,'id'),'single recipe outputs');
 check(equipmentRecipes.filter(x=>x.blueprintRequired).length===20,'blueprint count');
 const positive=n=>Number.isSafeInteger(n)&&n>0;
 const knownInputs=r=>r.inputs.length>0&&unique(r.inputs,'materialId')&&r.inputs.every(i=>materials.has(i.materialId)&&positive(i.quantity));
 for(const s of sources)check(materials.has(s.materialId)&&s.accessApproved===false&&s.level===null&&(s.skill==='combat'?s.secondsPerUnit===null:positive(s.secondsPerUnit)),'source '+s.materialId);
 for(const c of componentRecipes)check(knownInputs(c)&&materials.get(c.outputId)?.kind==='component'&&c.registered===false&&c.level===null&&positive(c.outputQuantity)&&positive(c.seconds)&&positive(c.xp)&&positive(c.gold),'component '+c.id);
 for(const e of equipmentRecipes){
  const i=items.get(e.outputId);
  check(i?.recipe?.id===e.id&&i?.profession===e.profession&&i?.recipe?.blueprintRequired===e.blueprintRequired,'identity '+e.id);
  check(i?.mayCraft===false&&e.registered===false&&e.professionLevel===null&&e.combatLevelRequiredForCraft===null,'gates '+e.id);
  check(knownInputs(e)&&e.outputQuantity===1&&positive(e.seconds)&&positive(e.gold)&&positive(e.xp),'cost '+e.id);
  check(e.inputs.length===(e.blueprintRequired?4:3)&&e.inputs.filter(x=>raw.get(x.materialId)?.skill==='combat').length===(e.blueprintRequired?1:0),'rare input '+e.id);
 }
 for(const i of items.values())check(equipmentRecipes.filter(x=>x.outputId===i.id).length===(i.recipe?1:0),'coverage '+i.id);
 const unit=(id,seen=new Set())=>{
  if(seen.has(id))throw Error('cycle '+id);
  if(raw.has(id)){const s=raw.get(id);if(s.secondsPerUnit===null)throw Error('combat in component '+id);return s.secondsPerUnit;}
  const c=comp.get(id);if(!c)throw Error('missing source '+id);
  const next=new Set([...seen,id]);return (c.seconds+c.inputs.reduce((t,i)=>t+unit(i.materialId,next)*i.quantity,0))/c.outputQuantity;
 };
 for(const c of componentRecipes){try{unit(c.outputId);}catch(e){errors.push(String(e));}check(equipmentRecipes.some(r=>r.inputs.some(i=>i.materialId===c.outputId))&&nonEquipmentDemandCandidates.some(r=>r.inputs.some(i=>i.materialId===c.outputId)),'component demand '+c.id);}
 check(nonEquipmentDemandCandidates.length===6&&unique(nonEquipmentDemandCandidates,'id')&&nonEquipmentDemandCandidates.every(r=>knownInputs(r)&&r.registered===false&&r.outputId===null),'non-equipment demand only');
 const rates=componentRecipes.filter(c=>['smithing','tailoring'].includes(c.profession)).map(c=>({id:c.outputId,processingXpPerHour:c.xp*3600/c.seconds,selfSourceXpPerHour:c.xp*3600/(c.seconds+c.inputs.reduce((t,i)=>t+unit(i.materialId)*i.quantity,0))}));
 check(rates.every(r=>r.processingXpPerHour===7200),'processing parity');
 check(rates.every(r=>data.trainingRates.some(q=>q.id===r.id&&Math.abs(q.selfSourceXpPerHour-r.selfSourceXpPerHour)<1e-8&&q.processingXpPerHour===r.processingXpPerHour)),'stored rate recomputation');
 const ratio=Math.max(...rates.map(r=>r.selfSourceXpPerHour))/Math.min(...rates.map(r=>r.selfSourceXpPerHour));
 check(ratio<=1.05,'self-source parity');
 check(componentRecipes.every(c=>c.inputs.every(i=>raw.has(i.materialId)&&raw.get(i.materialId).skill!=='combat')),'full-chain training: no nested profession XP');
 return {errors,rates,ratio,profiles:new Set(equipmentRecipes.map(r=>r.inputs.map(i=>i.materialId).join('|'))).size};
}
const load=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const data=load('docs/equipment-2-0/t6-ashlands-economy-review-v1.json');
const result=audit(data,load(data.source.path));
assert.deepEqual(result.errors,[]);
console.log(JSON.stringify(result,null,2));
