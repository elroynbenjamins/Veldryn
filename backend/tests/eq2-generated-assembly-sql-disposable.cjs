// Actual generated launch bills/templates, not the synthetic transaction fixture.
 // This test seeds explicitly artificial stock only after measuring the real
 // pilot registry gap. No source receipt or production entitlement is implied.
const assert=require('node:assert/strict');
const {readFileSync,mkdtempSync,rmSync,writeFileSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const build='../.equipment-v2-foundation-build/backend/src/server/';
const {coreDigest,loadDisabledCoreCatalogue}=require(build+'equipment/equipment-crafting-v2-core-catalogue.js');
const {reserveCoreAssemblyQA,claimCoreAssemblyQA}=require(build+'equipment/equipment-crafting-v2-core-assembly-sql.js');
const {CORE_COMBAT_MATERIAL_IDS,applyCoreCombatMaterialGrantQA}=require(build+'equipment/equipment-crafting-v2-core-combat-materials.js');
const {CORE_ROLL_VERSION,SIMPLIFIED_CORE_ROLL_VERSION,coreRollCandidateConsistent,simplifiedCoreRollCandidateConsistent,SIMPLIFIED_CORE_AFFIXES}=require(build+'equipment/equipment-crafting-v2-core-roll-policy.js');
const {TRAINING_RECIPES,SMITHING_PROCESSING_RECIPES,ASTERFALL_COMPONENT_PROCESSING,REGIONAL_COMPONENT_PROCESSING,processingRecipe}=require(build+'equipment/equipment-crafting-v2-training-catalogue.js');
const {reserveTrainingPilot,claimTrainingPilot}=require(build+'equipment/equipment-crafting-v2-training-sql.js');
const {TRAINING_GATHER_SOURCES,beginTrainingGather,claimTrainingGather}=require(build+'equipment/equipment-crafting-v2-training-gathering.js');
const {createDisposableStarterMaterialStore}=require(build+'equipment/equipment-crafting-v2-starter-material-sql-adapter.js');
const {settleStarterMaterialPilot,STARTER_LEATHER_PROCESS,SUNSCAR_LEATHER_PROCESS}=require(build+'equipment/equipment-crafting-v2-starter-material-settlement.js');
const {professionTotalXpForLevelV2}=require(build+'progression/v2/character-progression.js');
const [stagePath,templatePath,billsPath,reportPath]=process.argv.slice(2);
assert(reportPath);
const stageText=readFileSync(stagePath,'utf8'),templateText=readFileSync(templatePath,'utf8');
const stage=JSON.parse(stageText),templates=JSON.parse(templateText),bills=JSON.parse(readFileSync(billsPath,'utf8'));
const rollVersion=process.env.EQ2_TEST_ROLL_POLICY??CORE_ROLL_VERSION;
assert([CORE_ROLL_VERSION,SIMPLIFIED_CORE_ROLL_VERSION].includes(rollVersion));
const expected={recipeDigest:stage.candidateDigest,templateDigest:templates.templateCatalogueDigest,rollVersion};
const catalogue=loadDisabledCoreCatalogue(stageText,templateText,expected);
assert.equal(catalogue.count,469);
const root=join(__dirname,'../..'),read=p=>JSON.parse(readFileSync(join(root,p),'utf8'));
const sun=read('docs/2-0/sunscar-material-family-review-v1.json'),other=read('docs/2-0/asterfall-frostmarch-material-family-review-v1.json');
const visual=read('docs/2-0/core-material-visual-checklist.json');
const visualById=new Map(visual.rows.map(r=>[r.id,r]));
const processByOutput=new Map([...TRAINING_RECIPES.map(r=>processingRecipe(r.id)),...SMITHING_PROCESSING_RECIPES,...ASTERFALL_COMPONENT_PROCESSING,...REGIONAL_COMPONENT_PROCESSING].map(r=>[r.output,r]));
const historicalProcesses=new Map([STARTER_LEATHER_PROCESS,SUNSCAR_LEATHER_PROCESS].map(r=>[r.output,r]));
const graph=new Map();
for(const region of [sun,...other.regions]){
 for(const [kind,rows] of [['raw',region.sources],['component',region.components]])for(const r of rows){
  assert(!graph.has(r.id));graph.set(r.id,{...r,kind});
 }
}
const byPiece=new Map(bills.recipes.map(r=>[r.pieceId,r]));
const demand=new Map(),add=(id,q,kind,piece)=>{
 const g=graph.get(id);assert(g,'Missing source definition '+id);assert(Number.isSafeInteger(q)&&q>0);
 const d=demand.get(id)??{id,tier:g.tier,kind:g.kind,definition:g,assemblyPieces:new Set(),rawPieces:new Set(),processingPieces:new Set(),assemblyUnits:0};
 d[kind+'Pieces'].add(piece);if(kind==='assembly')d.assemblyUnits+=q;demand.set(id,d);
};
for(const r of stage.recipes){
 const t=r.terms,b=byPiece.get(t.pieceId);assert(b);assert.equal(b.id,t.recipeId);
 assert.deepEqual(Object.fromEntries(t.inputs.map(i=>[i.itemId,i.quantity])),b.inputs);
 for(const i of t.inputs)add(i.itemId,i.quantity,'assembly',t.pieceId);
 for(const [id,q] of Object.entries(b.raw))add(id,q,'raw',t.pieceId);
 for(const [id,q] of Object.entries(b.batches))add(id,q,'processing',t.pieceId);
}
assert.equal(byPiece.size,469);
const p={accountId:'qa-generated-account',characterId:'qa-generated-hero'},key='qa-generated-assembly-test-key-only-001';
const dir=mkdtempSync(join(tmpdir(),'eq2-generated-'));
async function verifyAsterfallChains(db){
 const owner={accountId:'qa-asterfall-account',characterId:'qa-asterfall-hero'},store=createDisposableStarterMaterialStore(db);
 await db.exec("insert into eq2_starter_qa.accounts values ('qa-asterfall-account',1); insert into eq2_starter_qa.characters values ('qa-asterfall-hero','qa-asterfall-account'); insert into eq2_starter_qa.training_wallets(character_id,gold,tailoring_xp) values ('qa-asterfall-hero',10000000,0)");
 const xp=professionTotalXpForLevelV2(Math.max(12,...bills.recipes.filter(b=>b.tier<=2).map(b=>b.professionLevel)));
 await db.query('update eq2_starter_qa.training_wallets set smithing_xp=$1,tailoring_xp=$1,mining_xp=$1,woodcutting_xp=$1,herbalism_xp=$1,alchemy_xp=$1 where character_id=$2',[xp,owner.characterId]);
 for(const s of TRAINING_GATHER_SOURCES.filter(s=>s.level<=8))await db.query('insert into eq2_starter_qa.training_gather_access values($1,$2,true)',[owner.characterId,s.nodeId]);
 const early=bills.recipes.filter(b=>b.tier<=2),selected=new Map();
 for(const target of [...ASTERFALL_COMPONENT_PROCESSING.map(r=>r.output),'EQ2_STARTER_SOFT_LEATHER','EQ2_THORN_CLOTH']){
  const b=early.find(b=>b.batches[target]>0);assert(b,'No real recipe uses '+target);selected.set(b.pieceId,b);
 }
 const balance=async item=>Number((await db.query('select quantity::text from eq2_starter_qa.balances where character_id=$1 and material_id=$2',[owner.characterId,item])).rows[0]?.quantity??0);
 const proof=async source=>{
  await db.query('insert into eq2_starter_qa.completed_sources values($1,$2,$3,$4,$5::jsonb)',[source.kind,source.id,owner.accountId,owner.characterId,JSON.stringify({...owner,...source,completed:true})]);
  return settleStarterMaterialPilot(store,owner,{kind:source.kind,id:source.id});
 };
 let clock=2000,serial=0;
 for(const b of selected.values()){
  await db.query('delete from eq2_starter_qa.balances where character_id=$1',[owner.characterId]);
  for(const [item,q] of Object.entries(b.raw)){
   const s=TRAINING_GATHER_SOURCES.find(s=>s.itemId===item&&s.level<=8);
   if(s){
    const activityId='asterfall-gather:'+serial++;
    const run=await beginTrainingGather(db,owner,activityId,s.nodeId,clock,key);
    clock+=run.run.cycleMs*q;
    const g=await claimTrainingGather(db,owner,activityId,0,true,clock,key);
    assert(g.receipt.quantity>=q);clock++;
   }else if(item==='EQ2_MOSS_RAT_PELT'){
    for(let n=0;n<q;n++)await proof({id:'asterfall-victory:'+serial++,kind:'combat_reward',completedAtMs:clock++,monsterId:'MOSS_RAT',victory:true});
   }else{
    // Exact legacy loot identities only; these are synthetic pre-awarded
    // combat stocks, not another loot roll or production grant.
    assert(['WISP_DUST','WOLF_PELT','IRONWOOD_FANG'].includes(item),'Unknown Asterfall raw dependency '+item);
    const encounterId='asterfall-fixture:'+serial++;
    await db.transaction(tx=>applyCoreCombatMaterialGrantQA(tx,{...owner,encounterId},{kind:'material',resourceId:item,amount:q,grantSourceId:'combat-v2:solo:'+encounterId+':0'},clock++));
   }
  }
  const pending=new Map(Object.entries(b.batches));
  while(pending.size){
   let progressed=false;
   for(const [output,count] of pending){
    const r=processByOutput.get(output);
    if(output==='EQ2_STARTER_SOFT_LEATHER'){
     if(await balance(STARTER_LEATHER_PROCESS.input)<count*STARTER_LEATHER_PROCESS.inputQuantity)continue;
     const start=clock;clock+=count*STARTER_LEATHER_PROCESS.seconds*1000;
     await proof({id:'asterfall-leather:'+serial++,kind:'processing_claim',startedAtMs:start,completedAtMs:clock,processId:STARTER_LEATHER_PROCESS.id,professionLevelAtStart:1,batches:count});
    }else{
     assert(r,'No shared processing recipe '+output);
     let ready=true;for(const i of r.inputs)if(await balance(i.id)<i.quantity*count)ready=false;
     if(!ready)continue;
     const requestId='asterfall-process:'+serial++;
     const reserved=await reserveTrainingPilot(db,owner,{recipeId:r.id,batches:count,requestId},clock);
     clock=reserved.job.finishesAtMs;
     await claimTrainingPilot(db,owner,requestId,clock);
    }
    clock++;pending.delete(output);progressed=true;break;
   }
   assert(progressed,'Asterfall dependency deadlock '+b.pieceId);
  }
  const t=catalogue.lookup(b.id).terms;
  const before=Object.fromEntries(await Promise.all(t.inputs.map(async i=>[i.itemId,await balance(i.itemId)])));
  const requestId='asterfall-assembly:'+serial++;
  const reserved=await reserveCoreAssemblyQA(db,catalogue,owner,{recipeId:b.id,requestId},clock,key);
  clock=reserved.finishesAtMs;const result=await claimCoreAssemblyQA(db,owner,requestId,clock,key);
  assert.equal(result.result.roll.pieceId,b.pieceId);assert.equal(result.result.mayMint,false);
  for(const i of t.inputs)assert.equal(await balance(i.itemId),before[i.itemId]-i.quantity);
  clock++;
 }
 console.log('PASS: '+selected.size+' actual Asterfall assembly chains, all five new components, starter pelt and Thorn Fibre; legacy combat grants remain fixture-only');
}
async function main(){
 const db=new PGlite(dir);
 try{
  await db.exec(readFileSync(join(__dirname,'fixtures/eq2-starter-materials/disposable-ledger.sql'),'utf8'));
  const pilot=new Set((await db.query('select id from eq2_starter_qa.materials')).rows.map(r=>r.id));
  const rows=[...demand.values()].map(({assemblyPieces,rawPieces,processingPieces,...d})=>({...d,dependentRecipes:new Set([...assemblyPieces,...rawPieces,...processingPieces]).size,assemblyRecipes:assemblyPieces.size,rawDependencyRecipes:rawPieces.size,processingRecipes:processingPieces.size,registeredInPilot:pilot.has(d.id),productionAuthorityVerified:false})).sort((a,b)=>a.tier-b.tier||b.assemblyRecipes-a.assemblyRecipes||a.id.localeCompare(b.id));
  // Coverage of identity alone is not source authority. For every required
  // raw/component ID, name the concrete acquisition path or unresolved gap.
  for(const row of rows){
   const artwork=visualById.get(row.id);assert(artwork,'Missing visual entry '+row.id);
   row.iconStatus=artwork.iconStatus;
   const source=TRAINING_GATHER_SOURCES.find(s=>s.itemId===row.id);
   const process=processByOutput.get(row.id),historical=historicalProcesses.get(row.id);
   if(row.kind==='component'){
    assert(process||historical,'Missing timed processing path '+row.id);
    const p=process??historical;
    const inputs=process?Object.fromEntries(p.inputs.map(i=>[i.id,i.quantity])):{[p.input]:p.inputQuantity};
    assert.deepEqual(inputs,row.definition.inputs,'Component bill drift '+row.id);
    assert.equal(p.outputQuantity,row.definition.output);
    row.acquisition={status:process?'QA_TIMED_PROCESSING':'QA_HISTORICAL_RECEIPT',id:p.id};
   }else if(source)row.acquisition={status:'QA_TIMED_GATHERING',id:source.nodeId};
   else if(['EQ2_MOSS_RAT_PELT','EQ2_SUNSCAR_HIDE'].includes(row.id))row.acquisition={status:'QA_PERSISTED_VICTORY_RECEIPT',id:row.definition.source.enemy??row.definition.source.enemies?.[0]?.id};
   else if(CORE_COMBAT_MATERIAL_IDS.includes(row.id))row.acquisition={status:'QA_COMBAT_GRANT_SINK_POLICY_REQUIRED',authoredSource:row.definition.source};
   else row.acquisition={status:'SOURCE_WRITER_REQUIRED',authoredSource:row.definition.source};
  }
  const blocked=stage.recipes.filter(r=>r.terms.inputs.some(i=>!pilot.has(i.itemId)));
  assert.equal(stage.recipes.filter(r=>r.terms.tier<=2).length,182);
  assert.equal(blocked.filter(r=>r.terms.tier<=2).length,0,'Asterfall direct registration drift');
  assert(rows.filter(r=>r.tier<=2).every(r=>r.registeredInPilot),'Asterfall recursive registration drift');
  const report={status:'BLOCKED_PRODUCTION_SOURCE_AUTHORITY',recipeCount:469,materialIdentities:rows.length,directIngredients:rows.filter(r=>r.assemblyRecipes).length,rawIdentities:rows.filter(r=>r.rawDependencyRecipes).length,processingIdentities:rows.filter(r=>r.processingRecipes).length,pilotRegistered:rows.filter(r=>r.registeredInPilot).length,pilotMissing:rows.filter(r=>!r.registeredInPilot).length,recipesMissingDirectRegistration:blocked.length,tiers:[1,2,3,4,5].map(t=>({tier:t,recipes:stage.recipes.filter(r=>r.terms.tier===t).length,missingDirect:blocked.filter(r=>r.terms.tier===t).length})),materials:rows};
  assert.equal(rows.length,80,'Launch material graph scope changed');
  assert.equal(rows.filter(r=>r.kind==='raw').length,41);
  assert.equal(rows.filter(r=>r.kind==='component').length,39);
  assert.equal(rows.filter(r=>r.acquisition.status==='SOURCE_WRITER_REQUIRED').length,0);
  assert.equal(rows.filter(r=>r.acquisition.status==='QA_COMBAT_GRANT_SINK_POLICY_REQUIRED').length,18);
  assert.equal(rows.filter(r=>r.acquisition.status==='QA_TIMED_GATHERING').length,21);
  report.sourceCoverage=Object.fromEntries([...new Set(rows.map(r=>r.acquisition.status))].map(s=>[s,rows.filter(r=>r.acquisition.status===s).length]));
  report.visualPriority=rows.filter(r=>r.iconStatus==='NEEDS_ICON_MAPPING_OR_ART'||r.iconStatus==='SHARED_ART_REVIEW').map(r=>({id:r.id,tier:r.tier,iconStatus:r.iconStatus,dependentRecipes:r.dependentRecipes})).sort((a,b)=>b.dependentRecipes-a.dependentRecipes||a.id.localeCompare(b.id));
  writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({...report,materials:undefined},null,2));
  await db.exec("insert into eq2_starter_qa.accounts values ('qa-generated-account',1); insert into eq2_starter_qa.characters values ('qa-generated-hero','qa-generated-account'); insert into eq2_starter_qa.training_wallets(character_id,gold,tailoring_xp,smithing_xp) values ('qa-generated-hero',1000000000,0,0)");
  const xp=professionTotalXpForLevelV2(100);
  await db.query('update eq2_starter_qa.training_wallets set tailoring_xp=$1,smithing_xp=$1 where character_id=$2',[xp,p.characterId]);
  for(const bp of new Set(stage.recipes.map(r=>r.terms.blueprintId).filter(Boolean)))await db.query('insert into eq2_starter_qa.core_learned_blueprints(account_id,blueprint_id,source_receipt_id) values($1,$2,$3)',[p.accountId,bp,'qa-fixture:'+bp]);
  const balances=async()=>Object.fromEntries((await db.query('select material_id,quantity::text from eq2_starter_qa.balances where character_id=$1',[p.characterId])).rows.map(r=>[r.material_id,Number(r.quantity)]));
  // Coverage is now a hard gate. A missing registry test must not rely
  // on a permanent hole in the actual proposed launch catalogue.
  assert.equal(blocked.length,0,'Direct registration gaps: '+blocked.map(r=>r.terms.recipeId).join(','));
  assert(rows.every(r=>r.registeredInPilot),'Recursive registration gaps: '+rows.filter(r=>!r.registeredInPilot).map(r=>r.id).join(','));
  const target=stage.recipes.find(r=>r.terms.inputs.some(i=>i.itemId==='EQ2_NEEDLEFANG_PELT')).terms;
  const removed='EQ2_NEEDLEFANG_PELT';
  const registration=(await db.query('delete from eq2_starter_qa.materials where id=$1 returning *',[removed])).rows[0];assert(registration);
  for(const i of target.inputs)if(i.itemId!==removed)await db.query('insert into eq2_starter_qa.balances values($1,$2,$3)',[p.characterId,i.itemId,i.quantity]);
  const before=await balances();
  await assert.rejects(()=>reserveCoreAssemblyQA(db,catalogue,p,{recipeId:target.recipeId,requestId:'blocked'},1000,key),/unregistered_material/);
  assert.deepEqual(await balances(),before);
  await db.query('insert into eq2_starter_qa.materials values($1,$2,$3,$4)',[registration.id,registration.name,registration.kind,registration.tier]);
  await verifyAsterfallChains(db);
  // No schema expansion or auto-registration from generated bills.
  // Artificial stock is used exclusively to prove assembly accounting.
  await db.query('delete from eq2_starter_qa.balances where character_id=$1',[p.characterId]);
  for(const r of rows.filter(r=>r.assemblyUnits>0))await db.query('insert into eq2_starter_qa.balances values($1,$2,$3)',[p.characterId,r.id,r.assemblyUnits]);
  let clock=2000,gold=1000000000,smith=xp,tailor=xp;
  const outcomes=[];
  for(const {terms:t} of stage.recipes){
   const requestId='assembly:'+t.pieceId,accepted=await reserveCoreAssemblyQA(db,catalogue,p,{recipeId:t.recipeId,requestId},clock,key);
   assert.equal(accepted.replayed,false);assert.equal(accepted.finishesAtMs,clock+t.seconds*1000);
   const c=await claimCoreAssemblyQA(db,p,requestId,accepted.finishesAtMs,key);
   assert.equal(c.replayed,false);assert.equal(c.result.ownerCharacterId,p.characterId);assert(!c.result.mayMint&&!c.result.mayEquip);
   assert.equal(c.result.roll.version,rollVersion);
   const identity=catalogue.lookup(t.recipeId).identity;
   assert((rollVersion===SIMPLIFIED_CORE_ROLL_VERSION?simplifiedCoreRollCandidateConsistent:coreRollCandidateConsistent)(c.result.roll,identity));
   if(rollVersion===SIMPLIFIED_CORE_ROLL_VERSION)assert(c.result.roll.affixes.every(a=>SIMPLIFIED_CORE_AFFIXES.some(d=>d.id===a.id)));
   const replay=await claimCoreAssemblyQA(db,p,requestId,accepted.finishesAtMs+1,key);
   assert.equal(replay.replayed,true);assert.deepEqual(replay.result,c.result);
   assert.equal(c.result.xpAwarded,t.xp);assert.equal(c.result.roll.tier,t.tier);
   gold-=t.gold;if(t.profession==='smithing')smith+=t.xp;else tailor+=t.xp;
   outcomes.push(c.result.candidateId);clock=accepted.finishesAtMs+1;
  }
  assert.equal(new Set(outcomes).size,469);
  assert(Object.values(await balances()).every(q=>q===0));
  const wallet=(await db.query('select gold::text,smithing_xp::text,tailoring_xp::text from eq2_starter_qa.training_wallets where character_id=$1',[p.characterId])).rows[0];
  assert.deepEqual(wallet,{gold:String(gold),smithing_xp:String(smith),tailoring_xp:String(tailor)});
  assert.equal(Number((await db.query('select count(*)::text as n from eq2_starter_qa.core_assembly_results where account_id=$1',[p.accountId])).rows[0].n),469);
  for(const id of stage.dungeonExclusiveIds)assert.equal(catalogue.lookup(id+'_FOUNDATION_REVIEW'),undefined);
  report.verifiedAssembly={rollVersion,cases:outcomes.length,immutableReplay:true,dungeonExcluded:stage.dungeonExclusiveIds.length};
  writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
  console.log('PASS: all 469 actual generated recipes reserved, claimed and replayed under '+rollVersion+'; exact Gold/material/XP reconciliation and 29 dungeon exclusions');
 }finally{await db.close();rmSync(dir,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
