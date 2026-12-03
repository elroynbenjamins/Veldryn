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
// Artificial source stock only: the regional recipes consume the same saved
// Inventory/Bank as Asterfall. No live acquisition or reward authority implied.
async function regional(){
 const db=new PGlite();await db.waitReady;
 const p={accountId:'regional-account',characterId:'regional-hero'};
 const {professionTotalXpForLevelV2}=require('../.equipment-v2-foundation-build/backend/src/server/progression/v2/character-progression.js');
 const xp=professionTotalXpForLevelV2(60);
 const state={character:{id:p.characterId,gold:5000},inventory:{capacity:20,stacks:[{itemId:'DUNEWOOD',quantity:4},{itemId:'WINTERMINT',quantity:2},{itemId:'WHITEPINE_LOG',quantity:1}]},bank:{capacity:20,stacks:[{itemId:'EQ2_SUNSCAR_SCALE',quantity:2},{itemId:'SUNSTONE_INGOT',quantity:2},{itemId:'FROSTIRON_INGOT',quantity:2},{itemId:'EQ2_FROSTSALT',quantity:1}]},overflow:{stacks:[]},activity:null,account:{entitlements:{vip:true},premiumCurrencyBalance:42},otherCharacters:[]};
 const q=(s,a=[])=>db.query(s,a);
 const read=async()=>({save:(await q('select state,revision::text from eq2_save_qa.saves')).rows[0],wallet:(await q('select gold::text,smithing_xp::text,tailoring_xp::text,woodcutting_xp::text,alchemy_xp::text,overall_xp::text from eq2_save_qa.wallets')).rows[0]});
 let revision=1,now=1000,gold=5000;
 const earned={woodcutting:0,smithing:0,tailoring:0,alchemy:0};let overall=0;
 const count=(s,store,id)=>s.save.state[store].stacks.filter(x=>x.itemId===id&&x.instanceId===undefined).reduce((n,x)=>n+x.quantity,0);
 const run=async(id,recipeId,retries=1)=>{
  const recipe=processingRecipe(recipeId);assert.ok(recipe);
  const started=await reserveSaveProcessing(db,p,{requestId:id,recipeId,batches:1,expectedRevision:revision},now);
  assert.equal(started.job.profession,recipe.profession);revision++;
  const reserved=await read();assert.equal(reserved.save.revision,String(revision));
  gold-=recipe.gold;assert.equal(reserved.wallet.gold,String(gold));
  now+=recipe.seconds*1000;
  const settled=await Promise.all(Array.from({length:retries},()=>settleSaveProcessing(db,p,id,'claim',revision,now)));
  assert.equal(settled.filter(x=>!x.replayed).length,1);revision++;now++;
  earned[recipe.profession]+=recipe.xp;overall+=settled[0].terminal.overallXp;
  const end=await read();assert.equal(end.save.revision,String(revision));assert.equal(count(end,'inventory',recipe.output),1);
  assert.equal(end.wallet.gold,String(gold));assert.equal(end.save.state.character.gold,gold);
  for(const [profession,amount] of Object.entries(earned))assert.equal(end.wallet[profession+'_xp'],String(xp+amount));
  assert.equal(end.wallet.overall_xp,String(overall));assert.deepEqual(end.save.state.account,state.account);
  return end;
 };
 try{
  await db.exec(readFileSync(join(__dirname,'fixtures/eq2-save-processing/disposable-ledger.sql'),'utf8'));
  await q('insert into eq2_save_qa.accounts(id) values($1)',[p.accountId]);
  await q('insert into eq2_save_qa.characters values($1,$2)',[p.characterId,p.accountId]);
  await q('insert into eq2_save_qa.saves values($1,$2,1,$3::jsonb)',[p.accountId,p.characterId,JSON.stringify(state)]);
  await q('insert into eq2_save_qa.wallets(character_id,gold,smithing_xp,tailoring_xp,overall_xp,woodcutting_xp,alchemy_xp) values($1,5000,$2,$2,0,$2,$2)',[p.characterId,xp]);
  const before=await read();
  await assert.rejects(()=>reserveSaveProcessing(db,p,{requestId:'missing-plank',recipeId:'PROCESS_EQ2_SHELL_LAMINATE',batches:1,expectedRevision:revision},now),/insufficient_material/);
  assert.deepEqual(await read(),before);
  await run('dunewood','PROCESS_EQ2_TREATED_DUNEWOOD');
  const sunscar=await run('laminate','PROCESS_EQ2_SHELL_LAMINATE');
  assert.equal(count(sunscar,'inventory','EQ2_TREATED_DUNEWOOD'),0);
  assert.equal(count(sunscar,'bank','EQ2_SUNSCAR_SCALE'),0);assert.equal(count(sunscar,'bank','SUNSTONE_INGOT'),0);
  await run('oil','PROCESS_EQ2_WINTER_OIL');
  const frost=await run('plate','PROCESS_EQ2_SALT_TEMPERED_PLATE',16);
  assert.equal(count(frost,'inventory','EQ2_WINTER_OIL'),0);
  assert.equal(count(frost,'bank','FROSTIRON_INGOT'),0);assert.equal(count(frost,'bank','EQ2_FROSTSALT'),0);
  assert.deepEqual(frost.save.state.overflow,state.overflow);assert.deepEqual(frost.save.state.otherCharacters,state.otherCharacters);
  console.log('PASS: regional saved stock chains, exact profession credit, cross-storage funding, insufficient-stock rollback and 16 duplicate claims');
 }finally{await db.close();}
}
main().then(regional).catch(e=>{console.error(e);process.exitCode=1;});
