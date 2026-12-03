// Disposable integration with real training-pilot committed receipt, not a live source.
const assert=require('node:assert/strict');
const {readFileSync,mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const {PGlite}=require('@electric-sql/pglite');
const build='../.equipment-v2-foundation-build/backend/src/server/';
const {beginTrainingGather,claimTrainingGather}=require(build+'equipment/equipment-crafting-v2-training-gathering.js');
const {professionTotalXpForLevelV2}=require(build+'progression/v2/character-progression.js');
const root=join(__dirname,'../..');
const read=p=>JSON.parse(readFileSync(join(root,p),'utf8'));
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const dir=mkdtempSync(join(tmpdir(),'eq2-blueprint-handoff-'));
async function main(){
 const {createHandoff}=await import('../../tools/review-eq2-blueprint-gather-handoff.mjs');
 const {applyFixture,emptyLedger}=await import('../../tools/review-eq2-blueprint-gathering-ledger.mjs');
 const policy=read('docs/2-0/eq2-blueprint-discovery-review-v1.json');
 const gathering=read('docs/2-0/gathering-v2-resource-families-review-v1.json');
 const bp=policy.blueprints.find(b=>b.tier===2&&b.sourceFamilies.includes('mining'));
 assert.equal(bp.blueprintId,'EQ2_BP_T2_IRONROOT_GUARD');
 const sources=gathering.resources.filter(r=>r.tier===2&&r.skill==='mining'&&r.source.kind==='targeted_node').map(r=>({id:r.source.candidateNodeId,existingNodeId:r.source.existingNodeId,location:r.source.authoredLocation??r.source.locationCandidate,requiresSourceRegistration:true})).sort((a,b)=>a.id.localeCompare(b.id));
 const pool={id:'T2:mining',tier:2,family:'mining',chancePpm:100,referenceSeconds:15,entries:[{blueprintId:bp.blueprintId,weight:3,perEventChancePpm:100,expectedActiveHours:1/(100/1e6*240),expectedDaysAtThreeChestsPer14Days:null}],sources,expectedHoursAny:1/(100/1e6*240),expectedDaysAnyAtThreeChestsPer14Days:null,enabled:false};
 // Test only one concrete pool; full 26-pool generator remains independently checked.
 const body={status:'STAGED_DISABLED_NOT_AUTHORIZED',releaseEnabled:false,pools:[pool]};
 const registry={...body,digest:hash(body)};
 const p={accountId:'A',characterId:'hero'},other={accountId:'B',characterId:'other'},activityId='mine';
 let db=new PGlite(dir);
 const q=(s,p)=>db.query(s,p);
 const state=async()=> (await q("select state from eq2_blueprint_qa.gather_ledger where account_id='A' and character_id='hero'")).rows[0]?.state;
 const copyCount=async()=>Number((await q('select count(*)::text as n from eq2_blueprint_qa.copies')).rows[0].n);
 try{
  for(const file of ['eq2-starter-materials/disposable-ledger.sql','eq2-blueprints/disposable-knowledge.sql','eq2-blueprints/disposable-gather-handoff.sql'])await db.exec(readFileSync(join(__dirname,'fixtures',file),'utf8'));
  await db.exec("insert into eq2_starter_qa.accounts values ('A',1000),('B',1000); insert into eq2_starter_qa.characters values ('hero','A'),('other','B'),('alt','A'); insert into eq2_starter_qa.training_wallets(character_id,gold,tailoring_xp) values ('hero',100000,0); insert into eq2_starter_qa.training_gather_access values ('hero','ASTER_IRON_VEIN',true)");
  await q('update eq2_starter_qa.training_wallets set mining_xp=$1 where character_id=$2',[professionTotalXpForLevelV2(8),'hero']);
  await q('insert into eq2_blueprint_qa.catalogue values($1,$2,$3)',[bp.blueprintId,bp.tier,bp.kind]);
  const gatherKey='disposable-training-source-key';
  const start=await beginTrainingGather(db,p,activityId,'ASTER_IRON_VEIN',2000,gatherKey);
  const cycleMs=start.run.cycleMs;
  assert.equal(cycleMs,24000);
  const zero=await claimTrainingGather(db,p,activityId,0,false,2000,gatherKey);
  assert.equal(zero.receipt.actions,0);
  const committed=await claimTrainingGather(db,p,activityId,1,true,2000+86400000,gatherKey);
  assert.equal(committed.receipt.actions,3600);
  const request={...p,activityId,nodeId:'ASTER_IRON_VEIN',revision:0,startOrdinal:0,actions:0,cycleMs};
  let key,expected;
  // Deterministically choose a QA secret that exercises an actual hit. No production key search.
  for(let i=0;i<100;i++){
   const k='disposable-blueprint-test-key:'+i;
   const before=applyFixture(emptyLedger(),pool,request,k);
   const v=applyFixture(before.state,pool,{...request,revision:1,actions:3600},k);
   if(v.awards.length){key=k;expected=v;break;}
  }
  assert(key&&expected);
  const settle=createHandoff({registry,serviceKey:key});
  await assert.rejects(()=>settle(db,p,activityId,2),/missing_committed_receipt/);
  await assert.rejects(()=>settle(db,other,activityId,0),/missing_committed_receipt/);
  await assert.rejects(()=>settle(db,{...p,characterId:'alt'},activityId,0),/missing_committed_receipt/);
  await assert.rejects(()=>settle(db,p,activityId,1),/earlier_receipt_pending/);
  const empty=await settle(db,p,activityId,0);assert(empty.eligible&&!empty.copyIds.length);
  const before=await state();
  await db.exec("alter table eq2_blueprint_qa.gather_handoffs add constraint qa_fail check(revision<>1)");
  await assert.rejects(()=>settle(db,p,activityId,1),/qa_fail/);
  assert.deepEqual(await state(),before);assert.equal(await copyCount(),0);
  await db.exec('alter table eq2_blueprint_qa.gather_handoffs drop constraint qa_fail');
  const results=await Promise.all(Array.from({length:16},()=>settle(db,p,activityId,1)));
  assert.equal(results.filter(x=>!x.replayed).length,1);
  assert.deepEqual(results[0].copyIds,expected.awards.map(a=>'bp:'+a.id));
  assert.deepEqual(await state(),expected.state);assert.equal(await copyCount(),expected.awards.length);
  const copy=results[0].copyIds[0];
  const learned=(await q('select eq2_blueprint_qa.learn($1,$2,$3,$4,$5) as r',[p.accountId,p.characterId,copy,'learn',100000000])).rows[0].r;
  assert.equal(learned.outcome,'learned');
  await db.close();db=new PGlite(dir);
  const replay=await settle(db,p,activityId,1);assert(replay.replayed);
  assert.deepEqual(replay.copyIds,results[0].copyIds);assert.equal(await copyCount(),expected.awards.length);
  assert.equal((await q('select location from eq2_blueprint_qa.copies where id=$1',[copy])).rows[0].location,'learned');
  const changed=await q("update eq2_starter_qa.training_gather_receipts set receipt=jsonb_set(receipt,'{quantity}','1'::jsonb) where account_id='A' and activity_id='mine' and revision=1 returning revision");assert.equal(changed.rows.length,1);
  await assert.rejects(()=>settle(db,p,activityId,1),/receipt_changed/);
  console.log('PASS: committed gathering receipt, post-commit recovery, durable atomic discovery, 16 retries, rollback and restart; QA only');
 }finally{await db.close();rmSync(dir,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
