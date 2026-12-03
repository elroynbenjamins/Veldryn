/** Offline read-only review. All balances, registrations and source proofs here are disposable QA only. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
export function auditUiCustody({pieces,materials,registry,processing,gathering,receiptOutputs,combatMaterialIds=[],authoredSources=[],stage,templates}){
 const recipeRows=pieces.filter(p=>p[10]),drops=pieces.filter(p=>!p[10]),graph=new Map(materials.map(m=>[m[0],m])),allowed=new Set(registry);
 assert.equal(pieces.length,498);assert.equal(new Set(pieces.map(p=>p[0])).size,498);
 assert.equal(recipeRows.length,469);assert.equal(drops.length,29);
 assert.equal(graph.size,80);assert.equal(allowed.size,registry.length);
 const processors=new Map(processing.map(p=>[p.output,p]));
 assert.equal(processors.size,processing.length);
 const gatherIds=new Set(gathering.map(s=>s.itemId)),receipts=new Set(receiptOutputs),combatIds=new Set(combatMaterialIds),sourceById=new Map(authoredSources.map(s=>[s.id,s.source]));
 assert.equal(combatIds.size,combatMaterialIds.length);
 for(const id of combatIds){assert(graph.has(id),'unused combat material '+id);assert(!gatherIds.has(id)&&!receipts.has(id),'overlapping combat source '+id);}
 const stageByPiece=stage?new Map(stage.recipes.map(r=>[r.terms.pieceId,r.terms])):null;
 const templateByPiece=templates?new Map(templates.templates.map(r=>[r.template.id,r])):null;
 if(stageByPiece){assert.equal(stageByPiece.size,469);assert.equal(stage.releaseEnabled,false);assert.equal(stage.recipes.length,469);assert.deepEqual([...stage.dungeonExclusiveIds].sort(),drops.map(p=>p[0]).sort());}
 if(templateByPiece){assert.equal(templateByPiece.size,469);assert.equal(templates.releaseEnabled,false);assert.equal(templates.templates.length,469);}
 const rows=[],demand=new Map();
 function visit(id,out,ancestors=[]){
  assert(!ancestors.includes(id),'cycle '+id);
  if(out.has(id))return;
  const row=graph.get(id);assert(row,'unknown material '+id);
  out.add(id);
  for(const [child,q] of row[8]??[]){assert(Number.isSafeInteger(q)&&q>0);visit(child,out,[...ancestors,id]);}
 }
 for(const p of recipeRows){
  const [id,name,tier,slot,role,cls,setId,setName,acq,wear,r]=p;
  const [recipeId,profession,professionLevel,gold,xp,seconds,blueprintId,inputs]=r;
  if(stageByPiece){
   const t=stageByPiece.get(id);assert(t,id);
   assert.deepEqual([t.recipeId,t.tier,t.route,t.profession,t.professionLevel,t.gold,t.xp,t.seconds,t.blueprintId,t.wearLevelCandidate,t.craftCombatLevelRequired],[recipeId,tier,'foundation',profession,professionLevel,gold,xp,seconds,blueprintId,wear,0],id);
   assert.deepEqual(t.inputs.map(i=>[i.itemId,i.quantity]).sort(),[...inputs].sort(),id+' bill');
   assert.equal(t.blueprintRequired,!!blueprintId);
  }
  if(templateByPiece){const t=templateByPiece.get(id);assert(t,id);assert.deepEqual([t.template.tier,t.template.slot,t.template.role,t.blueprintId,t.wearLevelCandidate],[tier,slot,role,blueprintId,wear]);assert(!t.mayMint&&!t.mayEquip&&!t.mayRegister&&!t.combatReady);}
  const used=new Set();for(const [m,q] of inputs){assert(Number.isSafeInteger(q)&&q>0);visit(m,used);}
  for(const m of used){let ids=demand.get(m);if(!ids){ids=new Set();demand.set(m,ids);}ids.add(id);}
  const missing=[...used].filter(m=>!allowed.has(m));
  rows.push({id,tier,recipeId,missing,directMissing:inputs.filter(([m])=>!allowed.has(m)).map(([m])=>m)});
 }
 assert.equal(demand.size,80);
 const materialRows=materials.map(m=>{
  const [id,name,region,tier,source,locations,level,output,inputs]=m;
  const processor=processors.get(id);
  let status='source_receipt_needed';
  if(inputs){
   if(processor){assert.equal(processor.outputQuantity,output,id);assert.equal(processor.profession,source,id);assert.deepEqual(processor.inputs.map(i=>[i.id,i.quantity]).sort(),[...inputs].sort(),id);status='timed_processing_qa';}
   else if(receipts.has(id))status='completed_processing_receipt_qa';
   else status='processing_missing';
  }else if(gatherIds.has(id))status='gathering_qa';
  else if(receipts.has(id))status='completed_source_receipt_qa';
  else if(combatIds.has(id))status='combat_sink_policy_required';
  const authored=sourceById.get(id),pilot=gathering.find(s=>s.itemId===id);
  const enemyLevels=authored?.enemies?.map(e=>e.level).filter(Number.isSafeInteger)??(authored?.enemy&&Number.isSafeInteger(authored.level)?[authored.level]:[]);
  // Wear level and enemy level are distinct; flag only, never add a combat gate.
  const earliestEnemyLevel=enemyLevels.length?Math.min(...enemyLevels):null;
  const earlyWearIds=earliestEnemyLevel===null||gatherIds.has(id)?[]:recipeRows.filter(p=>demand.get(id)?.has(p[0])&&p[9]<earliestEnemyLevel).map(p=>p[0]);
  return {id,name,tier,registeredInQA:allowed.has(id),status,affectedRecipes:demand.get(id)?.size??0,authoredSource:authored??null,pilotSource:pilot??null,earliestEnemyLevel,wearBeforeSourceCount:earlyWearIds.length,wearBeforeSourceIds:earlyWearIds,productionAuthorityVerified:false};
 });
 const missing=materialRows.filter(r=>!r.registeredInQA),processingMissing=materialRows.filter(r=>r.status==='processing_missing');
 assert.equal(processingMissing.length,0,'missing QA processing definition');
 return {status:'BLOCKED_PRODUCTION_AUTHORITY',recipeCount:rows.length,dungeonDesigns:drops.length,requiredMaterials:materialRows.length,registeredRequired:materialRows.length-missing.length,registrySize:allowed.size,unusedRegistry:[...allowed].filter(id=>!graph.has(id)).sort(),missing,affectedRecipes:rows.filter(r=>r.missing.length).length,affectedDirectRecipes:rows.filter(r=>r.directMissing.length).length,processingMissing,wearBeforeSourceRecipes:new Set(materialRows.flatMap(r=>r.wearBeforeSourceIds)).size,byStatus:Object.fromEntries([...new Set(materialRows.map(r=>r.status))].map(s=>[s,materialRows.filter(r=>r.status===s).length])),materials:materialRows,recipes:rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [stagePath,templatePath,reportPath]=process.argv.slice(2);assert(stagePath&&templatePath&&reportPath);
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const data=read('apps/mobile/src/content/equipment-v2-launch-preview.generated.ts');
 const extract=name=>JSON.parse(data.match(new RegExp(name+':[^=]+=\\s*(\\[[\\s\\S]*?\\]);'))[1]);
 const sql=read('backend/tests/fixtures/eq2-starter-materials/disposable-ledger.sql');
 const registry=[...sql.match(/insert into eq2_starter_qa.materials values([\s\S]*?);/)[1].matchAll(/\('([A-Z0-9_]+)',/g)].map(m=>m[1]);
 const constraint=[...sql.match(/id text primary key check\(id in \((.*?)\)\)/)[1].matchAll(/'([A-Z0-9_]+)'/g)].map(m=>m[1]);
 assert.deepEqual([...constraint].sort(),[...registry].sort());
 const require=createRequire(import.meta.url),build='../backend/.equipment-v2-foundation-build/backend/src/server/equipment/';
 const cat=require(build+'equipment-crafting-v2-training-catalogue.js'),gather=require(build+'equipment-crafting-v2-training-gathering.js'),starter=require(build+'equipment-crafting-v2-starter-material-settlement.js');
 const combat=require(build+'equipment-crafting-v2-core-combat-materials.js');
 const sun=JSON.parse(read('docs/2-0/sunscar-material-family-review-v1.json')),other=JSON.parse(read('docs/2-0/asterfall-frostmarch-material-family-review-v1.json'));
 const authoredSources=[sun,...other.regions].flatMap(r=>r.sources);
 const processing=[...cat.TRAINING_RECIPES.map(r=>cat.processingRecipe(r.id)),...cat.SMITHING_PROCESSING_RECIPES,...cat.ASTERFALL_COMPONENT_PROCESSING,...cat.REGIONAL_COMPONENT_PROCESSING];
 assert.equal(processing.length,39);
 const receiptOutputs=[starter.STARTER_PELT,starter.SUNSCAR_HIDE,starter.STARTER_LEATHER,starter.SUNSCAR_LEATHER,starter.DUNE_FIBRE];
 for(const p of [starter.STARTER_LEATHER_PROCESS,starter.SUNSCAR_LEATHER_PROCESS]){
  const m=extract('LAUNCH_MATERIALS_V2').find(m=>m[0]===p.output);assert(m);assert.deepEqual([m[4],m[7],m[8]],[p.profession,p.outputQuantity,[[p.input,p.inputQuantity]]]);
 }
 const report=auditUiCustody({pieces:extract('LAUNCH_PIECES_V2'),materials:extract('LAUNCH_MATERIALS_V2'),registry,processing,gathering:gather.TRAINING_GATHER_SOURCES,receiptOutputs,combatMaterialIds:combat.CORE_COMBAT_MATERIAL_IDS,authoredSources,stage:JSON.parse(readFileSync(stagePath,'utf8')),templates:JSON.parse(readFileSync(templatePath,'utf8'))});
 assert.equal(report.registrySize,82);assert.equal(report.registeredRequired,80);assert.equal(report.affectedRecipes,0);assert.equal(report.affectedDirectRecipes,0);
 assert.equal(report.byStatus.gathering_qa,21);assert.equal(report.byStatus.combat_sink_policy_required,18);assert.equal(report.byStatus.completed_source_receipt_qa,2);assert.equal(report.byStatus.source_receipt_needed??0,0);
 assert.deepEqual(report.materials.filter(m=>['ASTRAL_SCRIPT','EQ2_NEEDLEFANG_PELT'].includes(m.id)).map(m=>[m.id,m.affectedRecipes,m.earliestEnemyLevel]).sort(),[['ASTRAL_SCRIPT',25,39],['EQ2_NEEDLEFANG_PELT',17,52]]);
 // Negative regression: a missing registration remains a blocker even when
 // all source adapters exist. Never expand the fixed QA registry here.
 const earlier=auditUiCustody({pieces:extract('LAUNCH_PIECES_V2'),materials:extract('LAUNCH_MATERIALS_V2'),registry:registry.filter(id=>!['ASTRAL_SCRIPT','EQ2_NEEDLEFANG_PELT'].includes(id)),processing,gathering:gather.TRAINING_GATHER_SOURCES,receiptOutputs,combatMaterialIds:combat.CORE_COMBAT_MATERIAL_IDS,authoredSources});
 assert.equal(earlier.registeredRequired,78);assert.equal(earlier.affectedRecipes,42);
 assert.equal(earlier.affectedDirectRecipes,42);
 assert.deepEqual(earlier.missing.map(m=>[m.id,m.affectedRecipes]).sort(),[['ASTRAL_SCRIPT',25],['EQ2_NEEDLEFANG_PELT',17]]);
 assert.throws(()=>auditUiCustody({pieces:extract('LAUNCH_PIECES_V2'),materials:extract('LAUNCH_MATERIALS_V2'),registry,processing,gathering:gather.TRAINING_GATHER_SOURCES,receiptOutputs,combatMaterialIds:[...combat.CORE_COMBAT_MATERIAL_IDS,starter.STARTER_PELT],authoredSources}),/overlapping combat source/);
 writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({...report,materials:undefined,recipes:undefined},null,2));
}
