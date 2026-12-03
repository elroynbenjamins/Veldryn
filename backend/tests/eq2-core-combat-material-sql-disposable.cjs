// Pinned disposable SQL transaction only; test grants are not loot policy.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const {CORE_COMBAT_MATERIALS_RELEASED,CORE_COMBAT_MATERIAL_IDS,applyCoreCombatMaterialGrantQA}=require('../.equipment-v2-foundation-build/backend/src/server/equipment/equipment-crafting-v2-core-combat-materials.js');
async function run(){
 const db=new PGlite();
 try{
  assert.equal(CORE_COMBAT_MATERIALS_RELEASED,false);
  assert.equal(new Set(CORE_COMBAT_MATERIAL_IDS).size,18);
  await db.exec(readFileSync(join(__dirname,'fixtures/eq2-starter-materials/disposable-ledger.sql'),'utf8'));
  await db.exec("insert into eq2_starter_qa.accounts values ('qa-account',1),('qa-other',1); insert into eq2_starter_qa.characters values ('qa-hero','qa-account'),('qa-alt','qa-account'),('qa-foreign','qa-other')");
  const scope={accountId:'qa-account',characterId:'qa-hero',encounterId:'qa-encounter'};
  const grant=(resourceId,index,amount=1)=>({kind:'material',resourceId,amount,grantSourceId:'combat-v2:solo:'+scope.encounterId+':'+index});
  const apply=(g,s=scope)=>db.transaction(tx=>applyCoreCombatMaterialGrantQA(tx,s,g,1000));
  const balance=async id=>Number((await db.query('select quantity::text from eq2_starter_qa.balances where character_id=$1 and material_id=$2',[scope.characterId,id])).rows[0]?.quantity??0);
  for(const [i,id] of CORE_COMBAT_MATERIAL_IDS.entries()){
   const g=grant(id,i,2);
   assert.deepEqual(await apply(g),g);
   assert.equal(await balance(id),2);
   assert.deepEqual(await apply(g),g);
   assert.equal(await balance(id),2);
  }
  const g=grant('WISP_DUST',0,2);
  await Promise.all(Array.from({length:16},()=>apply(g)));
  assert.equal(await balance('WISP_DUST'),2);
  await assert.rejects(()=>apply({...g,amount:3}),/source_collision/);
  await assert.rejects(()=>apply(g,{...scope,characterId:'qa-alt'}),/source_collision/);
  await assert.rejects(()=>apply(g,{...scope,accountId:'qa-other'}),/foreign_character/);
  await assert.rejects(()=>apply({...g,grantSourceId:'combat-v2:solo:foreign:0'}),/invalid_source/);
  await assert.rejects(()=>apply(grant('EQ2_MOSS_RAT_PELT',18)),/invalid_grant/);
  await assert.rejects(()=>apply(grant('EQ2_SUNSCAR_HIDE',18)),/invalid_grant/);
  await assert.rejects(()=>apply(grant('GEM_DUST',18)),/invalid_grant/);
  // A downstream failure rolls back both the new grant and source ledger.
  const next=grant('WISP_DUST',18);
  await assert.rejects(()=>db.transaction(async tx=>{await applyCoreCombatMaterialGrantQA(tx,scope,next,1000);throw Error('downstream');}),/downstream/);
  assert.equal(await balance('WISP_DUST'),2);
  assert.equal((await db.query('select 1 from eq2_starter_qa.core_combat_material_sources where grant_source_id=$1',[next.grantSourceId])).rows.length,0);
  await db.query("update eq2_starter_qa.balances set quantity=9007199254740991 where character_id='qa-hero' and material_id='WISP_DUST'");
  await assert.rejects(()=>apply(next),/balance_overflow/);
  assert.equal((await db.query('select 1 from eq2_starter_qa.core_combat_material_sources where grant_source_id=$1',[next.grantSourceId])).rows.length,0);
  await db.query("update eq2_starter_qa.balances set quantity=0 where character_id='qa-hero' and material_id='WISP_DUST'");
  await apply(g);assert.equal(await balance('WISP_DUST'),0,'Consumed stock must never be recreated by replay');
  await apply(next);assert.equal(await balance('WISP_DUST'),1);
  console.log('PASS: 18 exact combat material identities, 16 retry replays, owner/source collision, no duplicate starter grant, downstream and overflow rollback');
 }finally{await db.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
