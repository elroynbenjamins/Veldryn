// Offline, non-authorizing calibration of basic fibre processing.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>readFileSync(path.join(root,p),'utf8'),json=p=>JSON.parse(read(p));
const plan=json('docs/2-0/tailoring-training-parity-review-v1.json');
const gathering=json('docs/2-0/gathering-v2-resource-families-review-v1.json');
const other=json('docs/2-0/asterfall-frostmarch-material-family-review-v1.json'),sun=json('docs/2-0/sunscar-material-family-review-v1.json');
const skills=read('apps/mobile/src/content/skills.ts'),tools=read('apps/mobile/src/content/gathering-tools.ts');
const allComponents=new Map([sun,...other.regions].flatMap(r=>r.components).map(c=>[c.id,c]));
const round=n=>Math.round(n*100)/100;
const existingNodes=new Map();
for(const m of skills.matchAll(/\{id:'([^']+)',skillId:'(mining|woodcutting)',name:'[^']+',unlockLevel:(\d+),seconds:(\d+),xp:(\d+),itemId:'([^']+)',min:(\d+),max:(\d+)/g)){
 const [,id,skill,level,seconds,,item,min,max]=m;
 if(!existingNodes.has(item))existingNodes.set(item,{id,skill,level:+level,seconds:+seconds,expectedYield:(+min+ +max)/2});
}
function smithRecipe(id){
 if(id===plan.t4Smithing?.id)return plan.t4Smithing;
 const line=skills.split('\n').find(l=>l.includes("id:'"+id+"'")&&l.includes("skillId:'smithing'"));
 assert(line,'Missing source recipe '+id);
 assert(line.includes('repeatableTraining:true'));
 const n=k=>{const m=line.match(new RegExp(k+':(\\d+)'));assert(m,k);return +m[1];};
 const inputs=[...line.slice(line.indexOf('inputs:['),line.indexOf('output:')).matchAll(/itemId:'([^']+)',quantity:(\d+)/g)].map(m=>({id:m[1],quantity:+m[2]}));
 assert(inputs.length>0);
 return {id,level:n('level'),xp:n('xp'),seconds:n('seconds'),gold:n('gold'),inputs};
}
function previewSource(id){
 const r=gathering.resources.find(r=>r.itemId===id);
 assert(r?.source?.candidateNodeId,'Missing gathering source '+id);
 assert(r.preview.seconds>0&&r.preview.quantityMin>0&&r.preview.quantityMax>=r.preview.quantityMin);
 return {id:r.source.candidateNodeId,skill:r.skill,level:(r.source.authoredLocation??r.source.locationCandidate).unlockLevel,
  seconds:r.preview.seconds,expectedYield:(r.preview.quantityMin+r.preview.quantityMax)/2};
}
const rate=(xp,sec)=>3600*xp/sec;
const relative=(a,b)=>a/b;
const goldPerXp=(gold,xp)=>gold/xp;
assert.equal(plan.releaseEnabled,false);assert.equal(plan.recipePolicy,'one_per_item');
assert.deepEqual(plan.tiers.map(t=>t.tier),[1,2,3,4,5]);
assert.equal(new Set(plan.tiers.map(t=>t.outputId)).size,5);
assert.equal(new Set(plan.tiers.map(t=>t.recipeId)).size,5);
// Preserve baseline material throughput for the eight existing basic
// smelting sources. A change to legacy definitions must trigger recalibration.
const preservedIds=new Set(['COPPER_ORE','GREENWOOD_LOG','ASTER_IRON_ORE','IRONWOOD_LOG','SUNSTONE_ORE','DUNEWOOD','FROSTIRON','WHITEPINE_LOG']);
const preservedSourceThroughput=[...preservedIds].map(id=>{
 const legacy=existingNodes.get(id),candidate=previewSource(id);
 assert(legacy&&candidate,'Missing basic smelting source '+id);
 assert.equal(candidate.id,legacy.id,'Basic source identity drift '+id);
 const oldRate=3600*legacy.expectedYield/legacy.seconds,newRate=3600*candidate.expectedYield/candidate.seconds;
 assert(Math.abs(newRate/oldRate-1)<.01,'Basic source throughput drift '+id);
 return {id,nodeId:legacy.id,legacySeconds:legacy.seconds,previewSeconds:candidate.seconds,legacyUnitsPerHour:round(oldRate),previewUnitsPerHour:round(newRate)};
});
const rows=plan.tiers.map(t=>{
 const s=smithRecipe(t.smithReference),fibre=previewSource(t.gatheringIdentity);
 assert.equal(fibre.skill,'herbalism');
 assert(fibre.level<=t.professionLevel);
 const component=allComponents.get(t.outputId);
 assert(component,'Missing canonical component '+t.outputId);
 assert.equal(component.skill,'tailoring');assert.equal(component.output,t.outputQuantity);
 assert.deepEqual(component.inputs,{[t.fibreId]:t.inputQuantity},'One exact basic fibre formula '+t.outputId);
 const sourceSeconds=s.inputs.reduce((sum,i)=>{
  const source=existingNodes.get(i.id)??(s.id===plan.t4Smithing?.id?previewSource(i.id):null);assert(source,'Missing current source '+i.id);
  return sum+i.quantity*source.seconds/source.expectedYield;
 },0);
 const previewSmithSeconds=s.inputs.reduce((sum,i)=>{
  const source=previewSource(i.id);return sum+i.quantity*source.seconds/source.expectedYield;
 },0);
 const fibreSeconds=t.inputQuantity*fibre.seconds/fibre.expectedYield;
 // Scale XP, time and pre-surcharge gold together by acquisition effort.
 // This keeps BOTH stocked processing and zero-stock levelling comparable.
 const scale=fibreSeconds/sourceSeconds;
 const tailoring={id:t.recipeId,outputId:t.outputId,level:t.professionLevel,inputs:{[t.fibreId]:t.inputQuantity},
  outputQuantity:t.outputQuantity,xp:Math.max(1,Math.round(s.xp*scale)),
  seconds:Math.max(1,Math.round(s.seconds*scale)),gold:Math.max(1,Math.round(s.gold*scale)),repeatableTraining:true,reviewOnly:true};
 if(t.tier===4){
  assert.equal(s.releaseEnabled,false);assert.equal(s.level,t.professionLevel);
  const metal=allComponents.get(s.outputId);assert(metal);assert.equal(metal.skill,'smithing');assert.equal(metal.output,s.outputQuantity);
  assert.deepEqual(metal.inputs,Object.fromEntries(s.inputs.map(i=>[i.id,i.quantity])));
  for(const i of s.inputs)assert(previewSource(i.id).level<=s.level);
  // Keep the accepted Tailoring proposal unchanged; calibrate Smithing to it.
  tailoring.xp=t.xp;tailoring.seconds=t.seconds;tailoring.gold=t.baseGold;
 }else{
  assert.equal(tailoring.xp,t.xp,'Recalibrate authored XP '+t.outputId);
  assert.equal(tailoring.seconds,t.seconds,'Recalibrate authored duration '+t.outputId);
  assert.equal(tailoring.gold,t.baseGold,'Recalibrate authored Gold '+t.outputId);
 }
 const stocked={smithing:round(rate(s.xp,s.seconds)),tailoring:round(rate(tailoring.xp,tailoring.seconds))};
 const selfSourced={smithing:round(rate(s.xp,s.seconds+sourceSeconds)),tailoring:round(rate(tailoring.xp,tailoring.seconds+fibreSeconds))};
 const ratio={stocked:round(relative(stocked.tailoring,stocked.smithing)),selfSourced:round(relative(selfSourced.tailoring,selfSourced.smithing)),goldPerXp:round(relative(goldPerXp(tailoring.gold,tailoring.xp),goldPerXp(s.gold,s.xp)))};
 for(const [key,value] of Object.entries(ratio))assert(value>=.95&&value<=1.05,'Parity drift '+t.tier+' '+key+' '+value);
 // Preserve explicit uncertainty: future gathering timing/bonuses could alter parity.
 const sensitivity={ifAllMetalNodesUsePreviewTiming:round(relative(selfSourced.tailoring,rate(s.xp,s.seconds+previewSmithSeconds))),
  ifFibreYieldsOnlyOne:round(relative(rate(tailoring.xp,tailoring.seconds+t.inputQuantity*fibre.seconds),selfSourced.smithing))};
 // The complete pilot now uses preview cycles for metal AND fibre. Historical
 // parity is not sufficient to authorize a release under these source terms.
 const launchSmith=rate(s.xp,s.seconds+previewSmithSeconds);
 const launchRatio=selfSourced.tailoring/launchSmith;
 // Keep stocked XP/hour and Gold/XP proportional, and balance end-to-end
 // time against actual proposed acquisition effort. Diagnostic only.
 const scaleToFibre=previewSmithSeconds/fibreSeconds;
 const recalibration={xp:Math.round(tailoring.xp*scaleToFibre),seconds:Math.round(tailoring.seconds*scaleToFibre),baseGold:Math.round(tailoring.gold*scaleToFibre),authorized:false};
 const launchSourceParity={smithingXpPerHour:round(launchSmith),tailoringXpPerHour:selfSourced.tailoring,tailoringRelativePct:round(100*launchRatio),withinTolerance:launchRatio>=.95&&launchRatio<=1.05,smithingAcquisitionSeconds:round(previewSmithSeconds),candidateSmithingTerms:recalibration};
 assert(launchSourceParity.withinTolerance,'Core launch self-sourced profession parity drift '+t.tier);
 return {tier:t.tier,smithing:s,tailoring,fibre,sourceSeconds:round(sourceSeconds),fibreSeconds:round(fibreSeconds),stocked,selfSourced,ratio,sensitivity,launchSourceParity};
});
const toolUses=plan.nonEquipmentUse.existingToolSubstitutions.map(u=>{
 const line=tools.split('\n').find(l=>l.includes("tool({id:'"+u.toolId+"'"));
 assert(line,'Missing actual tool '+u.toolId);
 const m=line.match(new RegExp("itemId:'"+u.ingredient+"',quantity:(\\d+)"));assert(m);
 const baseRaw=+m[1],tier1Multiplier=3,raw=baseRaw*tier1Multiplier;
 const componentsAfter=u.componentQuantity,remainingRaw=raw-u.removedRaw;
 assert(Number.isSafeInteger(componentsAfter)&&componentsAfter>0&&remainingRaw>0);
 const rawAfter=componentsAfter*u.rawPerComponent+remainingRaw;
 assert(rawAfter<=raw,'Starter fibre consumption increased');
 return {...u,rawBefore:raw,componentsAfter,remainingRaw,rawAfter,processingCostNotCalibrated:true};
});
const recipePath=process.argv[2];
let demand=[];
if(recipePath){
 const catalogue=JSON.parse(readFileSync(recipePath,'utf8'));
 assert.equal(catalogue.recipes.length,469);
 demand=rows.map(r=>({tier:r.tier,component:r.tailoring.outputId,
  direct:catalogue.recipes.filter(b=>Object.hasOwn(b.inputs,r.tailoring.outputId)).length,
  recursive:catalogue.recipes.filter(b=>Object.hasOwn(b.batches,r.tailoring.outputId)).length}));
 assert(demand.every(d=>d.recursive>0),'Each training product must have core equipment demand');
 assert(catalogue.recipes.some(b=>Object.hasOwn(b.batches,plan.t4Smithing.outputId)),'Alloy bar needs core equipment demand');
}
console.log(JSON.stringify({status:'REVIEW_ONLY_NOT_AUTHORIZED',launchBalanceStatus:rows.every(r=>r.launchSourceParity.withinTolerance)?'WITHIN_MODEL_TOLERANCE_NOT_AUTHORIZED':'BLOCKED_PREVIEW_SOURCE_PARITY',rows,demand,toolUses,preservedSourceThroughput,
 limits:['Smithing uses actual existing source definitions and raw recipe XP/time/pre-surcharge gold; fibre uses the candidate 1–2 yield midpoint.','No buffs, travel, bank handling, combat or selling assumed. Rates are comparable model estimates, not measured player outcomes.','The eight basic metal/wood nodes preserve existing mean material throughput using preview yield; verify actual throughput before release. Rare discoveries per hour and source travel are not balanced here.','Tool substitutions are proposals, not live changes. Processing XP and Gold require authoritative settlement.']},null,2));
