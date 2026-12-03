const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const {reserveSaveProcessing,settleSaveProcessing,beginSaveGather,claimSaveGather}=require('../.equipment-v2-foundation-build/backend/src/server/equipment/equipment-crafting-v2-training-save-sql.js');
const {processingRecipe}=require('../.equipment-v2-foundation-build/backend/src/server/equipment/equipment-crafting-v2-training-catalogue.js');
async function main(){
 const db=new PGlite();await db.waitReady;
 const p={accountId:'component-account',characterId:'component-hero'},key='component-fixture-service-key';
 const state={character:{id:p.characterId,gold:1000},inventory:{capacity:12,stacks:[{itemId:'WISP_DUST',quantity:1}]},bank:{capacity:12,stacks:[{itemId:'WISP_DUST',quantity:3},{itemId:'GREENWOOD_LOG',quantity:2}]},overflow:{stacks:[]},activity:null,account:{entitlements:{vip:true},premiumCurrencyBalance:42},otherCharacters:[]};
 const q=(s,a=[])=>db.query(s,a);
 const read=async()=>({save:(await q('select state,revision::text from eq2_save_qa.saves')).rows[0],wallet:(await q('select gold::text,smithing_xp::text,tailoring_xp::text,woodcutting_xp::text,alchemy_xp::text,overall_xp::text from eq2_save_qa.wallets')).rows[0]});
 const start=(id,recipeId,batches,expectedRevision,now)=>reserveSaveProcessing(db,p,{requestId:id,recipeId,batches,expectedRevision},now);
 try{
  await db.exec(readFileSync(join(__dirname,'fixtures/eq2-save-processing/disposable-ledger.sql'),'utf8'));
  await q('insert into eq2_save_qa.accounts(id) values($1)',[p.accountId]);
  await q('insert into eq2_save_qa.characters values($1,$2)',[p.characterId,p.accountId]);
  await q('insert into eq2_save_qa.saves values($1,$2,1,$3::jsonb)',[p.accountId,p.characterId,JSON.stringify(state)]);
  await q('insert into eq2_save_qa.wallets(character_id,gold,smithing_xp,tailoring_xp,overall_xp,woodcutting_xp,alchemy_xp) values($1,1000,7,9,11,0,0)',[p.characterId]);
  const node='GREENWOOD_TREE',plank='PROCESS_EQ2_GREENWOOD_PLANK',polish='PROCESS_EQ2_WISP_POLISH';
  await q('insert into eq2_save_qa.gather_access values($1,$2,true)',[p.characterId,node]);
  await beginSaveGather(db,p,{activityId:'wood-run',nodeId:node,expectedRevision:1},1000,key);
  const gathered=await claimSaveGather(db,p,'wood-run',2,0,true,57000,key);
  assert.equal(gathered.receipt.result.actions,4);
  const before=await read(),wood=Number(before.wallet.woodcutting_xp);
  assert.equal(wood,gathered.receipt.result.professionXp);
  const r=await start('plank',plank,1,3,58000);
  assert.equal(r.job.profession,'woodcutting');
  await settleSaveProcessing(db,p,'plank','claim',4,79000);
  const after=await read();
  assert.equal(Number(after.wallet.woodcutting_xp),wood+processingRecipe(plank).xp);
  assert.equal(after.wallet.alchemy_xp,'0');assert.equal(after.wallet.smithing_xp,'7');assert.equal(after.wallet.tailoring_xp,'9');
  assert.equal(after.save.state.inventory.stacks.find(x=>x.itemId==='EQ2_GREENWOOD_PLANK').quantity,1);
  const a=await start('polish',polish,2,5,80000);
  assert.equal(a.job.profession,'alchemy');assert.equal(a.job.goldPerBatch,24);
  const claims=await Promise.all(Array.from({length:16},()=>settleSaveProcessing(db,p,'polish','cancel',6,116000)));
  assert.equal(claims.filter(x=>!x.replayed).length,1);
  assert.equal(claims[0].terminal.completed,1);assert.equal(claims[0].terminal.refunded,1);
  const end=await read();
  assert.equal(end.wallet.alchemy_xp,'36');assert.equal(end.wallet.woodcutting_xp,after.wallet.woodcutting_xp);
  assert.equal(end.wallet.gold,String(1000-12-24));assert.equal(end.save.state.character.gold,964);
  assert.equal(end.save.state.inventory.stacks.find(x=>x.itemId==='EQ2_WISP_POLISH').quantity,1);
  assert.equal(end.save.state.bank.stacks.find(x=>x.itemId==='WISP_DUST').quantity,2);
  assert.deepEqual(end.save.state.account,state.account);
  assert.equal(Number(end.wallet.overall_xp),Number(after.wallet.overall_xp)+claims[0].terminal.overallXp);
  console.log('PASS: shared Woodcutting gathering and processing XP, Alchemy cancellation/refund, 16 retries and unrelated save preservation');
 }finally{await db.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
