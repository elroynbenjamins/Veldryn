const assert=require('node:assert/strict');
const {readFileSync,mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const build='../.equipment-v2-foundation-build/backend/src/server/';
const {TRAINING_RECIPES,resolveFrostmarchSourceIdentity,FROSTMARCH_SOURCE_IDENTITIES,assertTrainingReleased}=require(build+'equipment/equipment-crafting-v2-training-catalogue.js');
const {reserveTrainingPilot,claimTrainingPilot,cancelTrainingPilot}=require(build+'equipment/equipment-crafting-v2-training-sql.js');
const {TRAINING_GATHER_SOURCES,REGIONAL_GATHER_SOURCES,beginTrainingGather,claimTrainingGather}=require(build+'equipment/equipment-crafting-v2-training-gathering.js');
const {resolveTrainingToolBonuses,gatheringActionXp}=require(build+'equipment/equipment-crafting-v2-training-progression.js');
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
  await db.exec("insert into eq2_starter_qa.accounts values ('qa-account',1000),('other-account',1000); insert into eq2_starter_qa.characters values ('qa-hero','qa-account'),('other-hero','other-account'),('alt-hero','qa-account'); insert into eq2_starter_qa.training_wallets(character_id,gold,tailoring_xp) values ('qa-hero',100000,0),('other-hero',100000,0),('alt-hero',100000,0);");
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
  // Cancellation settles whole batches and refunds exactly the uncompleted terms.
  await seed(first.input,20);await seed(first.output,0);
  const old=await wallet(),partial=await start(first,3,'partial',2000000);
  const end=partial.job.startedAtMs+first.seconds*1000+100;
  const cancelled=await Promise.all(Array.from({length:16},()=>cancelTrainingPilot(db,owner,'partial',end)));
  assert.equal(cancelled.filter(x=>!x.replayed).length,1);
  assert.deepEqual(cancelled[0].cancellation,{completedBatches:1,refundedBatches:2,refundedInput:8,refundedGold:2*first.gold,awardedOutput:1,awardedXp:first.xp,awardedOverallXp:Math.floor(first.seconds/2),cancelledAtMs:end});
  assert.equal(await bal(first.input),16);assert.equal(await bal(first.output),1);
  assert.deepEqual(await wallet(),{gold:old.gold-first.gold,xp:old.xp+first.xp});
  await assert.rejects(()=>claim('partial',partial.job.finishesAtMs),/job_cancelled/);
  const empty=await start(first,1,'empty',3000000),beforeEmpty=await wallet();
  await db.query("update eq2_starter_qa.training_wallets set gold=9007199254740991 where character_id='qa-hero'");
  const reservedStock=await bal(first.input);
  await assert.rejects(()=>cancelTrainingPilot(db,owner,'empty',3000001),/wallet_overflow/);
  assert.equal(await bal(first.input),reservedStock,'Refund rolled back after wallet overflow');
  await db.query("update eq2_starter_qa.training_wallets set gold=$1 where character_id='qa-hero'",[beforeEmpty.gold]);
  await cancelTrainingPilot(db,owner,'empty',3000001);
  assert.equal(await bal(first.input),16);assert.equal(await bal(first.output),1);
  const finish=await start(first,1,'finish',4000000);
  await assert.rejects(()=>cancelTrainingPilot(db,owner,'finish',finish.job.finishesAtMs),/claim_required/);
  await claim('finish',finish.job.finishesAtMs);
  await assert.rejects(()=>cancelTrainingPilot(db,owner,'finish',finish.job.finishesAtMs),/job_completed/);
  // Compare exact no-modifier yield with the existing isolated gathering reference.
  const {makeReviewSnapshot,previewClaim}=await import('../../tools/gathering-v2-settlement-review.mjs');
  const key='disposable-training-gather-fixture-key';let gatherStart=5000000;
  for(const s of TRAINING_GATHER_SOURCES){
   const ref=gathering.resources.find(r=>r.itemId===s.draftItemId);
   const regional=REGIONAL_GATHER_SOURCES.some(r=>r.nodeId===s.nodeId);
   if(regional&&['SUNSCALE_BLOOM','WINTERMINT_PATCH'].includes(s.nodeId)){
    const content=readFileSync(join(root,'apps/mobile/src/content/herbalism.ts'),'utf8');
    const authored=content.split('\n').find(l=>l.includes("id:'"+s.nodeId+"'"));
    assert(authored);
    for(const term of ["itemId:'"+s.itemId+"'","zoneId:'"+s.zoneId+"'","areaId:'"+s.areaId+"'",'unlockLevel:'+s.level+','])assert(authored.includes(term));
   }else if(regional){
    const graph=JSON.parse(readFileSync(join(__dirname,'../../docs/2-0/sunscar-material-family-review-v1.json'),'utf8'));
    const authored=graph.sources.find(r=>r.id===s.itemId);
    assert(authored);assert.equal(authored.source.regionalHook,s.nodeId);assert.equal(authored.source.skill,s.skill);assert.equal(authored.source.level,s.level);
    const content=readFileSync(join(__dirname,'../src/server/content/sunscar-region-v20.ts'),'utf8');
    assert(content.split('\n').some(l=>l.includes("id:'"+s.nodeId+"'")&&l.includes('requiredLevel:'+s.level+',')));
    assert(content.split('\n').some(l=>l.includes("id:'"+s.areaId+"'")&&l.includes("name:'"+authored.source.location+"'")));
   }else{assert(ref);assert.equal(ref.source.candidateNodeId,s.nodeId);assert.equal(ref.preview.seconds,s.seconds);}
   const p={...owner,activityId:'gather:'+s.nodeId,nodeId:s.nodeId,skillId:s.skill,zoneId:s.zoneId,areaId:s.areaId,startedAtMs:gatherStart,revision:0,professionLevel:s.level};
   await assert.rejects(()=>beginTrainingGather(db,owner,p.activityId,s.nodeId,gatherStart,key),/route_unavailable/);
   await db.query("insert into eq2_starter_qa.training_gather_access values($1,$2,true)",[owner.characterId,s.nodeId]);
   const col=s.skill==='herbalism'?'herbalism_xp':s.skill==='mining'?'mining_xp':'woodcutting_xp';
   if(s.level>1){
    await db.query('update eq2_starter_qa.training_wallets set '+col+'=0 where character_id=$1',[owner.characterId]);
    await assert.rejects(()=>beginTrainingGather(db,owner,p.activityId,s.nodeId,gatherStart,key),/profession_level/);
   }
   await db.query('update eq2_starter_qa.training_wallets set '+col+'=$2 where character_id=$1',[owner.characterId,professionTotalXpForLevelV2(s.level)]);
   await seed(s.itemId,0);
   const reference=regional?null:makeReviewSnapshot(p,key).snapshot;if(!regional)assert(reference);
   const expectedRegional=(offset,count)=>Array.from({length:count},(_,i)=>1+Math.floor(require('node:crypto').createHmac('sha256',key).update(JSON.stringify([p.accountId,p.characterId,p.activityId,p.nodeId,p.startedAtMs,offset+i,'yield'])).digest().readUInt32BE(0)/4294967296*2)).reduce((a,b)=>a+b,0);
   const started=await beginTrainingGather(db,owner,p.activityId,s.nodeId,gatherStart,key);
   assert.equal(started.run.source.itemId,s.itemId);
   await assert.rejects(()=>start(first,1,'blocked:'+p.activityId,gatherStart),/active_gathering|insufficient_material/);
   await assert.rejects(()=>claimTrainingGather(db,other,p.activityId,0,false,gatherStart,key),/unverified_activity/);
   const split=gatherStart+s.seconds*1000*3+100;
   const predicted=reference?previewClaim(reference,split):null;
   const retries=await Promise.all(Array.from({length:16},()=>claimTrainingGather(db,owner,p.activityId,0,false,split,key)));
   assert.equal(retries.filter(r=>!r.replayed).length,1);
   const expected=predicted?(predicted.previewItems.find(i=>i.itemId===s.draftItemId)?.quantity??0):expectedRegional(0,3);
   assert.equal(retries[0].receipt.quantity,expected);assert.equal(await bal(s.itemId),expected);
   await assert.rejects(()=>claimTrainingGather(db,owner,p.activityId,0,true,split,key),/revision_collision/);
   const stop=split+s.seconds*1000*3;
   const predictedNext=predicted?previewClaim(predicted.next,stop):null;
   const ended=await claimTrainingGather(db,owner,p.activityId,1,true,stop,key);
   const expectedNext=predictedNext?(predictedNext.previewItems.find(i=>i.itemId===s.draftItemId)?.quantity??0):expectedRegional(3,3);
   assert.equal(ended.receipt.quantity,expectedNext);assert.equal(await bal(s.itemId),expected+expectedNext);
   assert.equal((await claimTrainingGather(db,owner,p.activityId,1,true,stop,key)).replayed,true);
   const recipe=TRAINING_RECIPES.find(r=>r.input===s.itemId);
   if(recipe){
    assert((await bal(s.itemId))>=recipe.quantity);
    const v=await start(recipe,1,'from-gather:'+s.itemId,stop);
    await assert.rejects(()=>beginTrainingGather(db,owner,'blocked-gather:'+s.itemId,s.nodeId,stop,key),/active_processing/);
    const before=await bal(recipe.output);
    await claim(v.job.requestId,v.job.finishesAtMs);
    assert.equal(await bal(recipe.output),before+1);
    gatherStart=v.job.finishesAtMs+1000;
   }else gatherStart=stop+1000;
  }
  // Owned tool copies are cumulative across tiers, frozen on activation.
  const sourceDef=TRAINING_GATHER_SOURCES[4];
  const {reviewModifiers}=await import('../../tools/gathering-v2-modifier-review.mjs');
  const copies=[
   {copyId:'tool1',definitionId:'EQ2_GATHER_TOOL_HERBALISM_T1',slot:'active',roll:{kind:'xp',value:4}},
   {copyId:'tool2',definitionId:'EQ2_GATHER_TOOL_HERBALISM_T2',slot:'active',roll:{kind:'speed',value:5}},
   {copyId:'tool3',definitionId:'EQ2_GATHER_TOOL_HERBALISM_T3',slot:'active',roll:{kind:'xp',value:6}},
   {copyId:'tool4',definitionId:'EQ2_GATHER_TOOL_HERBALISM_T4',slot:'active',roll:{kind:'speed',value:7}},
   {copyId:'tool5',definitionId:'EQ2_GATHER_TOOL_HERBALISM_T5',slot:'active',roll:{kind:'xp',value:9}},
  ];
  const expectedBonus=reviewModifiers({skill:'herbalism',level:46,activeTools:copies}).bonusesBps;
  assert.deepEqual(resolveTrainingToolBonuses('herbalism',46,copies),{speedBps:expectedBonus.speed,xpBps:expectedBonus.xp});
  assert.deepEqual(expectedBonus,{speed:1200,yield:0,rare:0,xp:1900});
  assert.throws(()=>resolveTrainingToolBonuses('herbalism',46,[copies[0],{...copies[0],copyId:'duplicate-tier'}]),/tool_identity/);
  assert.throws(()=>resolveTrainingToolBonuses('mining',46,copies),/tool_identity/);
  assert.throws(()=>resolveTrainingToolBonuses('herbalism',45,copies),/tool_identity/);
  assert.throws(()=>resolveTrainingToolBonuses('herbalism',46,[{...copies[0],roll:{kind:'xp',value:99}}]),/affix_range/);
  assert.throws(()=>resolveTrainingToolBonuses('herbalism',46,[{...copies[0],roll:{kind:'rare',value:3}}]),/unsupported_affix/);
  for(const copy of copies)await db.query('insert into eq2_starter_qa.training_tool_copies values($1,$2,$3,$4::jsonb)',[copy.copyId,owner.characterId,'herbalism',JSON.stringify(copy)]);
  const xpWallet=async()=>{const v=(await db.query("select herbalism_xp::text,overall_xp::text from eq2_starter_qa.training_wallets where character_id='qa-hero'")).rows[0];return {skill:Number(v.herbalism_xp),overall:Number(v.overall_xp)};};
  await db.query("update eq2_starter_qa.training_wallets set herbalism_xp=$1 where character_id='qa-hero'",[professionTotalXpForLevelV2(46)]);
  const pre=await xpWallet(),stockBefore=await bal(sourceDef.itemId);
  const boosted=await beginTrainingGather(db,owner,'boosted',sourceDef.nodeId,gatherStart,key);
  const expectedXp=gatheringActionXp('herbalism',sourceDef.seconds,{speedBps:1200,xpBps:1900});
  assert.equal(boosted.run.cycleMs,Math.round(sourceDef.seconds*1000/1.12));
  assert.equal(boosted.run.professionXpPerAction,160);assert.equal(boosted.run.overallXpPerAction,67);
  // Gear changes after starting cannot change accepted activity terms.
  await db.query("delete from eq2_starter_qa.training_tool_copies where character_id='qa-hero'");
  const claimAt=gatherStart+boosted.run.cycleMs*4+10;
  await db.query("update eq2_starter_qa.training_wallets set overall_xp=9007199254740991 where character_id='qa-hero'");
  await assert.rejects(()=>claimTrainingGather(db,owner,'boosted',0,false,claimAt,key),/xp_overflow/);
  assert.equal(await bal(sourceDef.itemId),stockBefore);
  await db.query("update eq2_starter_qa.training_wallets set overall_xp=$1 where character_id='qa-hero'",[pre.overall]);
  const boostedClaims=await Promise.all(Array.from({length:16},()=>claimTrainingGather(db,owner,'boosted',0,false,claimAt,key)));
  assert.equal(boostedClaims.filter(x=>!x.replayed).length,1);
  assert.equal(boostedClaims[0].receipt.actions,4);
  assert.deepEqual(await xpWallet(),{skill:pre.skill+4*expectedXp.professionXp,overall:pre.overall+4*expectedXp.overallXp});
  const stopBoost=await claimTrainingGather(db,owner,'boosted',1,true,claimAt+boosted.run.cycleMs*2,key);
  assert.equal(stopBoost.receipt.actions,2);
  assert.deepEqual(await xpWallet(),{skill:pre.skill+6*expectedXp.professionXp,overall:pre.overall+6*expectedXp.overallXp});
  const post=await beginTrainingGather(db,owner,'no-tools',sourceDef.nodeId,claimAt+boosted.run.cycleMs*2+1,key);
  assert.equal(post.run.cycleMs,sourceDef.seconds*1000);
  await claimTrainingGather(db,owner,'no-tools',0,true,post.run.startedAtMs,key);
  console.log('PASS: owned cumulative tool bonuses match reference, frozen terms, skill/overall XP, overflow rollback and repeat-safe claims');
  console.log('PASS: partial cancellation refunds, terminal replay, twenty-one canonical gathering sources, exact reference yield, activity exclusion and gathered-stock processing');
  console.log('PASS: five canonical training recipes, Frostmarch source identity, 16 retries, atomic reservation and XP/output claim, ownership and restart');
 }finally{await db.close();rmSync(dir,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
