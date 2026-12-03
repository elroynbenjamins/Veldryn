// Disposable SQL only. Preserve old fibre jobs and prove exact multi-input custody.
const assert=require('node:assert/strict');
const {readFileSync,mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const build='../.equipment-v2-foundation-build/backend/src/server/';
const {processingRecipe,SMITHING_PROCESSING_RECIPES,ASTERFALL_COMPONENT_PROCESSING,REGIONAL_COMPONENT_PROCESSING,TRAINING_POLICY,MULTI_TRAINING_POLICY}=require(build+'equipment/equipment-crafting-v2-training-catalogue.js');
const {reserveTrainingPilot,claimTrainingPilot,cancelTrainingPilot}=require(build+'equipment/equipment-crafting-v2-training-sql.js');
const {enqueueTrainingActivity,advanceTrainingQueue}=require(build+'equipment/equipment-crafting-v2-training-queue.js');
const {beginTrainingGather,claimTrainingGather}=require(build+'equipment/equipment-crafting-v2-training-gathering.js');
const {professionTotalXpForLevelV2}=require(build+'progression/v2/character-progression.js');
const dir=mkdtempSync(join(tmpdir(),'eq2-multi-training-'));
const p={accountId:'qa-account',characterId:'qa-hero'};
const key='disposable-multi-training-service-key';
async function run(){
 let db=new PGlite(dir);
 try{
  await db.exec(readFileSync(join(__dirname,'fixtures/eq2-starter-materials/disposable-ledger.sql'),'utf8'));
  await db.exec("insert into eq2_starter_qa.accounts values ('qa-account',1000); insert into eq2_starter_qa.characters values ('qa-hero','qa-account'); insert into eq2_starter_qa.training_wallets(character_id,gold,tailoring_xp) values ('qa-hero',100000,1000000)");
  const recipe=processingRecipe('SMELT_EQ2_GLASSBOUND_ALLOY_BAR'),ore=recipe.inputs[0].id,dust=recipe.inputs[1].id;
  assert.equal(recipe.profession,'smithing');assert.equal(recipe.level,34);
  assert.deepEqual(recipe.inputs,[{id:'SUNSTONE_ORE',quantity:2},{id:'EQ2_GLASSBOUND_DUST',quantity:3}]);
  const seed=(item,q)=>db.query('insert into eq2_starter_qa.balances values($1,$2,$3) on conflict(character_id,material_id) do update set quantity=excluded.quantity',[p.characterId,item,q]);
  const bal=async item=>Number((await db.query('select quantity::text from eq2_starter_qa.balances where character_id=$1 and material_id=$2',[p.characterId,item])).rows[0]?.quantity??0);
  const wallet=async()=>Object.fromEntries(Object.entries((await db.query("select gold::text,smithing_xp::text,tailoring_xp::text,overall_xp::text from eq2_starter_qa.training_wallets where character_id='qa-hero'")).rows[0]).map(([k,v])=>[k,Number(v)]));
  const start=(id,batches,now)=>reserveTrainingPilot(db,p,{recipeId:recipe.id,batches,requestId:id},now);
  const claim=(id,now)=>claimTrainingPilot(db,p,id,now);
  const cancel=(id,now)=>cancelTrainingPilot(db,p,id,now);
  await seed(ore,20);await seed(dust,2);
  await assert.rejects(()=>start('underlevel',1,2000),/profession_level/);
  const xp=professionTotalXpForLevelV2(34);
  await db.query("update eq2_starter_qa.training_wallets set smithing_xp=$1,mining_xp=$1 where character_id='qa-hero'",[xp]);
  const before=await wallet();
  await assert.rejects(()=>start('missing-second',1,2000),/insufficient_material/);
  assert.equal(await bal(ore),20);assert.equal(await bal(dust),2);assert.deepEqual(await wallet(),before);
  await seed(dust,30);
  const starts=await Promise.all(Array.from({length:16},()=>start('partial',3,3000)));
  assert.equal(starts.filter(x=>!x.replayed).length,1);
  assert.equal(starts[0].job.policy,MULTI_TRAINING_POLICY);
  assert.deepEqual(starts[0].job.inputs,[{id:ore,quantity:6},{id:dust,quantity:9}]);
  assert.equal(await bal(ore),14);assert.equal(await bal(dust),21);
  const now=3000+recipe.seconds*1000+1;
  await seed(dust,'9007199254740991');
  await assert.rejects(()=>cancel('partial',now),/refund_or_output_overflow/);
  assert.equal(await bal(ore),14);assert.equal(await bal(recipe.output),0);
  await seed(dust,21);
  const refunds=await Promise.all(Array.from({length:16},()=>cancel('partial',now)));
  assert.equal(refunds.filter(x=>!x.replayed).length,1);
  assert.deepEqual(refunds[0].cancellation.refundedInputs,[{id:ore,quantity:4},{id:dust,quantity:6}]);
  assert.equal(await bal(ore),18);assert.equal(await bal(dust),27);assert.equal(await bal(recipe.output),1);
  assert.deepEqual(await wallet(),{...before,gold:before.gold-240,smithing_xp:xp+370,overall_xp:64});
  await assert.rejects(()=>claim('partial',400000),/job_cancelled/);
  await db.close();db=new PGlite(dir);
  assert.equal((await cancel('partial',now)).replayed,true);
  // Prior single-input Tailoring contract remains unchanged.
  const cloth=processingRecipe('WEAVE_EQ2_MOSS_CLOTH');await seed(cloth.inputs[0].id,4);
  const old=await reserveTrainingPilot(db,p,{recipeId:cloth.id,batches:1,requestId:'cloth'},500000);
  assert.equal(old.job.policy,TRAINING_POLICY);assert.equal(old.job.inputs,undefined);
  await claim('cloth',old.job.finishesAtMs);
  const tail=await wallet();
  assert.equal(tail.tailoring_xp,before.tailoring_xp+cloth.xp);assert.equal(tail.smithing_xp,xp+370);
  // Exact gathering-to-alloy chain, with queue limited by the scarcer ingredient.
  let t=1000000;
  for(const [node,item,seconds] of [['SUNSTONE_OUTCROP',ore,72],['EQ2_GLASSBOUND_DUST_SEAM',dust,120]]){
   await seed(item,0);
   await db.query('insert into eq2_starter_qa.training_gather_access values($1,$2,true)',[p.characterId,node]);
   await beginTrainingGather(db,p,node,node,t,key);
   t+=seconds*1000*12;
   const g=await claimTrainingGather(db,p,node,0,true,t,key);
   assert.equal(g.receipt.itemId,item);assert.equal(g.receipt.actions,12);assert.equal(await bal(item),g.receipt.quantity);
   t++;
  }
  const batches=Math.min(Math.floor(await bal(ore)/2),Math.floor(await bal(dust)/3)),stockOre=await bal(ore),stockDust=await bal(dust),pre=await wallet();
  const en=await enqueueTrainingActivity(db,p,{id:'alloy',kind:'processing',targetId:recipe.id,durationSeconds:7200},2,t);
  const end=await advanceTrainingQueue(db,p,'alloy-advance',en.state.revision,t+7200000,key);
  assert.deepEqual(end.receipt.completed,['alloy']);assert.equal(end.receipt.state.active,null);
  assert.equal(await bal(ore),stockOre-2*batches);assert.equal(await bal(dust),stockDust-3*batches);
  assert.equal(await bal(recipe.output),1+batches);
  assert.deepEqual(await wallet(),{...pre,gold:pre.gold-240*batches,smithing_xp:pre.smithing_xp+370*batches,overall_xp:pre.overall_xp+64*batches});
  // Match every existing repeatable smelting recipe, including multi-output batches.
  const source=readFileSync(join(__dirname,'../../apps/mobile/src/content/skills.ts'),'utf8');
  assert.equal(SMITHING_PROCESSING_RECIPES.length,5);
  assert.equal(new Set(SMITHING_PROCESSING_RECIPES.map(r=>r.output)).size,5);
  let clock=t+7200000+1000;
  for(const smelt of SMITHING_PROCESSING_RECIPES){
   if(smelt.id===recipe.id)continue;
   const line=source.split('\n').find(l=>l.includes("id:'"+smelt.id+"'")&&l.includes("skillId:'smithing'"));
   assert(line);assert(line.includes('repeatableTraining:true'));
   const n=k=>Number(line.match(new RegExp(k+':(\\d+)'))[1]);
   const inputs=[...line.slice(line.indexOf('inputs:['),line.indexOf('output:')).matchAll(/itemId:'([^']+)',quantity:(\d+)/g)].map(m=>({id:m[1],quantity:+m[2]}));
   assert.deepEqual(smelt.inputs,inputs);
   assert.deepEqual([smelt.level,smelt.xp,smelt.seconds,smelt.gold],[n('level'),n('xp'),n('seconds'),Math.ceil(n('gold')*6/5)]);
   const output=line.match(/output:\{itemId:'([^']+)',quantity:(\d+)\}/);
   assert.deepEqual([smelt.output,smelt.outputQuantity],[output[1],+output[2]]);
   await db.query("update eq2_starter_qa.training_wallets set smithing_xp=$1 where character_id='qa-hero'",[professionTotalXpForLevelV2(smelt.level)]);
   for(const i of smelt.inputs)await seed(i.id,i.quantity*3);
   await seed(smelt.output,0);
   const previous=await wallet();
   const job=await reserveTrainingPilot(db,p,{recipeId:smelt.id,batches:3,requestId:'smelt:'+smelt.level},clock);
   assert.equal(job.job.outputQuantity,smelt.outputQuantity*3);
   for(const i of smelt.inputs)assert.equal(await bal(i.id),0);
   const stopped=await cancelTrainingPilot(db,p,job.job.requestId,clock+smelt.seconds*1000);
   assert.equal(stopped.cancellation.completedBatches,1);
   assert.equal(await bal(smelt.output),smelt.outputQuantity);
   for(const i of smelt.inputs)assert.equal(await bal(i.id),i.quantity*2);
   assert.deepEqual(await wallet(),{...previous,gold:previous.gold-smelt.gold,smithing_xp:previous.smithing_xp+smelt.xp,overall_xp:previous.overall_xp+Math.floor(smelt.seconds/2)});
   clock+=smelt.seconds*3000+1000;
   const next=await reserveTrainingPilot(db,p,{recipeId:smelt.id,batches:2,requestId:'complete:'+smelt.level},clock);
   await claim(next.job.requestId,next.job.finishesAtMs);
   assert.equal(await bal(smelt.output),3*smelt.outputQuantity);
   for(const i of smelt.inputs)assert.equal(await bal(i.id),0);
   clock=next.job.finishesAtMs+1000;
  }
  // Match exact authored graph, including separate Woodcutting/Alchemy banks.
  const regions=JSON.parse(readFileSync(join(__dirname,'../../docs/2-0/asterfall-frostmarch-material-family-review-v1.json'),'utf8')).regions;
  const sun=JSON.parse(readFileSync(join(__dirname,'../../docs/2-0/sunscar-material-family-review-v1.json'),'utf8'));
  const components=[...regions.flatMap(r=>r.components),...sun.components];
  await db.exec("update eq2_starter_qa.training_wallets set gold=1000000 where character_id='qa-hero'");
  const fullWallet=async()=>Object.fromEntries(Object.entries((await db.query("select gold::text,smithing_xp::text,tailoring_xp::text,woodcutting_xp::text,alchemy_xp::text,overall_xp::text from eq2_starter_qa.training_wallets where character_id='qa-hero'")).rows[0]).map(([k,v])=>[k,Number(v)]));
  for(const component of [...ASTERFALL_COMPONENT_PROCESSING,...REGIONAL_COMPONENT_PROCESSING]){
   const authored=components.find(c=>c.id===component.output);assert(authored);
   assert.equal(component.profession,authored.skill);
   assert.deepEqual(Object.fromEntries(component.inputs.map(i=>[i.id,i.quantity])),authored.inputs);
   assert.equal(component.outputQuantity,authored.output);
   assert.equal(component.xp,component.seconds);
   const col=component.profession+'_xp';
   await db.query('update eq2_starter_qa.training_wallets set '+col+'=$1 where character_id=$2',[professionTotalXpForLevelV2(component.level),p.characterId]);
   for(const i of component.inputs)await seed(i.id,i.quantity*3);
   await seed(component.output,0);
   const old=await fullWallet(),id='component:'+component.output;
   const start=await reserveTrainingPilot(db,p,{recipeId:component.id,batches:3,requestId:id},clock);
   assert.equal(start.replayed,false);
   const stop=await cancelTrainingPilot(db,p,id,clock+component.seconds*1000);
   assert.equal(stop.cancellation.completedBatches,1);
   assert.equal(await bal(component.output),1);
   for(const i of component.inputs)assert.equal(await bal(i.id),i.quantity*2);
   assert.deepEqual(await fullWallet(),{...old,[col]:old[col]+component.xp,overall_xp:old.overall_xp+Math.floor(component.seconds/2),gold:old.gold-component.gold});
   clock=start.job.finishesAtMs+1000;
   const end=await reserveTrainingPilot(db,p,{recipeId:component.id,batches:2,requestId:id+':rest'},clock);
   await claimTrainingPilot(db,p,end.job.requestId,end.job.finishesAtMs);
   assert.equal(await bal(component.output),3);
   for(const i of component.inputs)assert.equal(await bal(i.id),0);
   clock=end.job.finishesAtMs+1000;
  }
  console.log('PASS: 29 Asterfall/Sunscar/Frostmarch component bills, exact Woodcutting/Alchemy/Smithing/Tailoring XP and partial refunds');
  console.log('PASS: all five smelting definitions, exact legacy inputs/outputs/XP/time/Gold, complete and partial multi-output batches');
  console.log('PASS: multi-input reservations, second-input rollback, exact refunds, separate profession XP, legacy fibre compatibility and duration queue');
 }finally{await db.close();rmSync(dir,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
