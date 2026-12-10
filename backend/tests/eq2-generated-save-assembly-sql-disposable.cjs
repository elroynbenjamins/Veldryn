// Actual generated catalogue, shared saved stock. Artificial balances and
// learned blueprints are fixture-only, not production acquisition evidence.
const assert=require('node:assert/strict');
const {readFileSync,writeFileSync}=require('node:fs');
const {join}=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const build='../.equipment-v2-foundation-build/backend/src/server/';
const {SCOUT_ELITE_MATERIAL_POOLS,SCOUT_ELITE_MATERIAL_POLICY,decideScoutEliteMaterialReview}=require(build+'exploration/scouting-elite-material-review.js');
const {settleSaveSpecialScoutingQA,reserveSaveSpecialScoutingQA,assertSaveSpecialScoutCompanionIdleQA,reserveScoutExternalCustodyQA,releaseScoutExternalCustodyQA,claimSaveLandmarkTitleQA,SAVE_SPECIAL_SCOUTING_RELEASED}=require(build+'equipment/equipment-crafting-v2-special-scouting-save-sql.js');
const {SPECIAL_SCOUTING_MISSIONS}=require(build+'exploration/scouting-special-missions-review.js');
const {loadDisabledCoreCatalogue,extendDisabledCoreRareCatalogueQA,CORE_RARE_OVERLAY_RELEASED}=require(build+'equipment/equipment-crafting-v2-core-catalogue.js');
const {reserveSaveAssemblyQA,claimSaveAssemblyQA}=require(build+'equipment/equipment-crafting-v2-core-assembly-save-sql.js');
const {acquireSaveBlueprintQA,acquireScoutingBlueprintQA,learnSaveBlueprintQA,SAVE_BLUEPRINTS_RELEASED,SAVE_BLUEPRINT_SOURCE_KINDS,SCOUT_BLUEPRINT_ROLL_POLICY,SCOUT_BLUEPRINT_OVERLAY_ROLL_POLICY,scoutingBlueprintPoolReviewQA,scoutBlueprintKeyDigestQA,decideScoutingBlueprintRollQA,settleScoutingBlueprintRollQA}=require(build+'equipment/equipment-crafting-v2-core-blueprint-save-sql.js');
const {settleSaveScoutDiscoveryQA,scoutDiscoveryKeyDigestQA,SAVE_SCOUT_DISCOVERY_RELEASED}=require(build+'equipment/equipment-crafting-v2-scouting-discovery-save-sql.js');
const {SCOUT_ELITE_DISCOVERY_POLICY,decideEliteDiscoveryReview}=require(build+'exploration/scouting-elite-discovery-roll-review.js');
const {deliverSaveEquipmentQA,SAVE_EQUIPMENT_DELIVERY_RELEASED}=require(build+'equipment/equipment-crafting-v2-core-delivery-save-sql.js');
const {CORE_ROLL_VERSION,SIMPLIFIED_CORE_ROLL_VERSION,coreRollCandidateConsistent,simplifiedCoreRollCandidateConsistent,SIMPLIFIED_CORE_AFFIXES}=require(build+'equipment/equipment-crafting-v2-core-roll-policy.js');
const {beginSaveGather,claimSaveGather}=require(build+'equipment/equipment-crafting-v2-training-save-sql.js');
const {REGIONAL_GATHER_SOURCES}=require(build+'equipment/equipment-crafting-v2-training-gathering.js');
const {professionTotalXpForLevelV2}=require(build+'progression/v2/character-progression.js');
const [stagePath,templatePath,reportPath,setAuditPath,unifiedPoolPath,rareOverlayPath]=process.argv.slice(2);
assert(reportPath);
const stageText=readFileSync(stagePath,'utf8'),templateText=readFileSync(templatePath,'utf8');
const stage=JSON.parse(stageText),templates=JSON.parse(templateText);
const rollVersion=process.env.EQ2_TEST_ROLL_POLICY??CORE_ROLL_VERSION;
const simplified=rollVersion===SIMPLIFIED_CORE_ROLL_VERSION;
assert([CORE_ROLL_VERSION,SIMPLIFIED_CORE_ROLL_VERSION].includes(rollVersion));
assert(!simplified||setAuditPath,'V2 set threshold audit required');
const catalogue=loadDisabledCoreCatalogue(stageText,templateText,{recipeDigest:stage.candidateDigest,templateDigest:templates.templateCatalogueDigest,rollVersion});
assert.equal(catalogue.count,469);
if(unifiedPoolPath){
 const authored=JSON.parse(readFileSync(unifiedPoolPath,'utf8'));
 const actual=scoutingBlueprintPoolReviewQA();
 assert.equal(authored.releaseEnabled,false);
 assert.equal(authored.baseRecipeDigest,stage.candidateDigest);
 for(const [kind,family] of [['exploration','exploration'],['exploration_elite','hidden_elite']]){
  const expected=authored.pools.find(x=>x.tier===5&&x.family===family);
  assert(expected&&!expected.enabled);
  assert.equal(actual[kind].chancePpm,expected.chancePpm);
  const normalize=rows=>rows.map(x=>[x.id??x.blueprintId,x.weight]).sort((a,b)=>a[0].localeCompare(b[0]));
  assert.deepEqual(normalize(actual[kind].entries),normalize(expected.entries));
  for(const entry of actual[kind].entries)assert.equal(entry.registered,Boolean(catalogue.lookupBlueprint(entry.id)));
 }
}
const p={accountId:'QA_generated-save-account',characterId:'QA_generated-save-hero'},key='generated-save-fixture-only-service-key';
async function main(){
 const db=new PGlite();await db.waitReady;
 try{
  for(const name of ['eq2-starter-materials','eq2-save-processing'])await db.exec(readFileSync(join(__dirname,'fixtures',name,'disposable-ledger.sql'),'utf8'));
  const q=(s,a=[])=>db.query(s,a);
  await q('insert into eq2_save_qa.assembly_materials select id from eq2_starter_qa.materials');
  const registered=new Set((await q('select id from eq2_save_qa.assembly_materials')).rows.map(r=>r.id)),totals=new Map();
  assert.equal(SCOUT_ELITE_MATERIAL_POOLS.length,6);
  for(const pool of SCOUT_ELITE_MATERIAL_POOLS){
   assert.ok(registered.has(pool.itemId),'Unregistered elite material '+pool.itemId);
   const v={accountId:p.accountId,characterId:p.characterId,encounterId:'qa_elite_001',eliteId:pool.eliteId,committed:true,victory:true,policyVersion:SCOUT_ELITE_MATERIAL_POLICY};
   const secret='qa-private-elite-material-key-123456789';
   assert.deepEqual(decideScoutEliteMaterialReview(v,secret),decideScoutEliteMaterialReview(v,secret));
   assert.equal(decideScoutEliteMaterialReview({...v,victory:false},secret).material,null);
   assert.throws(()=>decideScoutEliteMaterialReview({...v,committed:false},secret),/invalid_scout_elite_victory/);
   assert.throws(()=>decideScoutEliteMaterialReview({...v,eliteId:'unknown'},secret),/invalid_scout_elite_victory/);
   const draws=Array.from({length:4000},(_,i)=>decideScoutEliteMaterialReview({...v,encounterId:'qa_elite_'+i},secret).material);
   assert.ok(draws.every(r=>r===null||r.itemId===pool.itemId&&r.quantity===1));
   assert.ok(Math.abs(draws.filter(Boolean).length/4000-pool.chanceBps/10000)<.025);
  }
  assert.equal(SPECIAL_SCOUTING_MISSIONS.length,6);
  for(const mission of SPECIAL_SCOUTING_MISSIONS)for(const reward of mission.materials){
   assert.ok(registered.has(reward.itemId),'Unregistered special mission material '+reward.itemId);
   assert.ok(Number.isSafeInteger(reward.quantity)&&reward.quantity>0);
  }
  for(const {terms:t} of stage.recipes)for(const i of t.inputs){
   assert(registered.has(i.itemId),'Unregistered '+i.itemId);
   totals.set(i.itemId,(totals.get(i.itemId)??0)+i.quantity);
  }
  const inventory=[],bank=[];
  for(const [itemId,quantity] of totals){
   const inv=Math.floor(quantity/2);
   if(inv)inventory.push({itemId,quantity:inv});
   if(quantity-inv)bank.push({itemId,quantity:quantity-inv});
  }
  let gold=1000000000,smith=professionTotalXpForLevelV2(100),tailor=smith,revision=1,now=1000;
  const state={character:{id:p.characterId,gold},inventory:{capacity:100,stacks:inventory},bank:{capacity:100,stacks:bank},overflow:{stacks:[]},activity:null,account:{entitlements:{vip:true},premiumCurrencyBalance:42},otherCharacters:[]};
  await q('insert into eq2_save_qa.accounts(id) values($1)',[p.accountId]);
  await q('insert into eq2_save_qa.characters values($1,$2)',[p.characterId,p.accountId]);
  await q('insert into eq2_save_qa.saves values($1,$2,$3,$4::jsonb)',[p.accountId,p.characterId,revision,JSON.stringify(state)]);
  await q('insert into eq2_save_qa.wallets(character_id,gold,smithing_xp,tailoring_xp,overall_xp,mining_xp,woodcutting_xp,herbalism_xp) values($1,$2,$3,$3,0,$3,$3,$3)',[p.characterId,gold,smith]);
  const blueprints=new Set(stage.recipes.map(r=>r.terms.blueprintId).filter(Boolean));
  assert.equal(blueprints.size,4);
  const rare=stage.recipes.find(r=>r.terms.blueprintId).terms;
  await assert.rejects(()=>reserveSaveAssemblyQA(db,catalogue,p,{recipeId:rare.recipeId,requestId:'missing-bp',expectedRevision:revision},now,key),/blueprint_not_owned/);
  assert.equal(SAVE_BLUEPRINTS_RELEASED,false);
  const alt={...p,characterId:'generated-save-alt'},foreign={accountId:'foreign-account',characterId:'foreign-hero'};
  await q('insert into eq2_save_qa.characters values($1,$2)',[alt.characterId,p.accountId]);
  await q('insert into eq2_save_qa.accounts(id) values($1)',[foreign.accountId]);
  await q('insert into eq2_save_qa.characters values($1,$2)',[foreign.characterId,foreign.accountId]);
  assert.equal(SAVE_SCOUT_DISCOVERY_RELEASED,false);
  const scoutKey='scouting-fixture-entropy-key-123456789';
  const survey={accountId:p.accountId,characterId:p.characterId,completionId:'scout_discovery_0',routeId:'SCOUT_FROSTMARCH_WYRMSPINE',kind:'survey',explorationLevelAtDispatch:50,companionCount:1,trainingMinutes:480,endsAtMs:1000,settled:true,policyVersion:SCOUT_ELITE_DISCOVERY_POLICY};
  const outcomes=new Map();
  for(let i=0;i<1000&&outcomes.size<2;i++){
   const s={...survey,completionId:'scout_discovery_'+i};
   const d=decideEliteDiscoveryReview(s,scoutKey,1000);
   if(d&&!outcomes.has(d.discovered))outcomes.set(d.discovered,s);
  }
  assert.equal(outcomes.size,2);
  for(const [discovered,s] of outcomes){
   await q('insert into eq2_save_qa.scouting_elite_survey_proofs values($1,$2,$3,$4::jsonb,$5)',[s.completionId,p.accountId,p.characterId,JSON.stringify(s),scoutDiscoveryKeyDigestQA(scoutKey)]);
   await assert.rejects(()=>settleSaveScoutDiscoveryQA(db,p,s.completionId,scoutKey,999),/invalid_elite_survey_evidence/);
   await assert.rejects(()=>settleSaveScoutDiscoveryQA(db,alt,s.completionId,scoutKey,1000),/invalid_proof/);
   await assert.rejects(()=>settleSaveScoutDiscoveryQA(db,foreign,s.completionId,scoutKey,1000),/invalid_proof/);
   await assert.rejects(()=>settleSaveScoutDiscoveryQA(db,p,s.completionId,scoutKey+'different',1000),/invalid_proof/);
   const grants=await Promise.all(Array.from({length:16},()=>settleSaveScoutDiscoveryQA(db,p,s.completionId,scoutKey,1000)));
   assert.equal(grants.filter(x=>!x.replayed).length,1);
   assert.ok(grants.every(x=>x.decision.discovered===discovered));
   await assert.rejects(()=>q('update eq2_save_qa.scouting_elite_decisions set outcome=$1::jsonb where completion_id=$2',[JSON.stringify({decision:null}),s.completionId]),/scouting_elite_evidence_immutable/);
   await assert.rejects(()=>q('delete from eq2_save_qa.scouting_elite_survey_proofs where completion_id=$1',[s.completionId]),/scouting_elite_evidence_immutable/);
  }
  assert.equal((await q('select count(*)::text as n from eq2_save_qa.scouting_elite_decisions')).rows[0].n,'2');
  const proof=(sourceId,bp,kind,committed=true,awarded=true,digest=stage.candidateDigest)=>{
   const recipe=stage.recipes.find(r=>r.terms.blueprintId===bp).terms.recipeId;
   return q('insert into eq2_save_qa.blueprint_source_proofs values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[sourceId,p.accountId,p.characterId,kind,'qa-source',recipe,bp,digest,committed,awarded]);
  };
  await assert.rejects(()=>acquireSaveBlueprintQA(db,catalogue,p,'unknown-source'),/missing_source/);
  await proof('uncommitted',rare.blueprintId,'dungeon_chest',false);
  await assert.rejects(()=>acquireSaveBlueprintQA(db,catalogue,p,'uncommitted'),/invalid_source/);
  await proof('not-awarded',rare.blueprintId,'dungeon_chest',true,false);
  await assert.rejects(()=>acquireSaveBlueprintQA(db,catalogue,p,'not-awarded'),/invalid_source/);
  await proof('wrong-catalogue',rare.blueprintId,'dungeon_chest',true,true,'0'.repeat(64));
  await assert.rejects(()=>acquireSaveBlueprintQA(db,catalogue,p,'wrong-catalogue'),/catalogue_mismatch/);
  // A manually inserted knowledge row is insufficient without consumed-copy proof.
  await q('insert into eq2_save_qa.assembly_blueprints(account_id,blueprint_id,source_receipt_id) values($1,$2,$3)',[p.accountId,rare.blueprintId,'naked-proof']);
  await assert.rejects(()=>reserveSaveAssemblyQA(db,catalogue,p,{recipeId:rare.recipeId,requestId:'naked-bp',expectedRevision:revision},now,key),/blueprint_not_owned/);
  await q('delete from eq2_save_qa.assembly_blueprints where account_id=$1',[p.accountId]);
  const scoutCompletion=(completionId,bp,kind='exploration',status='settled',digest=stage.candidateDigest)=>{
   const recipe=bp===null?null:stage.recipes.find(r=>r.terms.blueprintId===bp).terms.recipeId;
   return q('insert into eq2_save_qa.scouting_blueprint_completions values($1,$2,$3,$4,$5,$6,$7,$8)',[completionId,p.accountId,p.characterId,kind,kind==='exploration'?'scout2:SCOUT_FROSTMARCH_WYRMSPINE':'SCOUT_ELITE_WYRMSPINE',status,recipe,digest]);
  };
  await scoutCompletion('scout-pending',rare.blueprintId,'exploration','pending');
  await assert.rejects(()=>acquireScoutingBlueprintQA(db,catalogue,p,'scout-pending'),/invalid_scouting_completion/);
  await scoutCompletion('scout-no-award',null);
  for(let i=0;i<8;i++)assert.deepEqual(await acquireScoutingBlueprintQA(db,catalogue,p,'scout-no-award'),{awarded:false,copy:null});
  await assert.rejects(()=>q("update eq2_save_qa.scouting_blueprint_completions set recipe_id=$1 where completion_id='scout-no-award'",[rare.recipeId]),/settled_scouting_completion_immutable/);
  await assert.rejects(()=>q("delete from eq2_save_qa.scouting_blueprint_completions where completion_id='scout-no-award'"),/settled_scouting_completion_immutable/);
  await assert.rejects(()=>q("update eq2_save_qa.scouting_blueprint_completions set source_target='other' where completion_id='scout-pending'"),/scouting_completion_identity_immutable/);
  await scoutCompletion('scout-wrong-digest',rare.blueprintId,'exploration','settled','0'.repeat(64));
  await assert.rejects(()=>acquireScoutingBlueprintQA(db,catalogue,p,'scout-wrong-digest'),/catalogue_mismatch/);
  assert.equal((await q("select count(*)::text as n from eq2_save_qa.blueprint_copies")).rows[0].n,'0');
  let bi=0;
  for(const bp of blueprints){
   const i=bi++,source='blueprint-source-'+i,kind=SAVE_BLUEPRINT_SOURCE_KINDS[i];
   const scouting=kind==='exploration';
   const acquire=(principal)=>scouting?acquireScoutingBlueprintQA(db,catalogue,principal,source):acquireSaveBlueprintQA(db,catalogue,principal,source);
   if(scouting)await scoutCompletion(source,bp,kind);else await proof(source,bp,kind);
   await assert.rejects(()=>acquire(foreign),/invalid_source|invalid_scouting_completion/);
   if(scouting)await assert.rejects(()=>acquire(alt),/invalid_scouting_completion/);
   const grants=await Promise.all(Array.from({length:16},()=>acquire(p)));
   assert.equal(grants.filter(x=>!x.replayed).length,1);
   const copy=grants[0].copy;assert.equal(copy.tradeCandidate,true);assert.equal(copy.mayTrade,false);
   await assert.rejects(()=>learnSaveBlueprintQA(db,foreign,copy.copyId,'foreign-learn'),/copy_not_owned/);
   const learned=await Promise.all(Array.from({length:16},()=>learnSaveBlueprintQA(db,alt,copy.copyId,'learn-'+i)));
   assert.equal(learned.filter(x=>!x.replayed).length,1);assert.equal(learned[0].copy.tradeCandidate,false);
   assert.equal((await acquire(p)).copy.learned,true);
   await assert.rejects(()=>learnSaveBlueprintQA(db,p,copy.copyId,'again-'+i),/copy_consumed/);
  }
  await q('insert into eq2_save_qa.scouting_blueprint_completions values($1,$2,$3,$4,$5,$6,$7,$8)',['unknown-elite',p.accountId,p.characterId,'exploration_elite','qa-hidden-elite','settled',rare.recipeId,stage.candidateDigest]);
  await assert.rejects(()=>acquireScoutingBlueprintQA(db,catalogue,p,'unknown-elite'),/unknown_scouting_elite/);
  // Earlier-region and unreleased sources cannot award launch T5 blueprints.
  for(const [suffix,kind,target,reason] of [
   ['early-elite','exploration_elite','SCOUT_ELITE_IRONWOOD','source_tier_mismatch'],
   ['sun-elite','exploration_elite','SCOUT_ELITE_MIRAGE','source_tier_mismatch'],
   ['early-route','exploration','scout2:SCOUT_GREENFIELDS','source_tier_mismatch'],
   ['sun-route','exploration','scout2:SCOUT_SUNSCAR_MIRAGE','source_tier_mismatch'],
   ['ash-route','exploration','scout2:SCOUT_ASHLANDS','unknown_scouting_route'],
   ['forged-route','exploration','scout2:FAKE','unknown_scouting_route']
  ]){
   await q('insert into eq2_save_qa.scouting_blueprint_completions values($1,$2,$3,$4,$5,$6,$7,$8)',['blocked-'+suffix,p.accountId,p.characterId,kind,target,'settled',rare.recipeId,stage.candidateDigest]);
   await assert.rejects(()=>acquireScoutingBlueprintQA(db,catalogue,p,'blocked-'+suffix),new RegExp(reason));
  }
  await q('insert into eq2_save_qa.scouting_blueprint_completions values($1,$2,$3,$4,$5,$6,$7,$8)',['early-no-award',p.accountId,p.characterId,'exploration','scout2:SCOUT_GREENFIELDS','settled',null,stage.candidateDigest]);
  assert.deepEqual(await acquireScoutingBlueprintQA(db,catalogue,p,'early-no-award'),{awarded:false,copy:null});
  await scoutCompletion('extra-elite-copy',rare.blueprintId,SAVE_BLUEPRINT_SOURCE_KINDS[4]);
  const eliteGrants=await Promise.all(Array.from({length:16},()=>acquireScoutingBlueprintQA(db,catalogue,p,'extra-elite-copy')));
  assert.equal(eliteGrants.filter(x=>!x.replayed).length,1);
  const extra=eliteGrants[0].copy;
  await assert.rejects(()=>learnSaveBlueprintQA(db,p,extra.copyId,'duplicate-knowledge'),/already_learned/);
  assert.equal((await acquireScoutingBlueprintQA(db,catalogue,p,'extra-elite-copy')).copy.tradeCandidate,true);
  assert.equal((await q('select count(*)::text as n from eq2_save_qa.assembly_blueprints where account_id=$1',[p.accountId])).rows[0].n,'4');
  assert.equal((await q('select count(*)::text as n from eq2_save_qa.blueprint_copies where learn_request_id is null')).rows[0].n,'1');
  const read=async()=>({save:(await q('select state,revision::text from eq2_save_qa.saves')).rows[0],wallet:(await q('select gold::text,smithing_xp::text,tailoring_xp::text,overall_xp::text from eq2_save_qa.wallets')).rows[0]});
  const candidateIds=new Set(),tiers=[0,0,0,0,0],autoDeliveries=[];let index=0,splitFunding=0;
  for(const {terms:t} of stage.recipes){
   const request={requestId:'generated-'+index++,recipeId:t.recipeId,expectedRevision:revision};
   const accepted=await reserveSaveAssemblyQA(db,catalogue,p,request,now,key);
   assert.equal(accepted.replayed,false);revision++;
   assert.equal(accepted.job.finishesAtMs,now+t.seconds*1000);
   assert.deepEqual(accepted.job.funding.map(f=>({itemId:f.itemId,quantity:f.inventory+f.bank})),t.inputs);
   if(accepted.job.funding.some(f=>f.inventory&&f.bank))splitFunding++;
   now=accepted.job.finishesAtMs;
   const claim=await claimSaveAssemblyQA(db,p,request.requestId,revision,now,key);
   assert.equal(claim.replayed,false);revision++;now++;
   assert.equal(claim.delivery.revision,revision);assert.equal(claim.delivery.candidateId,claim.result.candidateId);
   autoDeliveries.push({assemblyRequestId:request.requestId,claimRevision:revision-1,claimAt:now-1,delivery:claim.delivery});
   const r=claim.result;assert.equal(r.ownerCharacterId,p.characterId);assert(!r.mayMint&&!r.mayEquip);assert.equal(r.xpAwarded,t.xp);
   assert.equal(r.roll.version,rollVersion);
   assert((simplified?simplifiedCoreRollCandidateConsistent:coreRollCandidateConsistent)(r.roll,catalogue.lookup(t.recipeId).identity));
   if(simplified)assert(r.roll.affixes.every(a=>SIMPLIFIED_CORE_AFFIXES.some(d=>d.id===a.id)));
   assert(!candidateIds.has(r.candidateId));candidateIds.add(r.candidateId);tiers[t.tier-1]++;
   gold-=t.gold;if(t.profession==='smithing')smith+=t.xp;else tailor+=t.xp;
  }
  const final=await read();
  assert.equal(candidateIds.size,469);assert.equal(revision,939);assert.equal(final.save.revision,String(revision));
  assert(final.save.state.inventory.stacks.every(x=>x.instanceId&&x.quantity===1));assert.deepEqual(final.save.state.bank.stacks,[]);
  assert.equal((await q('select count(*)::text as n from eq2_save_qa.equipment_copies')).rows[0].n,'469');
  assert.equal(new Set(final.save.state.inventory.stacks.map(x=>x.instanceId)).size,final.save.state.inventory.stacks.length);
  const autoDeferred=autoDeliveries.filter(x=>x.delivery.location==='deferred');
  assert(autoDeferred.length>=2);assert(autoDeliveries.some(x=>x.delivery.location==='inventory'));
  assert.equal(autoDeliveries.filter(x=>x.delivery.location==='inventory').length,final.save.state.inventory.stacks.length);
  // Free six slots for regional gathering without deleting any physical copy.
  const expanded=structuredClone(final.save.state);expanded.inventory.capacity=expanded.inventory.stacks.length+6;
  await q('update eq2_save_qa.saves set state=$1::jsonb',[JSON.stringify(expanded)]);
  assert.equal(final.save.state.character.gold,gold);assert.deepEqual(final.save.state.account,state.account);
  assert.deepEqual(final.wallet,{gold:String(gold),smithing_xp:String(smith),tailoring_xp:String(tailor),overall_xp:'0'});
  assert.equal((await q("select count(*)::text as n from eq2_save_qa.assembly_jobs where status='completed'")).rows[0].n,'469');
  for(const id of stage.dungeonExclusiveIds)assert.equal(catalogue.lookup(id+'_FOUNDATION_REVIEW'),undefined);
  assert(splitFunding>0);
  const report={status:'QA_ONLY_NO_PRODUCTION_AUTHORITY',recipes:469,tiers,distinctMaterials:totals.size,splitFunding,uniqueCandidates:candidateIds.size,saveRevision:revision,remainingStock:0,gold,smithingXp:smith,tailoringXp:tailor,dungeonExclusions:29};
  // Separate source checks after assembly reconciliation: no unknown rare grant.
  for(const [i,source] of REGIONAL_GATHER_SOURCES.entries()){
   await q('insert into eq2_save_qa.gather_access values($1,$2,true)',[p.characterId,source.nodeId]);
   const activityId='regional-'+i;
   await q('insert into eq2_save_qa.gather_rare_sources values($1,$2,$3)',[source.nodeId,'EQ2_UNAUTHORIZED_RARE','0'.repeat(40)]);
   await assert.rejects(()=>beginSaveGather(db,p,{activityId,nodeId:source.nodeId,expectedRevision:revision},now,key),/rare_registration_mismatch/);
   assert.equal((await read()).save.revision,String(revision));
   await q('delete from eq2_save_qa.gather_rare_sources where node_id=$1',[source.nodeId]);
   const run=await beginSaveGather(db,p,{activityId,nodeId:source.nodeId,expectedRevision:revision},now,key);
   revision++;assert.equal(run.run.rareTerms,undefined);now+=run.run.cycleMs;
   const done=await claimSaveGather(db,p,activityId,revision,0,true,now,key);
   revision++;now++;
   assert.equal(done.receipt.result.actions,1);assert.equal(done.receipt.result.rare,undefined);
   const v=await read();assert.equal(v.save.state.inventory.stacks.find(x=>x.itemId===source.itemId).quantity,done.receipt.result.quantity);
  }
  assert.equal(SAVE_EQUIPMENT_DELIVERY_RELEASED,false);
  const beforeDelivery=await read(),full=structuredClone(beforeDelivery.save.state);
  full.inventory.capacity=full.inventory.stacks.length;
  await q('update eq2_save_qa.saves set state=$1::jsonb',[JSON.stringify(full)]);
  const firstDeferred=autoDeferred[0],receipt=firstDeferred.delivery;
  assert.equal(receipt.location,'deferred');assert.equal(receipt.expiresAtMs,null);
  const original=await claimSaveAssemblyQA(db,p,firstDeferred.assemblyRequestId,firstDeferred.claimRevision,firstDeferred.claimAt,key);
  assert.equal(original.replayed,true);assert.deepEqual(original.delivery,receipt);
  const d={assemblyRequestId:firstDeferred.assemblyRequestId,requestId:'still-full',expectedRevision:revision};
  await assert.rejects(()=>deliverSaveEquipmentQA(db,catalogue,p,d,key),/storage_full/);
  assert.deepEqual((await read()).save.state,full);
  const space=structuredClone(full);space.inventory.capacity++;
  const collision=structuredClone(space);collision.bank.stacks.push({itemId:receipt.itemId,instanceId:receipt.candidateId,quantity:1});
  await q('update eq2_save_qa.saves set state=$1::jsonb',[JSON.stringify(collision)]);
  await assert.rejects(()=>deliverSaveEquipmentQA(db,catalogue,p,{...d,requestId:'recover-collision',expectedRevision:revision},key),/instance_collision/);
  await q('update eq2_save_qa.saves set state=$1::jsonb',[JSON.stringify(space)]);
  const recover={...d,requestId:'recover',expectedRevision:revision};
  const recovered=await Promise.all(Array.from({length:16},()=>deliverSaveEquipmentQA(db,catalogue,p,recover,key)));
  assert.equal(recovered.filter(x=>!x.replayed).length,1);revision++;
  assert.equal(recovered[0].receipt.location,'inventory');assert.equal(recovered[0].receipt.candidateId,receipt.candidateId);
  assert.equal((await read()).save.state.inventory.stacks.filter(x=>x.instanceId===receipt.candidateId).length,1);
  assert.deepEqual((await deliverSaveEquipmentQA(db,catalogue,p,recover,key)).receipt,recovered[0].receipt);
  assert.deepEqual((await claimSaveAssemblyQA(db,p,firstDeferred.assemblyRequestId,firstDeferred.claimRevision,firstDeferred.claimAt,key)).delivery,receipt);
  await assert.rejects(()=>deliverSaveEquipmentQA(db,catalogue,p,{...recover,requestId:'second-delivery',expectedRevision:revision},key),/already_delivered/);
  const withPouch=structuredClone((await read()).save.state);withPouch.character.equipmentPouch={capacity:1,stacks:[]};
  await q('update eq2_save_qa.saves set state=$1::jsonb',[JSON.stringify(withPouch)]);
  const second=await deliverSaveEquipmentQA(db,catalogue,p,{assemblyRequestId:autoDeferred[1].assemblyRequestId,requestId:'pouch-delivery',expectedRevision:revision},key);
  revision++;assert.equal(second.receipt.location,'equipment_pouch');
  const delivered=await read();assert.equal(delivered.save.state.character.equipmentPouch.stacks[0].instanceId,second.receipt.candidateId);
  assert.deepEqual(delivered.wallet,beforeDelivery.wallet);
  assert.deepEqual(delivered.save.state.overflow,beforeDelivery.save.state.overflow);
  assert.equal((await q('select count(*)::text as n from eq2_save_qa.equipment_copies')).rows[0].n,'469');
  // Verified exact-copy projection using an explicit synthetic class+skill
  // baseline and fixture-only affix policy. No real class or CP calibration.
  const {projectSaveEquipmentReplacementQA}=require(build+'equipment/equipment-crafting-v2-core-stat-projection-save-sql.js');
  const {CORE_AFFIXES,CORE_RARITY_BANDS}=require(build+'equipment/equipment-crafting-v2-core-roll-policy.js');
  const {CLASS_ROLES_V2}=require(build+'combat/v2/build-contract.js');
  const {EQUIPMENT_AFFIXES_V2}=require(build+'combat/v2/equipment-affixes.js');
  const itemRows=delivered.save.state.inventory.stacks.filter(x=>x.instanceId);
  const choice=itemRows.find(x=>{const t=templates.templates.find(t=>t.template.id===x.itemId);return t&&t.innate.length===0&&!['weapon','offhand'].includes(t.template.slot);});
  assert(choice);
  const authored=templates.templates.find(t=>t.template.id===choice.itemId);
  const cls=authored.template.classRestriction??Object.keys(CLASS_ROLES_V2).find(k=>CLASS_ROLES_V2[k]===authored.template.role)??'BASTION';
  assert(CLASS_ROLES_V2[cls]);
  const ready=structuredClone(delivered.save.state);ready.character.level=60;ready.character.classId=cls;ready.character.equipment={};ready.character.equipmentInstanceIds={};
  await q('update eq2_save_qa.saves set state=$1::jsonb',[JSON.stringify(ready)]);
  const baseline={...p,revision,policyVersion:'synthetic-fixture-only',actor:{id:'QA_PLAYER_saved',name:'QA',classId:cls,level:60,team:'players',role:CLASS_ROLES_V2[cls],stats:{maxHp:1000,attackPower:100,defense:100,healingPower:50,accuracy:450,evasion:200,critChance:.05,critMultiplier:1.5,haste:0},basicAttackMs:2400,basicAttackCoeff:1,abilities:[],tags:['combat-v2-class-base-only','combat-v2'],combatV2:{version:2,resource:'fury',specializationId:'QA_SPEC'}}};
  const policy={limits:Object.fromEntries(Object.keys(EQUIPMENT_AFFIXES_V2).map(id=>[id,{min:0,max:1}])),countsByTierRarity:Object.fromEntries([1,2,3,4,5].flatMap(t=>CORE_RARITY_BANDS.map(b=>['T'+t+':'+b.rarity,t>=3?b.affixesHighTier:b.affixesLowTier]))),maxFinalHaste:1,maxFinalCritChance:1,maxFinalCritMultiplier:10,maxAdvancedEffects:{accuracyPp:1,evasionPp:1,penetrationPp:1,wardPp:1,shieldStrengthPct:1,hexPotencyPct:1,abilityDamagePct:1,forgeHealingPowerPct:1,tenacityPp:0}};
  const beforeProjection=await read();
  const projection=await projectSaveEquipmentReplacementQA(db,catalogue,p,choice.instanceId,key,baseline,policy);
  assert.equal(projection.status,'base_and_affix_projection');assert.equal(projection.stats.length,simplified?5:9);assert.equal(projection.combatPowerDelta,null);
  assert.deepEqual(await read(),beforeProjection);
  const exact=JSON.parse((await q('select exact_text from eq2_save_qa.equipment_copies where candidate_id=$1',[choice.instanceId])).rows[0].exact_text);
  // No attack affix in core rolls: exact stored attack added only once.
  assert.equal(projection.stats.find(r=>r.stat==='attackPower').delta,exact.baseStats.attack);
  await assert.rejects(()=>projectSaveEquipmentReplacementQA(db,catalogue,p,choice.instanceId,key,{...baseline,revision:revision-1},policy),/baseline_mismatch/);
  await assert.rejects(()=>projectSaveEquipmentReplacementQA(db,catalogue,p,choice.instanceId,key,{...baseline,actor:{...baseline.actor,tags:[...baseline.actor.tags,'combat-v2-gear-base-resolved']}},policy),/baseline_mismatch/);
  if(simplified){
   assert.equal(exact.rollVersion,rollVersion);
   assert.equal(projection.statPolicy,rollVersion);
   assert.equal(projection.stats.length+projection.effects.length,10);
   assert.equal(new Set([...projection.stats,...projection.effects].map(r=>r.stat)).size,10);
   assert(!projection.stats.some(r=>r.stat==='accuracy'));
   assert.equal(projection.effects.filter(r=>r.stat==='speed').length,1);
   assert.equal(projection.effects.filter(r=>r.stat==='abilityPower').length,1);
   assert(![...projection.stats,...projection.effects].some(r=>['haste','evasion','evasionPp','healingPower','abilityDamagePct','forgeHealingPowerPct'].includes(r.stat)));
   const expected=id=>Math.round(exact.roll.affixes.filter(a=>a.id===id).reduce((n,a)=>n+a.percent/100,0)*100000)/100000;
   assert.equal(projection.effects.find(r=>r.stat==='speed').after,expected('speed_pp'));
   assert.equal(projection.effects.find(r=>r.stat==='abilityPower').after,expected('ability_power_pct'));
   const {inspectSaveEquipmentQA}=require(build+'equipment/equipment-crafting-v2-core-inspection-save-sql.js');
   const inspected=await inspectSaveEquipmentQA(db,p,[choice.instanceId],key);
   assert.deepEqual(inspected.items[0].affixes,exact.roll.affixes);
   assert.deepEqual(await read(),beforeProjection);
   const {coreDigest}=require(build+'equipment/equipment-crafting-v2-core-catalogue.js');
   const {loadSetImpactAuditQA,projectSetImpactQA}=require(build+'equipment/equipment-crafting-v2-core-set-impact.js');
   const auditText=readFileSync(setAuditPath,'utf8'),auditBody=JSON.parse(auditText);
   const audit=loadSetImpactAuditQA(auditText,coreDigest(auditBody),stage.candidateDigest,templates.templateCatalogueDigest);
   const expectedRules={'eq2_t5_snowveil':['speed',.02],'eq2_t5_whitefang':['speed',.03],'eq2_t5_nightglass':['abilityPower',.03],'eq2_t5_dawnweave':['abilityPower',.03],'eq2_t5_stormthread':['speed',.03],'eq2_rare_t5_shardrunner':['speed',.02],'eq2_rare_t5_dawnspire':['abilityPower',.04]};
   for(const [setId,[stat,value]] of Object.entries(expectedRules)){
    const row=audit.lookup(setId);assert(row);
    const members=row.members.slice(0,2).map(m=>({itemId:m.id,slot:m.slot,setId,recipeCatalogueDigest:stage.candidateDigest,templateCatalogueDigest:templates.templateCatalogueDigest}));
    const expected=[{thresholdId:setId+':2',stat,value}];
    const gain=projectSetImpactQA(members.slice(0,1),members,audit),loss=projectSetImpactQA(members,members.slice(0,1),audit);
    assert.equal(gain.canPreviewStatic,true);assert.deepEqual(gain.afterSimplifiedRules,expected);assert.deepEqual(gain.beforeSimplifiedRules,[]);
    assert.deepEqual(loss.beforeSimplifiedRules,expected);assert.deepEqual(loss.afterSimplifiedRules,[]);
   }
   const ceilings=Object.fromEntries(Object.keys(baseline.actor.stats).map(k=>[k,100000]));
   const wired=await projectSaveEquipmentReplacementQA(db,catalogue,p,choice.instanceId,key,baseline,policy,{audit,ceilings});
   assert.deepEqual(wired.effects,projection.effects);
   assert.deepEqual(await read(),beforeProjection);
   report.simplified={rollVersion,recipes:469,exactDeliveryCopies:469,canonicalProjection:true,immutableInspection:true,deferredRecovery:true,staticThresholdGainLossCases:14,releaseEnabled:false};
   writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
   return;
  }
  if(setAuditPath){
   const {coreDigest}=require(build+'equipment/equipment-crafting-v2-core-catalogue.js');
   const {loadSetImpactAuditQA,projectSetImpactQA}=require(build+'equipment/equipment-crafting-v2-core-set-impact.js');
   const {applyExactSetStatCandidatesQA}=require(build+'combat/v2/equipment-set-effects.js');
   const sourceText=readFileSync(setAuditPath,'utf8'),source=JSON.parse(sourceText);
   const audit=loadSetImpactAuditQA(sourceText,coreDigest(source),stage.candidateDigest,templates.templateCatalogueDigest);
   const member=(s,m)=>({itemId:m.id,slot:m.slot,setId:s.setId,recipeCatalogueDigest:stage.candidateDigest,templateCatalogueDigest:templates.templateCatalogueDigest});
   const all=source.rows.filter(s=>s.members.every(m=>!m.dungeonExclusive));
   assert.equal(all.length,85);
   assert.equal(all.filter(s=>/^eq2_t[1-4]_/.test(s.setId)).length,48);
   assert.equal(all.filter(s=>s.setId.startsWith('EQ2_SET_')).length,15);
   let crossed=0;
   for(const s of all)for(const t of s.thresholds){
    const members=s.members.map(m=>member(s,m));
    const a=members.slice(0,t.pieces-1),b=members.slice(0,t.pieces);
    const gain=projectSetImpactQA(a,b,audit),loss=projectSetImpactQA(b,a,audit);
    assert.equal(gain.sets[0].milestones.find(m=>m.pieces===t.pieces).change,'gained');
    assert.equal(loss.sets[0].milestones.find(m=>m.pieces===t.pieces).change,'lost');
    assert.equal(gain.sets[0].milestones.find(m=>m.pieces===t.pieces).appliedLive,false);crossed++;
   }
   const oath=all.find(s=>s.setId==='eq2_t5_oathplate'),pieces=oath.members.map(m=>member(oath,m));
   const two=projectSetImpactQA(pieces.slice(0,1),pieces.slice(0,2),audit);
   assert.equal(two.canPreviewStatic,true);assert.deepEqual(two.afterRules,[{stat:'defense',mode:'relative',value:.03}]);
   const four=projectSetImpactQA(pieces.slice(0,3),pieces,audit);assert.equal(four.canPreviewStatic,false);assert(four.pending.includes(oath.setId+':4'));
   const ceilings=Object.fromEntries(Object.keys(baseline.actor.stats).map(k=>[k,100000]));
   const baseActor={...baseline.actor,tags:[...baseline.actor.tags,'combat-v2-gear-base-resolved']};
   assert.equal(applyExactSetStatCandidatesQA(baseActor,two.afterRules,ceilings).stats.defense,103);
   assert.throws(()=>loadSetImpactAuditQA(sourceText,'0'.repeat(64),stage.candidateDigest,templates.templateCatalogueDigest),/audit_mismatch/);
   assert.throws(()=>projectSetImpactQA([],[{...pieces[0],itemId:'FAKE'}],audit),/member_mismatch/);
   assert.equal(projectSetImpactQA([],[...pieces.slice(0,2)],undefined).canPreviewStatic,false);
   const wired=await projectSaveEquipmentReplacementQA(db,catalogue,p,choice.instanceId,key,baseline,policy,{audit,ceilings});
   assert.equal(wired.status,'base_and_affix_projection');assert.deepEqual(wired.stats,projection.stats);
   assert.deepEqual(await read(),beforeProjection);
   report.launchSetImpact={craftableSets:all.length,milestoneCrossings:crossed,staticDefensePreview:3,releaseEnabled:false};
  }
  // Compile the actual saved specialization/skill IDs under the same lock.
  const {launchPlayer}=require(build+'combat/content/launch-combat.js');
  const {CLASS_NAMES_V2,SPECIALIZATIONS_V2,SKILL_IDENTITIES_V2}=require(build+'combat/v2/skill-catalog.js');
  const {reviewEquipmentStatFocusQA}=require(build+'equipment/equipment-crafting-v2-stat-focus.js');
  for(const [classId,role] of Object.entries(CLASS_ROLES_V2)){
   const specs=SPECIALIZATIONS_V2.filter(s=>s.classId===classId);assert.equal(specs.length,2);
   const a=reviewEquipmentStatFocusQA(classId,specs[0].id),b=reviewEquipmentStatFocusQA(classId,specs[1].id);
   assert.equal(a.role,role);assert.equal(b.role,role);assert.notDeepEqual(a.priorityStats,b.priorityStats);
   assert.equal(reviewEquipmentStatFocusQA(classId,'unknown'),null);
   assert.equal(reviewEquipmentStatFocusQA(classId,null).specializationName,null);
  }
  const specs=SPECIALIZATIONS_V2.filter(s=>s.classId===cls),skills=SKILL_IDENTITIES_V2.filter(s=>s.classId===cls).slice(0,2);
  const saved=structuredClone(ready);
  saved.character.equipmentV2SkillBuildQA={specializationId:specs[0].id,activeSkills:skills.map(s=>({skillId:s.id,variantId:s.variants[0].id})),talentRanks:{},signaturePassiveIds:[],capstoneId:null};
  await q('update eq2_save_qa.saves set state=$1::jsonb',[JSON.stringify(saved)]);
  const fixtureActor=launchPlayer(CLASS_NAMES_V2[cls],60);
  const classPolicy={version:'synthetic-class-profile-qa',profiles:{[cls]:{classId:cls,minLevel:1,maxLevel:60,statsAtLevel:()=>({...baseline.actor.stats}),basicAttackMs:2400,basicAttackCoeff:1,abilities:fixtureActor.abilities}}};
  const source={classPolicy},beforeSaved=await read();
  const compiled=await projectSaveEquipmentReplacementQA(db,catalogue,p,choice.instanceId,key,source,policy);
  assert.equal(compiled.focus.specializationId,specs[0].id);assert.deepEqual(await read(),beforeSaved);
  const secondSpec=structuredClone(saved);secondSpec.character.equipmentV2SkillBuildQA.specializationId=specs[1].id;
  await q('update eq2_save_qa.saves set state=$1::jsonb',[JSON.stringify(secondSpec)]);
  const secondProjection=await projectSaveEquipmentReplacementQA(db,catalogue,p,choice.instanceId,key,source,policy);
  assert.equal(secondProjection.focus.specializationId,specs[1].id);assert.notDeepEqual(secondProjection.focus.priorityStats,compiled.focus.priorityStats);
  const bad=structuredClone(saved);bad.character.equipmentV2SkillBuildQA.specializationId='foreign-spec';
  await q('update eq2_save_qa.saves set state=$1::jsonb',[JSON.stringify(bad)]);
  await assert.rejects(()=>projectSaveEquipmentReplacementQA(db,catalogue,p,choice.instanceId,key,source,policy),/invalid_build/);
  await q('update eq2_save_qa.saves set state=$1::jsonb',[JSON.stringify(ready)]);
  report.savedSkillBaselineProjection=true;report.specializationFocusCount=18;
  report.savedStatProjection=true;
  report.equipmentDeliveryCopies=469;report.autoDeferred=autoDeferred.length;report.deferredRecovery=true;
  report.regionalBaseSources=REGIONAL_GATHER_SOURCES.length;
  report.blueprintKnowledge=4;report.blueprintSourceCategoriesExercised=5;report.unlearnedDuplicateCopies=1;
  assert.equal(SAVE_SPECIAL_SCOUTING_RELEASED,false);
  const specialOwner={accountId:'QA_special_account',characterId:'QA_special_hero'},specialAlt={...specialOwner,characterId:'QA_special_alt'};
  await q('insert into eq2_save_qa.accounts(id) values($1)',[specialOwner.accountId]);
  for(const who of [specialOwner,specialAlt])await q('insert into eq2_save_qa.characters values($1,$2)',[who.characterId,who.accountId]);
  const specialState={character:{id:specialOwner.characterId,gold:900},inventory:{capacity:1,stacks:[]},bank:{capacity:100,stacks:[]},overflow:{stacks:[]},activity:null,account:{},otherCharacters:[]};
  await q('insert into eq2_save_qa.saves values($1,$2,1,$3::jsonb)',[specialOwner.accountId,specialOwner.characterId,JSON.stringify(specialState)]);
  await q('insert into eq2_save_qa.wallets(character_id,gold,smithing_xp,tailoring_xp,overall_xp,mining_xp,woodcutting_xp,herbalism_xp) values($1,900,0,0,0,0,0,0)',[specialOwner.characterId]);
  const special=SPECIAL_SCOUTING_MISSIONS[0],specialId='special_qa_001';
  const insertSpecial=(id,mission,paid,materials)=>q('insert into eq2_save_qa.special_scout_reservations values($1,$2,$3,$4,$5,2000,$6,$7::jsonb,$8)',[id,specialOwner.accountId,specialOwner.characterId,mission.id,mission.landmark.id,paid,JSON.stringify(materials),'special-scout-v1']);
  await insertSpecial(specialId,special,true,special.materials);
  await assert.rejects(()=>insertSpecial('special_duplicate',special,true,special.materials),/unique|duplicate/i);
  await assert.rejects(()=>settleSaveSpecialScoutingQA(db,specialOwner,specialId,1999),/not_ready/);
  await assert.rejects(()=>settleSaveSpecialScoutingQA(db,specialAlt,specialId,2000),/invalid_reservation/);
  await assert.rejects(()=>settleSaveSpecialScoutingQA(db,foreign,specialId,2000),/invalid_reservation/);
  await assert.rejects(()=>settleSaveSpecialScoutingQA(db,specialOwner,specialId,2000),/storage_full/);
  const beforeSpecial=(await q('select state,revision::text from eq2_save_qa.saves where account_id=$1',[specialOwner.accountId])).rows[0];
  assert.deepEqual(beforeSpecial.state.inventory.stacks,[]);assert.equal(beforeSpecial.revision,'1');
  assert.equal((await q('select count(*)::text as n from eq2_save_qa.special_scout_receipts')).rows[0].n,'0');
  specialState.inventory.capacity=100;
  await q('update eq2_save_qa.saves set state=$2::jsonb where account_id=$1',[specialOwner.accountId,JSON.stringify(specialState)]);
  const specialClaims=await Promise.all(Array.from({length:16},()=>settleSaveSpecialScoutingQA(db,specialOwner,specialId,2000)));
  assert.equal(specialClaims.filter(x=>!x.replayed).length,1);
  assert.ok(specialClaims.every(x=>x.landmark.landmarkId===special.landmark.id&&x.revision===2));
  const afterSpecial=(await q('select state,revision::text from eq2_save_qa.saves where account_id=$1',[specialOwner.accountId])).rows[0];
  assert.deepEqual(afterSpecial.state.inventory.stacks,special.materials);assert.equal(afterSpecial.state.character.gold,900);
  await assert.rejects(()=>q('delete from eq2_save_qa.special_scout_receipts where completion_id=$1',[specialId]),/scouting_elite_evidence_immutable/);
  const unpaid=SPECIAL_SCOUTING_MISSIONS[1];await insertSpecial('special_unpaid',unpaid,false,unpaid.materials);
  await assert.rejects(()=>settleSaveSpecialScoutingQA(db,specialOwner,'special_unpaid',2000),/invalid_reservation/);
  const forged=SPECIAL_SCOUTING_MISSIONS[2];await insertSpecial('special_forged',forged,true,[{...forged.materials[0],quantity:999},forged.materials[1]]);
  await assert.rejects(()=>settleSaveSpecialScoutingQA(db,specialOwner,'special_forged',2000),/invalid_terms/);
  const dispatchOwner={accountId:'QA_dispatch_account',characterId:'QA_dispatch_hero'};
  await q('insert into eq2_save_qa.accounts(id) values($1)',[dispatchOwner.accountId]);
  await q('insert into eq2_save_qa.characters values($1,$2)',[dispatchOwner.characterId,dispatchOwner.accountId]);
  const dispatchState={character:{id:dispatchOwner.characterId,gold:1000},inventory:{capacity:100,stacks:[{itemId:'TRAVEL_RATION',quantity:100}]},bank:{capacity:100,stacks:[{itemId:'COOKED_MEADOW_PERCH',quantity:25}]},overflow:{stacks:[]},activity:null,account:{},otherCharacters:[]};
  await q('insert into eq2_save_qa.saves values($1,$2,1,$3::jsonb)',[dispatchOwner.accountId,dispatchOwner.characterId,JSON.stringify(dispatchState)]);
  await q('insert into eq2_save_qa.wallets(character_id,gold,smithing_xp,tailoring_xp,overall_xp,mining_xp,woodcutting_xp,herbalism_xp) values($1,1000,0,0,0,0,0,0)',[dispatchOwner.characterId]);
  await q('insert into eq2_save_qa.special_scout_access values($1,$2,20,2,$3::jsonb)',[dispatchOwner.accountId,dispatchOwner.characterId,JSON.stringify(['SCOUT_GREENFIELDS','SCOUT_OLD_MINES'])]);
  await q('insert into eq2_save_qa.special_scout_companions(account_id,companion_id,blocked,level,bond_level) values($1,$2,false,10,1)',[dispatchOwner.accountId,'UNIT_001']);
  const cmd={completionId:'dispatch_001',missionId:'SCOUT_SPECIAL_GREENFIELDS',companionIds:['UNIT_001'],rationCount:34,expectedRevision:1};
  await assert.rejects(()=>reserveSaveSpecialScoutingQA(db,dispatchOwner,{...cmd,rationCount:33},1000),/invalid_request/);
  const legacyLock={sourceId:'legacy_001',lane:'legacy',companionIds:['UNIT_001'],endsAtMs:1500};
  await reserveScoutExternalCustodyQA(db,dispatchOwner,legacyLock,1000);
  await assert.rejects(()=>reserveSaveSpecialScoutingQA(db,dispatchOwner,cmd,2000),/companion_unavailable/);
  assert.equal((await reserveScoutExternalCustodyQA(db,dispatchOwner,legacyLock,2000)).replayed,true);
  await assert.rejects(()=>releaseScoutExternalCustodyQA(db,dispatchOwner,legacyLock.sourceId,'trial'),/custody_conflict/);
  await releaseScoutExternalCustodyQA(db,dispatchOwner,legacyLock.sourceId,'legacy');
  assert.equal((await releaseScoutExternalCustodyQA(db,dispatchOwner,legacyLock.sourceId,'legacy')).replayed,true);
  const dispatches=await Promise.all(Array.from({length:16},()=>reserveSaveSpecialScoutingQA(db,dispatchOwner,cmd,1000)));
  const dispatch=dispatches[0];assert.equal(dispatches.filter(x=>!x.replayed).length,1);assert.equal(dispatch.revision,2);
  const dispatchRead=async()=>(await q('select state,revision::text from eq2_save_qa.saves where account_id=$1',[dispatchOwner.accountId])).rows[0];
  const started=await dispatchRead();assert.equal(started.state.character.gold,900);assert.equal(started.state.inventory.stacks[0].quantity,66);
  await assert.rejects(()=>reserveSaveSpecialScoutingQA(db,dispatchOwner,{...cmd,missionId:'SCOUT_SPECIAL_MINES'},1001),/request_collision/);
  const next={...cmd,completionId:'dispatch_002',missionId:'SCOUT_SPECIAL_MINES',expectedRevision:2};
  await assert.rejects(()=>reserveSaveSpecialScoutingQA(db,dispatchOwner,next,dispatch.endsAtMs),/companion_unavailable/);
  await assert.rejects(()=>db.transaction(sql=>assertSaveSpecialScoutCompanionIdleQA(sql,dispatchOwner.accountId,'UNIT_001')),/companion_unavailable/);
  for(const lane of ['legacy','ordinary_camp','training','trial','equipped']){
   await assert.rejects(()=>reserveScoutExternalCustodyQA(db,dispatchOwner,{sourceId:'blocked_'+lane,lane,companionIds:['UNIT_001'],endsAtMs:dispatch.endsAtMs+1000},dispatch.endsAtMs),/companion_unavailable/);
  }
  // Distinct companions still contend for the same camp, even across lanes.
  for(const cid of ['UNIT_002','UNIT_003'])await q('insert into eq2_save_qa.special_scout_companions(account_id,companion_id,blocked,level,bond_level) values($1,$2,false,10,1)',[dispatchOwner.accountId,cid]);
  const campLock={sourceId:'ordinary_002',lane:'ordinary_camp',companionIds:['UNIT_002'],endsAtMs:dispatch.endsAtMs+1000};
  await reserveScoutExternalCustodyQA(db,dispatchOwner,campLock,1001);
  await assert.rejects(()=>reserveScoutExternalCustodyQA(db,dispatchOwner,{...campLock,sourceId:'legacy_003',lane:'legacy',companionIds:['UNIT_003']},1001),/camp_full/);
  await assert.rejects(()=>reserveSaveSpecialScoutingQA(db,dispatchOwner,{...next,companionIds:['UNIT_003']},1001),/camp_full/);
  // Expiry releases the special mission's camp slot, but its team remains locked.
  const thirdLock={...campLock,sourceId:'legacy_003',lane:'legacy',companionIds:['UNIT_003']};
  await reserveScoutExternalCustodyQA(db,dispatchOwner,thirdLock,dispatch.endsAtMs);
  await releaseScoutExternalCustodyQA(db,dispatchOwner,campLock.sourceId,campLock.lane);
  await releaseScoutExternalCustodyQA(db,dispatchOwner,thirdLock.sourceId,thirdLock.lane);
  const beforeDrift=await dispatchRead();
  await q('delete from eq2_save_qa.special_scout_companion_leases where account_id=$1 and completion_id=$2',[dispatchOwner.accountId,cmd.completionId]);
  await assert.rejects(()=>settleSaveSpecialScoutingQA(db,dispatchOwner,cmd.completionId,dispatch.endsAtMs),/custody_drift/);
  assert.deepEqual(await dispatchRead(),beforeDrift);
  await q('insert into eq2_save_qa.special_scout_companion_leases(account_id,companion_id,completion_id) values($1,$2,$3)',[dispatchOwner.accountId,'UNIT_001',cmd.completionId]);
  const settled=await settleSaveSpecialScoutingQA(db,dispatchOwner,cmd.completionId,dispatch.endsAtMs);assert.equal(settled.revision,3);
  assert.equal((await dispatchRead()).state.character.gold,900);
  await db.transaction(sql=>assertSaveSpecialScoutCompanionIdleQA(sql,dispatchOwner.accountId,'UNIT_001'));
  const equippedLock={sourceId:'equipped_001',lane:'equipped',companionIds:['UNIT_001'],endsAtMs:null};
  await reserveScoutExternalCustodyQA(db,dispatchOwner,equippedLock,dispatch.endsAtMs);
  await assert.rejects(()=>reserveSaveSpecialScoutingQA(db,dispatchOwner,{...next,expectedRevision:3},dispatch.endsAtMs),/companion_unavailable/);
  await releaseScoutExternalCustodyQA(db,dispatchOwner,equippedLock.sourceId,'equipped');
  await assert.rejects(()=>q("update eq2_save_qa.scout_external_custody set status='active' where account_id=$1 and source_id=$2",[dispatchOwner.accountId,equippedLock.sourceId]),/custody_immutable/);
  assert.ok(dispatch.teamBonus>0&&dispatch.teamBonus<=.2);
  const mixed={completionId:next.completionId,missionId:next.missionId,companionIds:next.companionIds,expectedRevision:3,food:[{itemId:'TRAVEL_RATION',quantity:10},{itemId:'COOKED_MEADOW_PERCH',quantity:18}]};
  await assert.rejects(()=>reserveSaveSpecialScoutingQA(db,dispatchOwner,{...mixed,food:[{itemId:'COPPER_ORE',quantity:500}]},dispatch.endsAtMs),/invalid_food/);
  await assert.rejects(()=>reserveSaveSpecialScoutingQA(db,dispatchOwner,{...mixed,food:[{itemId:'TRAVEL_RATION',quantity:1}]},dispatch.endsAtMs),/missing_stamina/);
  const nextDispatch=await reserveSaveSpecialScoutingQA(db,dispatchOwner,mixed,dispatch.endsAtMs);
  const mixedState=(await dispatchRead()).state;
  assert.equal(mixedState.inventory.stacks.find(x=>x.itemId==='TRAVEL_RATION').quantity,56);
  assert.equal(mixedState.bank.stacks.find(x=>x.itemId==='COOKED_MEADOW_PERCH').quantity,7);
  assert.equal(nextDispatch.revision,4);assert.equal((await dispatchRead()).state.character.gold,680);
  const titleId='scouting2:landmarks:asterfall:v1';
  await assert.rejects(()=>claimSaveLandmarkTitleQA(db,dispatchOwner,titleId,nextDispatch.endsAtMs),/title_not_earned/);
  await settleSaveSpecialScoutingQA(db,dispatchOwner,nextDispatch.completionId,nextDispatch.endsAtMs);
  const dispatchAlt={...dispatchOwner,characterId:'QA_dispatch_alt'};
  await q('insert into eq2_save_qa.characters values($1,$2)',[dispatchAlt.characterId,dispatchAlt.accountId]);
  const beforeTitle=await dispatchRead();
  const claims=await Promise.all(Array.from({length:16},(_,i)=>claimSaveLandmarkTitleQA(db,i%2?dispatchOwner:dispatchAlt,titleId,nextDispatch.endsAtMs)));
  assert.equal(claims.filter(x=>!x.replayed).length,1);assert.ok(claims.every(x=>x.title==='Keeper of Asterfall Trails'&&x.cosmeticOnly));
  assert.deepEqual(await dispatchRead(),beforeTitle);
  await assert.rejects(()=>claimSaveLandmarkTitleQA(db,foreign,titleId,nextDispatch.endsAtMs),/title_not_earned/);
  await assert.rejects(()=>claimSaveLandmarkTitleQA(db,dispatchOwner,'scouting2:landmarks:realm:v1',nextDispatch.endsAtMs),/title_not_earned/);
  await assert.rejects(()=>q('delete from eq2_save_qa.special_scout_titles where account_id=$1',[dispatchOwner.accountId]),/scouting_elite_evidence_immutable/);
  // Use the actual pinned 469-recipe catalogue, never a fake recipe ID.
  const rollKey='qa-blueprint-entropy-key-123456789';
  const baseRoll={completion_id:'roll_0',account_id:p.accountId,character_id:p.characterId,source_kind:'exploration',source_target:'scout2:SCOUT_FROSTMARCH_WYRMSPINE',committed:true,eligible:true,policy:SCOUT_BLUEPRINT_ROLL_POLICY,catalogue_digest:stage.candidateDigest,key_digest:scoutBlueprintKeyDigestQA(rollKey)};
  for(const [kind,target,allowed] of [['exploration','scout2:SCOUT_FROSTMARCH_WYRMSPINE',['EQ2_BP_RARE_T5_SHARDRUNNER','EQ2_BP_RARE_T5_DAWNSPIRE']],['exploration_elite','SCOUT_ELITE_WYRMSPINE',['EQ2_BP_RARE_T5_BLOODSTEEL']]]){
   const selected=new Map();
   for(let i=0;i<100000&&selected.size<2;i++){
    const r={...baseRoll,source_kind:kind,source_target:target,completion_id:'roll_'+kind+'_'+i};
    const recipe=decideScoutingBlueprintRollQA(catalogue,r,rollKey);
    if(!selected.has(Boolean(recipe)))selected.set(Boolean(recipe),r);
    if(recipe)assert.ok(allowed.includes(catalogue.lookup(recipe).terms.blueprintId));
   }
   assert.equal(selected.size,2);
   for(const [awarded,r] of selected){
    await q('insert into eq2_save_qa.scouting_blueprint_roll_proofs values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[r.completion_id,r.account_id,r.character_id,r.source_kind,r.source_target,r.committed,r.eligible,r.policy,r.catalogue_digest,r.key_digest]);
    await assert.rejects(()=>settleScoutingBlueprintRollQA(db,catalogue,foreign,r.completion_id,rollKey),/invalid_roll_proof/);
    await assert.rejects(()=>settleScoutingBlueprintRollQA(db,catalogue,p,r.completion_id,rollKey+'wrong'),/invalid_roll_proof/);
    const results=await Promise.all(Array.from({length:16},()=>settleScoutingBlueprintRollQA(db,catalogue,p,r.completion_id,rollKey)));
    assert.equal(results.filter(x=>!x.rollReplayed).length,1);assert.ok(results.every(x=>x.awarded===awarded));
    if(awarded){assert.ok(results.every(x=>x.copy.copyId===results[0].copy.copyId&&allowed.includes(x.copy.blueprintId)));}
    else assert.ok(results.every(x=>x.copy===null));
   }
  }
  assert.equal(decideScoutingBlueprintRollQA(catalogue,{...baseRoll,eligible:false},rollKey),null);
  assert.equal(decideScoutingBlueprintRollQA(catalogue,{...baseRoll,source_target:'scout2:SCOUT_GREENFIELDS'},rollKey),null);
  assert.throws(()=>decideScoutingBlueprintRollQA(catalogue,{...baseRoll,source_target:'scout2:SCOUT_ASHLANDS'},rollKey),/unknown_roll_source/);
  assert.throws(()=>decideScoutingBlueprintRollQA(catalogue,{...baseRoll,catalogue_digest:'0'.repeat(64)},rollKey),/catalogue_mismatch/);
  if(rareOverlayPath){
   const overlayText=readFileSync(rareOverlayPath,'utf8'),overlay=JSON.parse(overlayText);
   const pins={overlayDigest:overlay.digest,recipeDigest:stage.candidateDigest,templateDigest:templates.templateCatalogueDigest};
   const expanded=extendDisabledCoreRareCatalogueQA(catalogue,overlayText,pins);
   assert.equal(CORE_RARE_OVERLAY_RELEASED,false);assert.equal(expanded.count,481);
   assert.throws(()=>extendDisabledCoreRareCatalogueQA(catalogue,overlayText,{...pins,overlayDigest:'0'.repeat(64)}),/rare_overlay_digest/);
   for(const {terms} of stage.recipes)assert.deepEqual(expanded.lookup(terms.recipeId),catalogue.lookup(terms.recipeId));
   const ready=overlay.rows.filter(x=>x.trait===null),blocked=overlay.rows.filter(x=>x.trait!==null);
   assert.equal(ready.length,12);assert.equal(blocked.length,3);
   assert.deepEqual(overlay.retiredBlueprintIds,["EQ2_BP_T2_WOODLAND_MENDING","EQ2_BP_T3_AMBERGLASS_WARD","EQ2_BP_T3_MIRAGE_PRECISION"]);
   assert.deepEqual(overlay.retiredPieceIds,["EQ2_RARE_T2_WOODLAND_MENDING","EQ2_RARE_T3_AMBERGLASS_WARD","EQ2_RARE_T3_MIRAGE_PRECISION"]);
   for(const id of overlay.retiredBlueprintIds)assert.equal(expanded.lookupBlueprint(id),undefined);
   for(const id of overlay.retiredPieceIds)assert.equal(expanded.lookupPiece(id),undefined);
   for(const row of blocked){assert.equal(expanded.lookup(row.terms.recipeId),undefined);assert.equal(expanded.lookupBlueprint(row.terms.blueprintId),undefined);}
   const owner={accountId:'QA_rare_overlay_account',characterId:'QA_rare_overlay_hero'},stock=new Map();
   for(const row of ready)for(const input of row.terms.inputs){assert.ok(registered.has(input.itemId),'Unregistered rare material '+input.itemId);stock.set(input.itemId,(stock.get(input.itemId)??0)+input.quantity);}
   await q('insert into eq2_save_qa.accounts(id) values($1)',[owner.accountId]);
   await q('insert into eq2_save_qa.characters values($1,$2)',[owner.characterId,owner.accountId]);
   const rareState={character:{id:owner.characterId,gold:1000000000},inventory:{capacity:100,stacks:[...stock].map(([itemId,quantity])=>({itemId,quantity}))},bank:{capacity:100,stacks:[]},overflow:{stacks:[]},activity:null,account:{},otherCharacters:[]};
   await q('insert into eq2_save_qa.saves values($1,$2,1,$3::jsonb)',[owner.accountId,owner.characterId,JSON.stringify(rareState)]);
   await q('insert into eq2_save_qa.wallets(character_id,gold,smithing_xp,tailoring_xp,overall_xp,mining_xp,woodcutting_xp,herbalism_xp) values($1,1000000000,$2,$2,0,$2,$2,$2)',[owner.characterId,professionTotalXpForLevelV2(100)]);
   let rareRev=1,rareNow=1000;
   for(const [i,row] of ready.entries()){
    const t=row.terms,c=expanded.lookup(t.recipeId);
    assert.deepEqual(expanded.lookupBlueprint(t.blueprintId),c);assert.equal(c.template.innate.length,1);assert.equal(c.template.innate[0].scaleWithRarityOrQuality,false);
    assert.ok(!['hex_potency_pct','shield_strength_pct','class_healing_pct'].includes(c.template.innate[0].stat));
    const req={recipeId:t.recipeId,requestId:'rare-overlay-'+i,expectedRevision:rareRev};
    await assert.rejects(()=>reserveSaveAssemblyQA(db,expanded,owner,req,rareNow,key),/blueprint_not_owned/);
    const source='rare-overlay-source-'+i,kind=row.sourceFamilies.includes('exploration')?'exploration':row.sourceFamilies.includes('hidden_elite')?'exploration_elite':row.sourceFamilies.includes('dungeon_chest')?'dungeon_chest':row.sourceFamilies.includes('world_boss_chest')?'world_boss_chest':'gathering';
    await q('insert into eq2_save_qa.blueprint_source_proofs values($1,$2,$3,$4,$5,$6,$7,$8,true,true)',[source,owner.accountId,owner.characterId,kind,'qa-rare-overlay',t.recipeId,t.blueprintId,c.catalogueDigest]);
    const grant=await acquireSaveBlueprintQA(db,expanded,owner,source);
    await learnSaveBlueprintQA(db,owner,grant.copy.copyId,'rare-learn-'+i);
    const started=await reserveSaveAssemblyQA(db,expanded,owner,req,rareNow,key);rareRev++;
    rareNow=started.job.finishesAtMs;
    const done=await claimSaveAssemblyQA(db,owner,req.requestId,rareRev,rareNow,key);rareRev++;
    assert.equal(done.result.roll.pieceId,t.pieceId);assert.deepEqual(done.result.innate,c.template.innate);assert.equal(done.result.mayMint,false);assert.equal(done.result.mayEquip,false);
   }
   // Both policies coexist. Older rolls retain their exact outcome against
   // the expanded catalogue; V2 may award authored individual pieces.
   const v1=baseRoll,v2={...baseRoll,policy:SCOUT_BLUEPRINT_OVERLAY_ROLL_POLICY,catalogue_digest:overlay.digest};
   assert.equal(decideScoutingBlueprintRollQA(catalogue,v1,rollKey),decideScoutingBlueprintRollQA(expanded,v1,rollKey));
   assert.throws(()=>decideScoutingBlueprintRollQA(catalogue,v2,rollKey),/catalogue_mismatch/);
   for(const [kind,target] of [['exploration','scout2:SCOUT_FROSTMARCH_WYRMSPINE'],['exploration_elite','SCOUT_ELITE_WYRMSPINE']]){
    const selected=new Map(),entries=scoutingBlueprintPoolReviewQA()[kind].entries;
    for(let i=0;i<100000&&selected.size<3;i++){
     const r={...v2,source_kind:kind,source_target:target,completion_id:'roll_v2_'+kind+'_'+i};
     const recipe=decideScoutingBlueprintRollQA(expanded,r,rollKey);
     const contract=recipe?expanded.lookup(recipe):null;
     const bucket=!contract?'none':contract.catalogueDigest===overlay.digest?'individual':'master';
     if(contract)assert.ok(entries.some(e=>e.id===contract.terms.blueprintId));
     if(!selected.has(bucket))selected.set(bucket,r);
    }
    assert.equal(selected.size,3);
    for(const [bucket,r] of selected){
     await q('insert into eq2_save_qa.scouting_blueprint_roll_proofs values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[r.completion_id,r.account_id,r.character_id,r.source_kind,r.source_target,r.committed,r.eligible,r.policy,r.catalogue_digest,r.key_digest]);
     const results=await Promise.all(Array.from({length:16},()=>settleScoutingBlueprintRollQA(db,expanded,p,r.completion_id,rollKey)));
     assert.equal(results.filter(x=>!x.rollReplayed).length,1);assert.ok(results.every(x=>x.awarded===(bucket!=='none')));
     if(bucket!=='none'){const c=expanded.lookupBlueprint(results[0].copy.blueprintId);assert.equal(c.catalogueDigest,bucket==='individual'?overlay.digest:stage.candidateDigest);}
     else assert.ok(results.every(x=>x.copy===null));
    }
   }
   report.rareOverlayQA={base:469,additional:12,blockedTraits:3,retiredExcluded:3,crafted:12,versionedRolls:true,releaseEnabled:false};
  }
  report.scoutingBlueprintRollSettlement=true;
  report.landmarkTitleSettlement=true;
  report.specialMissionDispatch=true;
  report.specialMissionSettlement=true;
  writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
 }finally{await db.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
