const assert=require('node:assert/strict');
const {readFileSync,mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const build='../.equipment-v2-foundation-build/backend/src/server/';
const {TRAINING_RECIPES,resolveFrostmarchSourceIdentity,FROSTMARCH_SOURCE_IDENTITIES,assertTrainingReleased}=require(build+'equipment/equipment-crafting-v2-training-catalogue.js');
const {reserveTrainingPilot,claimTrainingPilot}=require(build+'equipment/equipment-crafting-v2-training-sql.js');
const {professionTotalXpForLevelV2}=require(build+'progression/v2/character-progression.js');
const root=join(__dirname,'../..');
const read=p=>JSON.parse(readFileSync(join(root,p),'utf8'));
const plan=read('docs/2-0/tailoring-training-parity-review-v1.json');
const gathering=read('docs/2-0/gathering-v2-resource-families-review-v1.json');
const owner={accountId:'qa-account',characterId:'qa-hero'},other={accountId:'other-account',characterId:'other-hero'};
const dir=mkdtempSync(join(tmpdir(),'eq2-training-'));
async function run(){
 let db=new PGlite(dir);
 try{
  assert.throws(assertTrainingReleased,/not_released/);
  assert.equal(TRAINING_RECIPES.length,5);
  for(const [i,t] of plan.tiers.entries()){
   const r=TRAINING_RECIPES[i];
   assert.deepEqual([r.id,r.input,r.quantity,r.output,r.level,r.xp,r.seconds,r.baseGold],[t.recipeId,t.fibreId,t.inputQuantity,t.outputId,t.professionLevel,t.xp,t.seconds,t.baseGold]);
   assert.equal(r.gold,Math.ceil(r.baseGold*6/5));
  }
  for(const s of FROSTMARCH_SOURCE_IDENTITIES){
   const r=gathering.resources.find(r=>r.itemId===s.draftItemId);
   assert.equal(r.source.candidateNodeId,s.nodeId);assert.equal(r.skill,s.skill);
   assert.deepEqual(r.source.locationCandidate,{zoneId:s.zoneId,areaId:s.areaId,unlockLevel:s.level});
   assert.equal(resolveFrostmarchSourceIdentity(s.nodeId,s.skill,s.draftItemId),s.itemId);
   assert.equal(resolveFrostmarchSourceIdentity('wrong',s.skill,s.draftItemId),null);
  }
  await db.exec(readFileSync(join(__dirname,'fixtures/eq2-starter-materials/disposable-ledger.sql'),'utf8'));
  await db.exec("insert into eq2_starter_qa.accounts values ('qa-account',1000),('other-account',1000); insert into eq2_starter_qa.characters values ('qa-hero','qa-account'),('other-hero','other-account'),('alt-hero','qa-account'); insert into eq2_starter_qa.training_wallets values ('qa-hero',100000,0),('other-hero',100000,0),('alt-hero',100000,0);");
  const bal=async id=>Number((await db.query('select quantity::text from eq2_starter_qa.balances where character_id=$1 and material_id=$2',[owner.characterId,id])).rows[0]?.quantity??0);
  const wallet=async()=>{const r=(await db.query("select gold::text,tailoring_xp::text from eq2_starter_qa.training_wallets where character_id='qa-hero'")).rows[0];return {gold:Number(r.gold),xp:Number(r.tailoring_xp)};};
  const seed=async(id,q)=>db.query('insert into eq2_starter_qa.balances values($1,$2,$3) on conflict(character_id,material_id) do update set quantity=excluded.quantity',[owner.characterId,id,q]);
  const start=(r,batches,requestId,now=2000,p=owner)=>reserveTrainingPilot(db,p,{recipeId:r.id,batches,requestId},now);
  const claim=(key,now,p=owner)=>claimTrainingPilot(db,p,key,now);
  for(const s of FROSTMARCH_SOURCE_IDENTITIES)await assert.rejects(()=>seed(s.draftItemId,1),/foreign key/);
  const first=TRAINING_RECIPES[0],last=TRAINING_RECIPES[4];
  await seed(last.input,100);
  await assert.rejects(()=>start(last,1,'underlevel'),/profession_level/);
  await assert.rejects(()=>start(first,1,'no-fibre'),/insufficient_material/);
  await seed(first.input,20);
  await db.exec("update eq2_starter_qa.training_wallets set gold=0 where character_id='qa-hero'");
  await assert.rejects(()=>start(first,1,'no-gold'),/insufficient_gold/);assert.equal(await bal(first.input),20);
  await db.exec("update eq2_starter_qa.training_wallets set gold=100000 where character_id='qa-hero'");
  const reserved=await Promise.all(Array.from({length:16},()=>start(first,2,'first')));
  assert.equal(reserved.filter(x=>!x.replayed).length,1);const job=reserved[0].job;
  assert.equal(await bal(first.input),12);assert.deepEqual(await wallet(),{gold:100000-job.gold,xp:0});
  assert.equal(await bal(first.output),0);
  await assert.rejects(()=>start(first,1,'first'),/request_collision/);
  await assert.rejects(()=>start(first,1,'second'),/active_job/);
  await assert.rejects(()=>start(first,2,'first',2000,{...owner,characterId:'alt-hero'}),/request_collision/);
  await assert.rejects(()=>claim('first',job.finishesAtMs-1),/not_ready/);
  await assert.rejects(()=>claim('first',job.finishesAtMs,other),/unknown_job/);
  await seed(first.output,'9007199254740991');
  await assert.rejects(()=>claim('first',job.finishesAtMs),/output_overflow/);
  assert.equal((await wallet()).xp,0);await seed(first.output,0);
  await db.exec("update eq2_starter_qa.training_wallets set tailoring_xp=9007199254740991 where character_id='qa-hero'");
  await assert.rejects(()=>claim('first',job.finishesAtMs),/xp_overflow/);
  assert.equal(await bal(first.output),0);
  await db.exec("update eq2_starter_qa.training_wallets set tailoring_xp=0 where character_id='qa-hero'");
  const claimed=await Promise.all(Array.from({length:16},()=>claim('first',job.finishesAtMs)));
  assert.equal(claimed.filter(x=>!x.replayed).length,1);assert.equal(await bal(first.output),2);
  assert.equal((await wallet()).xp,job.xp);
  await db.close();db=new PGlite(dir);
  assert.equal((await claim('first',job.finishesAtMs)).replayed,true);assert.equal(await bal(first.output),2);
  for(const r of TRAINING_RECIPES.slice(1)){
   const xp=professionTotalXpForLevelV2(r.level);
   await db.query("update eq2_starter_qa.training_wallets set tailoring_xp=$1 where character_id='qa-hero'",[xp]);
   await seed(r.input,r.quantity);
   const before=await wallet(),v=await start(r,1,'tier:'+r.level,1000000);
   await claim('tier:'+r.level,v.job.finishesAtMs);
   assert.equal(await bal(r.input),0);assert.equal(await bal(r.output),1);
   assert.deepEqual(await wallet(),{gold:before.gold-r.gold,xp:before.xp+r.xp});
  }
  console.log('PASS: five canonical training recipes, Frostmarch source identity, 16 retries, atomic reservation and XP/output claim, ownership and restart');
 }finally{await db.close();rmSync(dir,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
