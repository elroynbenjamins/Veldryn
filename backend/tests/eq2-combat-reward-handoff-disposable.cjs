// Disposable database only. Synthetic grants; no production reward policy.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const {disposableQaSoloRewardWritersV2,disposableCoreMaterialRewardWritersV2}=require('../dist/server/combat/v2/solo-reward-disposable-qa-writers.js');
const {applyCoreCombatMaterialGrantQA}=require('../dist/server/equipment/equipment-crafting-v2-core-combat-materials.js');
async function run(){
 const db=new PGlite();
 try{
  await db.exec('create role anon; create role authenticated;');
  // Reuse the exact existing combat QA ledger DDL, not a second schema definition.
  const shell=readFileSync(join(__dirname,'combat-v2-pg17-disposable-reward-ledger.sh'),'utf8');
  const ddl=shell.split("run <<'SQL'\n")[1]?.split('\nSQL\n')[0];
  assert.ok(ddl?.includes('create table private.combat_v2_reward_qa_sources_v1'));
  await db.exec(ddl);
  await db.exec(readFileSync(join(__dirname,'fixtures/eq2-starter-materials/disposable-ledger.sql'),'utf8'));
  const scope={accountId:'00000000-0000-4000-a000-000000000011',characterId:'00000000-0000-4000-a000-000000000022',encounterId:'QA_HANDOFF'};
  await db.query('insert into eq2_starter_qa.accounts values ($1,1)',[scope.accountId]);
  await db.query('insert into eq2_starter_qa.characters values ($1,$2)',[scope.characterId,scope.accountId]);
  const legacy=disposableQaSoloRewardWritersV2(true);
  assert.throws(()=>disposableCoreMaterialRewardWritersV2(),/disabled/);
  const integrated=disposableCoreMaterialRewardWritersV2(true,1000);
  const grant=(index,resourceId='WISP_DUST',kind='material',amount=2)=>({grantSourceId:'combat-v2:solo:'+scope.encounterId+':'+index,resourceId,kind,amount});
  const apply=(writer,g)=>db.transaction(tx=>writer.applyGrant(tx,scope,g));
  const count=async(table,g)=>Number((await db.query('select count(*)::text as n from '+table+' where grant_source_id=$1',[g.grantSourceId])).rows[0].n);
  const stock=async()=>Number((await db.query("select coalesce(sum(quantity),0)::text as n from eq2_starter_qa.balances where material_id='WISP_DUST'")).rows[0].n);
  const legacyStock=async()=>Number((await db.query("select coalesce(sum(balance),0)::text as n from private.combat_v2_reward_qa_balances_v1 where resource_id='WISP_DUST'")).rows[0].n);
  const coreSources='eq2_starter_qa.core_combat_material_sources',globalSources='private.combat_v2_reward_qa_sources_v1';
  const g=grant(0);
  assert.deepEqual(await apply(integrated,g),g);
  await Promise.all(Array.from({length:16},()=>apply(integrated,g)));
  assert.equal(await stock(),2);assert.equal(await legacyStock(),0);
  assert.equal(await count(coreSources,g),1);assert.equal(await count(globalSources,g),1);
  // Switching back to the old writer cannot recreate the credit.
  assert.deepEqual(await apply(legacy,g),g);
  assert.equal(await legacyStock(),0);
  await assert.rejects(()=>apply(integrated,grant(0,'GEM_DUST')), /grant_provenance_mismatch/);
  await assert.rejects(()=>apply(integrated,grant(0,'WISP_DUST','material',3)), /grant_provenance_mismatch/);
  const old=grant(1);
  await apply(legacy,old);
  await assert.rejects(()=>apply(integrated,old),/material_route_conflict/);
  assert.equal(await count(coreSources,old),0);assert.equal(await legacyStock(),2);assert.equal(await stock(),2);
  const orphan=grant(2);
  await db.transaction(tx=>applyCoreCombatMaterialGrantQA(tx,scope,orphan,1000));
  await assert.rejects(()=>apply(integrated,orphan),/material_route_conflict/);
  assert.equal(await count(globalSources,orphan),0);assert.equal(await stock(),4);
  const noncore=grant(3,'GEM_DUST');
  assert.deepEqual(await apply(integrated,noncore),noncore);
  assert.equal(await count(coreSources,noncore),0);assert.equal(await count(globalSources,noncore),1);
  await assert.rejects(()=>apply(integrated,grant(3)),/grant_provenance_mismatch/);
  const next=grant(4);
  await assert.rejects(()=>db.transaction(async tx=>{await integrated.applyGrant(tx,scope,next);throw Error('downstream');}),/downstream/);
  assert.equal(await count(globalSources,next),0);assert.equal(await count(coreSources,next),0);assert.equal(await stock(),4);
  await db.query("update eq2_starter_qa.balances set quantity=0 where material_id='WISP_DUST'");
  await apply(integrated,g);assert.equal(await stock(),0);
  await apply(integrated,next);assert.equal(await stock(),2);
  console.log('PASS: shared combat source key, 16 retries, cross-route conflicts, orphan rejection, fallback, rollback, consumed-stock replay');
 }finally{await db.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
