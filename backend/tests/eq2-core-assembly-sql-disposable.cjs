// Synthetic catalogue fixture for transaction tests; generated design hashes
// are verified separately in the economy workflow. No production authority.
const assert=require('node:assert/strict');
const {readFileSync,mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const build='../.equipment-v2-foundation-build/backend/src/server/';
const {coreDigest,loadDisabledCoreCatalogue,CORE_ASSEMBLY_VERSION}=require(build+'equipment/equipment-crafting-v2-core-catalogue.js');
const {reserveCoreAssemblyQA,claimCoreAssemblyQA,CORE_ASSEMBLY_RELEASED}=require(build+'equipment/equipment-crafting-v2-core-assembly-sql.js');
const {professionTotalXpForLevelV2}=require(build+'progression/v2/character-progression.js');
const key='disposable-test-key-not-a-production-secret-001';
const p={accountId:'qa-account',characterId:'qa-hero'};
const bps=['CITADEL','BLOODSTEEL','SHARDRUNNER','DAWNSPIRE'].map(x=>'EQ2_BP_RARE_T5_'+x);
const dungeonExclusiveIds=Array.from({length:29},(_,i)=>'EQ2_QA_DUNGEON_'+i);
const recipes=[],templates=[];
for(let i=0;i<469;i++){
 const pieceId='EQ2_QA_ASSEMBLY_'+i,blueprintId=i<20?bps[i%4]:null,tier=i<20?5:1;
 const terms={recipeId:pieceId+'_FOUNDATION_REVIEW',pieceId,tier,route:'foundation',profession:i<20?'smithing':'tailoring',professionLevel:i<20?46:1,craftCombatLevelRequired:0,wearLevelCandidate:tier===5?52:2,gold:100,xp:200,seconds:60,inputs:[{itemId:'COPPER_ORE',quantity:2},{itemId:i===21?'EQ2_QA_UNREGISTERED':i===22?'EQ2_GREENWOOD_PLANK':'GREENWOOD_LOG',quantity:3}],blueprintRequired:!!blueprintId,blueprintId,rareSignatureIds:[]};
 const termsDigest=coreDigest(terms);
 recipes.push({version:CORE_ASSEMBLY_VERSION,terms,termsDigest,state:'STAGED_DISABLED',mayRegister:false,mayStart:false,mayClaim:false,mayMint:false});
 const t={template:{id:pieceId,name:'QA '+i,tier,slot:'helmet',role:'tank',material:'steel',profile:'defense_health'},baseStats:{attack:0,defense:10,hp:20},innate:blueprintId?[{stat:'max_hp_pct',unit:'relative_percent',value:3,scaleWithRarityOrQuality:false,blockers:[]}]:[],recipeTermsDigest:termsDigest,blueprintId,wearLevelCandidate:terms.wearLevelCandidate,mayRegister:false,mayMint:false,mayEquip:false,combatReady:false};
 templates.push({...t,templateDigest:coreDigest(t)});
}
const stage={schema:CORE_ASSEMBLY_VERSION,status:'STAGED_DISABLED_NOT_AUTHORIZED',releaseEnabled:false,mayRegister:false,mayMint:false,recipes,dungeonExclusiveIds};
const candidateDigest=coreDigest(stage);
const templ={version:'eq2-complete-template-candidates-v1',status:stage.status,rollPolicy:'eq2-core-roll-candidate-v1',recipeCandidateDigest:candidateDigest,releaseEnabled:false,templates,dungeonExclusiveIds};
const templateDigest=coreDigest(templ),expected={recipeDigest:candidateDigest,templateDigest};
const stageText=JSON.stringify({...stage,candidateDigest}),templateText=JSON.stringify({...templ,templateCatalogueDigest:templateDigest});
const catalogue=loadDisabledCoreCatalogue(stageText,templateText,expected);
assert.equal(catalogue.count,469);assert.equal(CORE_ASSEMBLY_RELEASED,false);
assert.throws(()=>loadDisabledCoreCatalogue(stageText,templateText,{...expected,recipeDigest:'0'.repeat(64)}),/digest_mismatch/);
assert.throws(()=>loadDisabledCoreCatalogue(stageText.replace('"gold":100','"gold":1'),templateText,expected),/digest_mismatch/);
const dir=mkdtempSync(join(tmpdir(),'eq2-assembly-'));
async function run(){
 let db=new PGlite(dir);
 try{
  await db.exec(readFileSync(join(__dirname,'fixtures/eq2-starter-materials/disposable-ledger.sql'),'utf8'));
  await db.exec("insert into eq2_starter_qa.accounts values ('qa-account',1),('qa-other',1); insert into eq2_starter_qa.characters values ('qa-hero','qa-account'),('qa-alt','qa-account'),('qa-foreign','qa-other'); insert into eq2_starter_qa.training_wallets(character_id,gold,tailoring_xp) values ('qa-hero',10000,0)");
  await db.query("update eq2_starter_qa.training_wallets set smithing_xp=$1 where character_id='qa-hero'",[professionTotalXpForLevelV2(46)]);
  const seed=(item,q)=>db.query('insert into eq2_starter_qa.balances values($1,$2,$3) on conflict(character_id,material_id) do update set quantity=excluded.quantity',[p.characterId,item,q]);
  const bal=async item=>Number((await db.query('select quantity::text from eq2_starter_qa.balances where character_id=$1 and material_id=$2',[p.characterId,item])).rows[0]?.quantity??0);
  const wallet=async()=>Object.fromEntries(Object.entries((await db.query("select gold::text,smithing_xp::text,tailoring_xp::text from eq2_starter_qa.training_wallets where character_id='qa-hero'")).rows[0]).map(([k,v])=>[k,Number(v)]));
  const reserve=(i,requestId,now=1000)=>reserveCoreAssemblyQA(db,catalogue,p,{recipeId:recipes[i].terms.recipeId,requestId},now,key);
  const claim=(requestId,now=61000,k=key)=>claimCoreAssemblyQA(db,p,requestId,now,k);
  await seed('COPPER_ORE',20);await seed('GREENWOOD_LOG',2);
  const pre=await wallet();
  await assert.rejects(()=>reserve(0,'rare-no-bp'),/blueprint_not_owned/);
  await db.query("insert into eq2_starter_qa.core_learned_blueprints(account_id,blueprint_id,source_receipt_id) values ('qa-other',$1,'foreign-proof')",[bps[0]]);
  await assert.rejects(()=>reserve(0,'rare-foreign-bp'),/blueprint_not_owned/);
  await assert.rejects(()=>reserve(20,'short'),/insufficient_material/);
  await assert.rejects(()=>reserve(21,'unregistered'),/unregistered_material/);
  assert.equal(await bal('COPPER_ORE'),20);assert.equal(await bal('GREENWOOD_LOG'),2);assert.deepEqual(await wallet(),pre);
  await seed('GREENWOOD_LOG',30);
  await db.query("insert into eq2_starter_qa.core_learned_blueprints(account_id,blueprint_id,source_receipt_id) values ('qa-account',$1,'qa-only-proof')",[bps[0]]);
  const reservations=await Promise.all(Array.from({length:16},()=>reserve(0,'rare')));
  assert.equal(reservations.filter(r=>!r.replayed).length,1);assert.equal(await bal('COPPER_ORE'),18);assert.equal(await bal('GREENWOOD_LOG'),27);assert.equal((await wallet()).gold,9900);
  await assert.rejects(()=>reserve(20,'rare'),/request_collision/);
  await assert.rejects(()=>claim('rare',60999),/job_not_finished/);
  await assert.rejects(()=>claim('rare',61000,key+'wrong'),/entropy_key_mismatch/);
  await assert.rejects(()=>claimCoreAssemblyQA(db,{...p,characterId:'qa-alt'},'rare',61000,key),/invalid_accepted_contract/);
  const saved=await wallet();
  await db.exec("update eq2_starter_qa.training_wallets set smithing_xp=9007199254740991 where character_id='qa-hero'");
  await assert.rejects(()=>claim('rare'),/xp_overflow/);
  assert.equal((await db.query('select * from eq2_starter_qa.core_assembly_results')).rows.length,0);
  await db.query("update eq2_starter_qa.training_wallets set smithing_xp=$1 where character_id='qa-hero'",[saved.smithing_xp]);
  await db.close();db=new PGlite(dir);
  const claims=await Promise.all(Array.from({length:16},()=>claim('rare')));
  assert.equal(claims.filter(r=>!r.replayed).length,1);
  assert(claims.every(r=>JSON.stringify(r.result)===JSON.stringify(claims[0].result)));
  const result=claims[0].result;
  assert.equal(result.roll.tier,5);assert.equal(result.mayMint,false);assert.equal(result.mayEquip,false);assert.equal(result.innate[0].value,3);
  assert.equal((await wallet()).smithing_xp,saved.smithing_xp+200);assert.equal((await wallet()).tailoring_xp,0);
  const normal=await reserve(20,'normal',70000);await claim('normal',normal.finishesAtMs);
  assert.equal((await wallet()).tailoring_xp,200);
  assert.equal((await db.query('select * from eq2_starter_qa.core_assembly_results')).rows.length,2);
  console.log('PASS: disposable versioned assembly, exact blueprint ownership, material rollback, 16 retry reservations/claims, XP overflow, restart and disabled results');
 }finally{await db.close();rmSync(dir,{recursive:true,force:true});}
}
async function saveBacked(){
 const db=new PGlite();await db.waitReady;
 const {reserveSaveAssemblyQA,claimSaveAssemblyQA,cancelSaveAssemblyQA,SAVE_ASSEMBLY_RELEASED}=require(build+'equipment/equipment-crafting-v2-core-assembly-save-sql.js');
 const {reserveSaveProcessing,settleSaveProcessing,beginSaveGather}=require(build+'equipment/equipment-crafting-v2-training-save-sql.js');
 assert.equal(SAVE_ASSEMBLY_RELEASED,false);
 const state={character:{id:p.characterId,gold:1000},inventory:{capacity:12,stacks:[{itemId:'GREENWOOD_LOG',quantity:9},{itemId:'COPPER_ORE',quantity:1}]},bank:{capacity:12,stacks:[{itemId:'COPPER_ORE',quantity:1}]},overflow:{stacks:[]},activity:null,account:{entitlements:{vip:true},premiumCurrencyBalance:42},otherCharacters:[]};
 const q=(s,a=[])=>db.query(s,a);
 const read=async()=>({save:(await q('select state,revision::text from eq2_save_qa.saves')).rows[0],wallet:(await q('select gold::text,tailoring_xp::text,woodcutting_xp::text from eq2_save_qa.wallets')).rows[0]});
 const request={requestId:'save-gear',recipeId:recipes[22].terms.recipeId,expectedRevision:3};
 try{
  await db.exec(readFileSync(join(__dirname,'fixtures/eq2-save-processing/disposable-ledger.sql'),'utf8'));
  await q('insert into eq2_save_qa.accounts(id) values($1)',[p.accountId]);
  await q('insert into eq2_save_qa.characters values($1,$2)',[p.characterId,p.accountId]);
  await q('insert into eq2_save_qa.saves values($1,$2,1,$3::jsonb)',[p.accountId,p.characterId,JSON.stringify(state)]);
  await q('insert into eq2_save_qa.wallets(character_id,gold,smithing_xp,tailoring_xp,overall_xp) values($1,1000,0,0,0)',[p.characterId]);
  await q("insert into eq2_save_qa.assembly_materials values('COPPER_ORE'),('EQ2_GREENWOOD_PLANK')");
  const initial=await read();
  await assert.rejects(()=>reserveSaveAssemblyQA(db,catalogue,p,{...request,expectedRevision:1},1000,key),/insufficient_material/);
  assert.deepEqual(await read(),initial);
  await reserveSaveProcessing(db,p,{requestId:'planks',recipeId:'PROCESS_EQ2_GREENWOOD_PLANK',batches:3,expectedRevision:1},1000);
  await assert.rejects(()=>reserveSaveAssemblyQA(db,catalogue,p,{...request,expectedRevision:2},2000,key),/active_activity/);
  await settleSaveProcessing(db,p,'planks','claim',2,64000);
  const starts=await Promise.all(Array.from({length:16},()=>reserveSaveAssemblyQA(db,catalogue,p,request,65000,key)));
  assert.equal(starts.filter(x=>!x.replayed).length,1);
  const reserved=await read();assert.equal(reserved.save.revision,'4');assert.equal(reserved.wallet.gold,'864');
  assert.deepEqual(reserved.save.state.inventory.stacks,[]);assert.deepEqual(reserved.save.state.bank.stacks,[]);
  await assert.rejects(()=>reserveSaveProcessing(db,p,{requestId:'blocked',recipeId:'PROCESS_EQ2_GREENWOOD_PLANK',batches:1,expectedRevision:4},66000),/active_assembly/);
  await assert.rejects(()=>beginSaveGather(db,p,{activityId:'blocked-gather',nodeId:'GREENWOOD_TREE',expectedRevision:4},66000,key),/active_assembly/);
  await assert.rejects(()=>claimSaveAssemblyQA(db,p,'save-gear',4,124999,key),/job_not_finished/);
  assert.deepEqual(await read(),reserved);
  const claims=await Promise.all(Array.from({length:16},()=>claimSaveAssemblyQA(db,p,'save-gear',4,125000,key)));
  assert.equal(claims.filter(x=>!x.replayed).length,1);assert(claims.every(x=>JSON.stringify(x.result)===JSON.stringify(claims[0].result)));
  const end=await read();assert.equal(end.save.revision,'5');assert.equal(end.wallet.tailoring_xp,'200');assert.equal(end.wallet.woodcutting_xp,'63');
  assert.equal(claims[0].result.mayMint,false);assert.equal(claims[0].result.mayEquip,false);assert.deepEqual(end.save.state.account,state.account);
  assert.equal((await q("select count(*)::text as n from eq2_save_qa.assembly_jobs where status='completed'")).rows[0].n,'1');
  // Refill artificial fixture stock, then verify exact cancellation funding.
  const seeded=structuredClone(end.save.state);
  seeded.inventory.stacks=[{itemId:'COPPER_ORE',quantity:1},{itemId:'EQ2_GREENWOOD_PLANK',quantity:3}];
  seeded.bank.stacks=[{itemId:'COPPER_ORE',quantity:1}];
  await q('update eq2_save_qa.saves set state=$1::jsonb',[JSON.stringify(seeded)]);
  const beforeCancel=await read();
  await reserveSaveAssemblyQA(db,catalogue,p,{...request,requestId:'cancel-gear',expectedRevision:5},130000,key);
  const held=await read();
  const full=structuredClone(held.save.state);full.inventory.capacity=0;
  await q('update eq2_save_qa.saves set state=$1::jsonb',[JSON.stringify(full)]);
  const blocked=await read();
  await assert.rejects(()=>cancelSaveAssemblyQA(db,p,'cancel-gear',6,131000,key),/storage_full/);
  assert.deepEqual(await read(),blocked);
  await q('update eq2_save_qa.saves set state=$1::jsonb',[JSON.stringify(held.save.state)]);
  await assert.rejects(()=>cancelSaveAssemblyQA(db,p,'cancel-gear',6,190000,key),/claim_required/);
  const refunds=await Promise.all(Array.from({length:16},()=>cancelSaveAssemblyQA(db,p,'cancel-gear',6,150000,key)));
  assert.equal(refunds.filter(r=>!r.replayed).length,1);
  const refunded=await read();
  assert.equal(refunded.save.revision,'7');assert.deepEqual(refunded.wallet,beforeCancel.wallet);
  assert.deepEqual(refunded.save.state,beforeCancel.save.state);
  await assert.rejects(()=>claimSaveAssemblyQA(db,p,'cancel-gear',6,190000,key),/terminal_collision/);
  // One indivisible craft in the saved duration queue. Never repeat or
  // pad a duration; no user-supplied catalogue or private RNG on live routes.
  const {enqueueSaveActivity,advanceSaveQueue,editSaveQueue}=require(build+'equipment/equipment-crafting-v2-training-save-queue.js');
  const e={id:'queue-gear',kind:'assembly',targetId:request.recipeId,durationSeconds:60};
  await assert.rejects(()=>enqueueSaveActivity(db,p,{...e,durationSeconds:120},0,200000,catalogue),/invalid_assembly_duration/);
  await enqueueSaveActivity(db,p,e,0,200000,catalogue);
  const started=await advanceSaveQueue(db,p,'queue-start',1,200000,key,catalogue);
  assert.equal(started.receipt.state.active.entry.id,e.id);
  const runId=started.receipt.state.active.runId;
  await assert.rejects(()=>cancelSaveAssemblyQA(db,p,runId,8,210000,key),/queue_managed/);
  const cancelled=await editSaveQueue(db,p,'queue-cancel',2,{kind:'cancel-active',entryId:e.id},210000,key,catalogue);
  assert.deepEqual(cancelled.receipt.cancelled,[e.id]);
  assert.deepEqual((await read()).save.state,beforeCancel.save.state);
  await enqueueSaveActivity(db,p,{...e,id:'queue-gear-2'},3,220000,catalogue);
  const completed=await advanceSaveQueue(db,p,'queue-finish',4,280000,key,catalogue);
  assert.deepEqual(completed.receipt.completed,['queue-gear-2']);
  assert.equal(completed.receipt.state.active,null);
  assert.equal((await read()).wallet.tailoring_xp,'400');
  assert.equal((await q("select count(*)::text as n from eq2_save_qa.assembly_jobs where status='completed'")).rows[0].n,'2');
  console.log('PASS: cancellation rollback and 16 duplicate refunds, exact queue duration, manual claim exclusion, queue cancellation and completion');
  console.log('PASS: save-backed assembly spends processing output and split storage once, excludes parallel activity, preserves account data and returns disabled candidate');
 }finally{await db.close();}
}
run().then(saveBacked).catch(e=>{console.error(e);process.exitCode=1;});
