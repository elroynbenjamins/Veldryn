// Uses the locked dependency PGlite for a disposable PostgreSQL-compatible
// database; no external credentials, migrations, or production connection.
const assert=require('node:assert/strict');
const {readFileSync,mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const {createDisposableStarterMaterialStore}=require('../.equipment-v2-foundation-build/backend/src/server/equipment/equipment-crafting-v2-starter-material-sql-adapter.js');
const {settleStarterMaterialPilot,STARTER_PELT,STARTER_LEATHER,STARTER_LEATHER_PROCESS,DUNE_FIBRE,DUNE_CLOTH,SUNSCAR_HIDE,SUNSCAR_LEATHER,DUNE_FIBRE_GATHER,DUNE_CLOTH_PROCESS,SUNSCAR_LEATHER_PROCESS}=require('../.equipment-v2-foundation-build/backend/src/server/equipment/equipment-crafting-v2-starter-material-settlement.js');
const dir=mkdtempSync(join(tmpdir(),'eq2-starter-'));
const owner={accountId:'qa-account',characterId:'qa-hero'};
const other={accountId:'other-account',characterId:'other-hero'};
const combat=id=>({...owner,id,kind:'combat_reward',completed:true,completedAtMs:2000,monsterId:'MOSS_RAT',victory:true});
const process=id=>({...owner,id,kind:'processing_claim',completed:true,completedAtMs:23000,startedAtMs:2000,processId:STARTER_LEATHER_PROCESS.id,professionLevelAtStart:1,batches:1});
async function run(){
 let db=new PGlite(dir);
 try{
  await db.exec(readFileSync(join(__dirname,'fixtures/eq2-starter-materials/disposable-ledger.sql'),'utf8'));
  await db.exec("insert into eq2_starter_qa.accounts values ('qa-account',1000),('other-account',1000); insert into eq2_starter_qa.characters values ('qa-hero','qa-account'),('other-hero','other-account');");
  const source=async s=>{await db.query('insert into eq2_starter_qa.completed_sources values($1,$2,$3,$4,$5::jsonb)',[s.kind,s.id,s.accountId,s.characterId,JSON.stringify(s)]);return {kind:s.kind,id:s.id};};
  const first=await source(combat('first')),second=await source(combat('second')),claim=await source(process('leather'));
  let store=createDisposableStarterMaterialStore(db);
  const settle=(locator,principal=owner)=>settleStarterMaterialPilot(store,principal,locator);
  const balance=async id=>Number((await db.query('select quantity::text from eq2_starter_qa.balances where character_id=$1 and material_id=$2',[owner.characterId,id])).rows[0]?.quantity??0);
  const receipts=async()=>Number((await db.query('select count(*)::text as count from eq2_starter_qa.receipts')).rows[0].count);
  assert.equal((await db.query('select id from eq2_starter_qa.materials')).rows.length,37);
  await assert.rejects(()=>db.query("insert into eq2_starter_qa.balances values ('qa-hero','EQ2_FAKE_GEAR',1)"),/foreign key/);
  const r=await Promise.all(Array.from({length:16},()=>settle(first)));
  assert.equal(r.filter(x=>x.status==='applied').length,1);assert.equal(await balance(STARTER_PELT),1);
  await assert.rejects(()=>settle(first,other),/unverified_source/);
  await assert.rejects(()=>settle(claim),/insufficient_material/);
  assert.equal(await receipts(),1);
  await settle(second);
  // Force credit failure after successful debit; both balance and receipt must roll back.
  await db.query('insert into eq2_starter_qa.balances values($1,$2,$3)',[owner.characterId,STARTER_LEATHER,'9007199254740991']);
  await assert.rejects(()=>settle(claim),/write_not_applied/);
  assert.equal(await balance(STARTER_PELT),2);assert.equal(await receipts(),2);
  await db.query('delete from eq2_starter_qa.balances where character_id=$1 and material_id=$2',[owner.characterId,STARTER_LEATHER]);
  const p=await Promise.all(Array.from({length:16},()=>settle(claim)));
  assert.equal(p.filter(x=>x.status==='applied').length,1);assert.equal(await balance(STARTER_PELT),0);assert.equal(await balance(STARTER_LEATHER),1);assert.equal(await receipts(),3);
  // Durable state survives a database close/reopen, then accepts replay only.
  await db.close();db=new PGlite(dir);store=createDisposableStarterMaterialStore(db);
  assert.equal((await settle(claim)).status,'replayed');assert.equal(await balance(STARTER_LEATHER),1);assert.equal(await receipts(),3);
  assert.equal(Number((await db.query("select count(*)::text as count from eq2_starter_qa.balances where character_id='other-hero'")).rows[0].count),0);
  // Sunscar uses the same durable transaction but a separate reward policy.
  const gathering={...owner,id:'dune-fibre',kind:'gathering_claim',completed:true,
   nodeId:DUNE_FIBRE_GATHER.id,profession:'herbalism',professionLevelAtStart:26,
   zoneId:'SUNSCAR',areaId:'ZONE_006',safeAccessVerified:true,
   startedAtMs:2000,completedAtMs:342000,completedActions:4};
  await assert.rejects(()=>source({...gathering,id:'no-route',safeAccessVerified:false}).then(settle),/ineligible_gathering/);
  await assert.rejects(()=>source({...gathering,id:'wrong-skill',profession:'mining'}).then(settle),/ineligible_gathering/);
  await assert.rejects(()=>source({...gathering,id:'under-level',professionLevelAtStart:25}).then(settle),/ineligible_gathering/);
  await assert.rejects(()=>source({...gathering,id:'too-fast',completedAtMs:341999}).then(settle),/ineligible_gathering/);
  const gathered=await source(gathering);
  const g=await Promise.all(Array.from({length:16},()=>settle(gathered)));
  assert.equal(g.filter(x=>x.status==='applied').length,1);assert.equal(await balance(DUNE_FIBRE),4);
  assert.equal(g[0].receipt.policy,'eq2-sunscar-material-v1');
  for(let i=0;i<3;i++)await settle(await source({...combat('jackal-'+i),monsterId:'SUNMON_001'}));
  await assert.rejects(()=>source({...combat('strider'),monsterId:'SUNMON_006'}).then(settle),/ineligible_combat/);
  const craft=(id,processId)=>({...process(id),processId,professionLevelAtStart:26,completedAtMs:44000});
  const cloth=await source(craft('cloth',DUNE_CLOTH_PROCESS.id));
  const leather=await source(craft('sunscar-leather',SUNSCAR_LEATHER_PROCESS.id));
  await settle(cloth);await settle(leather);assert.equal(await balance(DUNE_FIBRE),0);assert.equal(await balance(SUNSCAR_HIDE),0);
  assert.equal(await balance(DUNE_CLOTH),1);assert.equal(await balance(SUNSCAR_LEATHER),1);
  assert.equal((await settle(cloth)).status,'replayed');assert.equal(await balance(DUNE_CLOTH),1);
  assert.equal(await receipts(),9);assert.equal(await balance(STARTER_LEATHER),1);
  console.log('PASS: Sunscar profession-only access, exact gathering source, Jackal hide and two atomic processing chains');
  console.log('PASS: disposable SQL exact registration, 16 retries per source, debit/credit rollback, ownership and restart persistence');
 }finally{await db.close();rmSync(dir,{recursive:true,force:true});}
}
run().catch(error=>{console.error(error);globalThis.process.exitCode=1;});
