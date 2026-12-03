const assert=require('node:assert/strict');
const {readFileSync,mkdtempSync,rmSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {PGlite}=require('@electric-sql/pglite');
const {reserveSaveProcessing,settleSaveProcessing,SAVE_PROCESSING_RELEASED}=require('../.equipment-v2-foundation-build/backend/src/server/equipment/equipment-crafting-v2-training-save-sql.js');
const {professionTotalXpForLevelV2}=require('../.equipment-v2-foundation-build/backend/src/server/progression/v2/character-progression.js');
const dir=mkdtempSync(join(tmpdir(),'eq2-save-processing-'));
const p={accountId:'account',characterId:'hero'},recipeId='SMELT_EQ2_GLASSBOUND_ALLOY_BAR',skill=professionTotalXpForLevelV2(34);
const state={character:{id:'hero',gold:1000,equipment:{weapon:'copy-01'}},inventory:{capacity:4,stacks:[{itemId:'SUNSTONE_ORE',quantity:1},{itemId:'EQ2_GLASSBOUND_DUST',quantity:4},{itemId:'SUNSTONE_ORE',quantity:1,instanceId:'physical-copy'}]},bank:{capacity:4,gold:9999,stacks:[{itemId:'SUNSTONE_ORE',quantity:5},{itemId:'EQ2_GLASSBOUND_DUST',quantity:3}]},overflow:{stacks:[{itemId:'EQ2_GLASSBOUND_DUST',quantity:500}]},activity:null,otherCharacters:[{character:{id:'alt',gold:33},inventory:{stacks:[]}}],account:{premiumCurrencyBalance:120,entitlements:{vip:true},craftedGearInstances:[{id:'copy-01',quality:0}],equipmentCraftingQueue:[{id:'old-forge-job'}]},unknownField:{keep:true}};
async function main(){
 let db=new PGlite(dir);
 const sql=(q,a)=>db.query(q,a),read=async()=>({save:(await sql("select state,revision::text from eq2_save_qa.saves where account_id='account'")).rows[0],wallet:(await sql("select gold::text,smithing_xp::text,tailoring_xp::text,overall_xp::text from eq2_save_qa.wallets where character_id='hero'")).rows[0]});
 const start=(id='job-one',revision=7,batches=2,now=1000)=>reserveSaveProcessing(db,p,{requestId:id,recipeId,batches,expectedRevision:revision},now);
 const settle=(kind='cancel',revision=8,now=129000,id='job-one')=>settleSaveProcessing(db,p,id,kind,revision,now);
 try{
  assert.equal(SAVE_PROCESSING_RELEASED,false);
  await db.exec(readFileSync(join(__dirname,'fixtures/eq2-save-processing/disposable-ledger.sql'),'utf8'));
  await db.exec("insert into eq2_save_qa.accounts values('account'),('foreign');insert into eq2_save_qa.characters values('hero','account'),('alt','account'),('other','foreign')");
  await sql("insert into eq2_save_qa.saves values('account','hero',7,$1::jsonb)",[JSON.stringify(state)]);
  await sql("insert into eq2_save_qa.wallets values('hero',1000,$1,20,30)",[skill]);
  const original=await read();
  await assert.rejects(()=>start('stale',6),/stale_revision/);
  await assert.rejects(()=>start('unaffordable',7,3),/insufficient_material/);
  await assert.rejects(()=>reserveSaveProcessing(db,{accountId:'foreign',characterId:'hero'},{requestId:'foreign',recipeId,batches:1,expectedRevision:7},1000),/foreign_character/);
  assert.deepEqual(await read(),original);
  // A failure after save and wallet updates must roll them both back.
  await db.exec("create function eq2_save_qa.reject_job() returns trigger language plpgsql as $$begin raise exception 'fixture job failure'; end$$;create trigger reject_job before insert on eq2_save_qa.jobs for each row execute function eq2_save_qa.reject_job()");
  await assert.rejects(()=>start(),/fixture job failure/);assert.deepEqual(await read(),original);
  await db.exec('drop trigger reject_job on eq2_save_qa.jobs;drop function eq2_save_qa.reject_job()');
  const starts=await Promise.all(Array.from({length:16},()=>start()));
  assert.equal(starts.filter(x=>!x.replayed).length,1);
  const reserved=await read();
  assert.equal(reserved.save.revision,'8');assert.equal(reserved.wallet.gold,'520');
  assert.deepEqual(reserved.save.state.inventory.stacks,[{itemId:'SUNSTONE_ORE',quantity:1,instanceId:'physical-copy'}]);
  assert.deepEqual(reserved.save.state.bank.stacks,[{itemId:'SUNSTONE_ORE',quantity:2},{itemId:'EQ2_GLASSBOUND_DUST',quantity:1}]);
  for(const key of ['overflow','otherCharacters','account','unknownField','activity'])assert.deepEqual(reserved.save.state[key],state[key]);
  assert.equal(reserved.save.state.bank.gold,9999);
  await assert.rejects(()=>start('another',8,1),/active_job/);
  await assert.rejects(()=>start('job-one',7,1),/request_collision/);
  await assert.rejects(()=>settle('claim',8,129000),/not_ready/);
  await assert.rejects(()=>settle('cancel',7),/stale_revision/);
  // Full inventory at cancellation: no material, gold, receipt or XP change.
  const full=structuredClone(reserved.save.state);full.inventory.capacity=1;
  await sql("update eq2_save_qa.saves set state=$1::jsonb where account_id='account'",[JSON.stringify(full)]);
  const blocked=await read();await assert.rejects(()=>settle(),/storage_full/);assert.deepEqual(await read(),blocked);
  await sql("update eq2_save_qa.saves set state=$1::jsonb where account_id='account'",[JSON.stringify(reserved.save.state)]);
  const stops=await Promise.all(Array.from({length:16},()=>settle()));
  assert.equal(stops.filter(x=>!x.replayed).length,1);
  const end=await read();assert.equal(end.save.revision,'9');assert.equal(end.wallet.gold,'760');assert.equal(end.wallet.smithing_xp,String(skill+370));assert.equal(end.wallet.tailoring_xp,'20');
  assert.deepEqual(end.save.state.inventory.stacks,[{itemId:'SUNSTONE_ORE',quantity:1,instanceId:'physical-copy'},{itemId:'EQ2_GLASSBOUND_DUST',quantity:1},{itemId:'EQ2_GLASSBOUND_ALLOY_BAR',quantity:1}]);
  assert.deepEqual(end.save.state.bank.stacks,[{itemId:'SUNSTONE_ORE',quantity:4},{itemId:'EQ2_GLASSBOUND_DUST',quantity:3}]);
  assert.equal(stops[0].terminal.completed,1);assert.equal(stops[0].terminal.refunded,1);
  await assert.rejects(()=>settle('claim',8,257000),/terminal_collision/);
  await db.close();db=new PGlite(dir);
  assert.equal((await settle()).replayed,true);assert.deepEqual(await read(),end);
  // A new one-batch reservation can be claimed exactly once at finish.
  const second=await start('job-two',9,1,130000);
  assert.equal(second.job.outputPerBatch,1);
  const claims=await Promise.all(Array.from({length:16},()=>settle('claim',10,258000,'job-two')));
  assert.equal(claims.filter(x=>!x.replayed).length,1);
  const claimed=await read();
  assert.equal(claimed.save.revision,'11');assert.equal(claimed.wallet.gold,'520');
  assert.equal(claimed.wallet.smithing_xp,String(skill+740));assert.equal(claimed.wallet.tailoring_xp,'20');
  assert.equal(claimed.save.state.inventory.stacks.find(x=>x.itemId==='EQ2_GLASSBOUND_ALLOY_BAR').quantity,2);
  assert.deepEqual(claimed.save.state.account,state.account);
  console.log('PASS: save-backed exact reservation, Gold mirror, multi-input refund, physical copy preservation, rollback and durable replay');
 }finally{await db.close();rmSync(dir,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
