// Disposable chronological queue integration; never points to production.
const assert=require('node:assert/strict');
const {readFileSync,mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const build='../.equipment-v2-foundation-build/backend/src/server/equipment/';
const {enqueueTrainingActivity,advanceTrainingQueue,TRAINING_QUEUE_PRESETS,TRAINING_QUEUE_RELEASED}=require(build+'equipment-crafting-v2-training-queue.js');
const {TRAINING_RECIPES}=require(build+'equipment-crafting-v2-training-catalogue.js');
const {TRAINING_GATHER_SOURCES}=require(build+'equipment-crafting-v2-training-gathering.js');
const dir=mkdtempSync(join(tmpdir(),'eq2-queue-'));
const p={accountId:'qa-account',characterId:'qa-hero'},other={accountId:'other-account',characterId:'other-hero'};
const key='disposable-training-queue-service-key';
async function run(){
 let db=new PGlite(dir);
 try{
  await db.exec(readFileSync(join(__dirname,'fixtures/eq2-starter-materials/disposable-ledger.sql'),'utf8'));
  await db.exec("insert into eq2_starter_qa.accounts values ('qa-account',1000),('other-account',1000); insert into eq2_starter_qa.characters values ('qa-hero','qa-account'),('other-hero','other-account'); insert into eq2_starter_qa.training_wallets(character_id,gold,tailoring_xp) values ('qa-hero',100000,0),('other-hero',100000,0)");
  const src=TRAINING_GATHER_SOURCES[0],r=TRAINING_RECIPES[0],t=2000;
  const gather=(id,durationSeconds)=>({id,kind:'gathering',targetId:src.nodeId,durationSeconds});
  const process=(id,durationSeconds)=>({id,kind:'processing',targetId:r.id,durationSeconds});
  const enqueue=(e,at=t,capacity=2)=>enqueueTrainingActivity(db,p,e,capacity,at);
  const advance=(id,revision,at)=>advanceTrainingQueue(db,p,id,revision,at,key);
  const bal=async item=>Number((await db.query("select quantity::text from eq2_starter_qa.balances where character_id='qa-hero' and material_id=$1",[item])).rows[0]?.quantity??0);
  assert.deepEqual(TRAINING_QUEUE_PRESETS,[7200,14400,28800]);assert.equal(TRAINING_QUEUE_RELEASED,false);
  await assert.rejects(()=>enqueue(gather('bad',108001)),/invalid_entry/);
  await assert.rejects(()=>enqueue(process('short',31)),/invalid_recipe_duration/);
  const a=await enqueue(gather('gather',400)),b=await enqueue(process('weave',7200));
  assert.equal((await enqueue(gather('gather',400))).replayed,true);
  await assert.rejects(()=>enqueue(gather('gather',401)),/entry_collision/);
  await assert.rejects(()=>enqueue(gather('extra',7200)),/queue_full/);
  assert.equal(await bal(r.input),0);
  const blocked=await advance('blocked',b.state.revision,t+500000);
  assert.match(blocked.receipt.state.blocked,/route_unavailable/);assert.equal(blocked.receipt.state.pending.length,2);
  assert.equal(await bal(r.input),0);
  const start=t+500000;
  await db.query('insert into eq2_starter_qa.training_gather_access values($1,$2,true)',[p.characterId,src.nodeId]);
  const opened=await advance('start',blocked.receipt.state.revision,start);
  assert.equal(opened.receipt.state.active.startedAtMs,start);
  const split=start+200000;
  const mid=await advance('mid',opened.receipt.state.revision,split);
  assert.equal(mid.receipt.state.active.entry.id,'gather');
  assert(await bal(r.input)>=5&&await bal(r.input)<=10);
  const last=start+400000+7200000;
  const completed=await Promise.all(Array.from({length:16},()=>advance('finish',mid.receipt.state.revision,last)));
  assert.equal(completed.filter(x=>!x.replayed).length,1);
  const result=completed[0].receipt;
  assert.deepEqual(result.completed,['gather','weave']);assert.equal(result.state.active,null);
  assert.equal(result.state.pending.length,0);
  const job=(await db.query("select job from eq2_starter_qa.training_jobs where character_id='qa-hero'")).rows[0].job;
  assert.equal(job.startedAtMs,start+400000);
  assert.equal(await bal(r.output),job.batches);
  assert.equal(Number((await db.query("select tailoring_xp::text from eq2_starter_qa.training_wallets where character_id='qa-hero'")).rows[0].tailoring_xp),job.xp);
  await assert.rejects(()=>advance('finish',0,last),/request_collision/);
  await assert.rejects(()=>advance('stale',0,last),/stale_revision/);
  await assert.rejects(()=>advanceTrainingQueue(db,{...p,accountId:other.accountId},'foreign',result.state.revision,last,key),/foreign_character/);
  await db.close();db=new PGlite(dir);
  assert.deepEqual((await advance('finish',mid.receipt.state.revision,last)).receipt,result);
  // One 30h gathering target; only 24h credit after a 48h absence.
  const next=await enqueue(gather('long',108000),last);
  const cap=await advance('cap',next.state.revision,last+48*3600000);
  assert.equal(cap.receipt.discardedMs,86400000);assert.equal(cap.receipt.state.active,null);
  const long=(await db.query("select run from eq2_starter_qa.training_gather_runs where character_id='qa-hero' order by (run->>'startedAtMs')::bigint desc limit 1")).rows[0].run;
  assert.equal(long.ordinal,2160);
  const stock=await bal(r.input);
  const idle=await advance('idle',cap.receipt.state.revision,last+48*3600000+1000);
  assert.equal(await bal(r.input),stock);
  assert.equal(idle.receipt.state.active,null);
  // A blocked head can be retried only at the trusted observation of readiness,
  // even if the client appended a tail while blocked. Never award the gap.
  const otherEnqueue=(e,at)=>enqueueTrainingActivity(db,other,e,2,at);
  const otherAdvance=(id,revision,at)=>advanceTrainingQueue(db,other,id,revision,at,key);
  const otherBalance=async()=>Number((await db.query("select quantity::text from eq2_starter_qa.balances where character_id='other-hero' and material_id=$1",[r.input])).rows[0]?.quantity??0);
  const denied=await otherEnqueue(gather('blocked-head',400),t);
  const deniedAt=t+50000;
  const stillBlocked=await otherAdvance('denied',denied.state.revision,deniedAt);
  assert.match(stillBlocked.receipt.state.blocked,/route_unavailable/);
  const appended=await otherEnqueue(gather('blocked-tail',400),deniedAt);
  assert.equal(appended.state.blocked,stillBlocked.receipt.state.blocked);
  await db.query('insert into eq2_starter_qa.training_gather_access values($1,$2,true)',[other.characterId,src.nodeId]);
  const observedReadyAt=deniedAt+120000;
  const retried=await otherAdvance('observed-ready',appended.state.revision,observedReadyAt);
  assert.equal(retried.receipt.state.active.startedAtMs,observedReadyAt);
  assert.equal(await otherBalance(),0);
  assert.deepEqual(retried.receipt.completed,[]);
  assert.equal(retried.receipt.state.pending[0].id,'blocked-tail');

  // A task ending exactly at the 24h eligible boundary must not consume
  // its next queued entry when the remaining offline time is discarded.
  const boundaryStart=last+48*3600000+1000;
  const boundary=await enqueue(gather('boundary',86400),boundaryStart);
  const tail=await enqueue(process('surviving-tail',7200),boundaryStart);
  const boundaryResult=await advance('boundary-cap',tail.state.revision,boundaryStart+48*3600000);
  assert.deepEqual(boundaryResult.receipt.completed,['boundary']);
  assert.equal(boundaryResult.receipt.state.active,null);
  assert.equal(boundaryResult.receipt.state.pending.length,1);
  assert.equal(boundaryResult.receipt.state.pending[0].id,'surviving-tail');
  assert.equal(boundaryResult.receipt.discardedMs,86400000);
  const resumed=await advance('boundary-resume',boundaryResult.receipt.state.revision,boundaryStart+48*3600000);
  assert.equal(resumed.receipt.state.active.entry.id,'surviving-tail');
  assert.equal(resumed.receipt.state.active.startedAtMs,boundaryStart+48*3600000);
  console.log('PASS: chronological gather-to-process queue, blocked head without backdating, append fence, 16 retries, 24-hour offline ceiling and surviving tail, restart and ownership');
 }finally{await db.close();rmSync(dir,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
