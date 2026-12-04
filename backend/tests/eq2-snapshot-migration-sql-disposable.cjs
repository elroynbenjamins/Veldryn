const assert=require('node:assert/strict');
const {readFileSync,mkdtempSync,rmSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {PGlite}=require('@electric-sql/pglite');
const {rehearseSnapshotMigration,SNAPSHOT_MIGRATION_RELEASED}=require('../dist-progression-v2/server/progression/v2/online-state-migration-sql-rehearsal.js');
const account='11111111-1111-4111-8111-111111111111',active='22222222-2222-4222-8222-222222222222',parked='33333333-3333-4333-8333-333333333333';
const other='44444444-4444-4444-8444-444444444444',foreign='55555555-5555-4555-8555-555555555555';
const chr=(id,cls='BASTION')=>({id,level:5,xp:0,gold:321,classId:cls,classSkills:[{skillId:'guardcraft',xp:0,level:1},{skillId:'warding',xp:0,level:1}],equipmentInstanceIds:{weapon:'copy-1'}});
const state={character:chr(active),skills:[{skillId:'smithing',xp:0,level:1}],
 inventory:{stacks:[{itemId:'MOSS_FIBER',quantity:24}]},bank:{gold:13,stacks:[]},overflow:{stacks:[]},
 activity:{kind:'processing',processing:{remainingBatches:3,inputsPerBatch:[{itemId:'COPPER_ORE',quantity:10}]}},
 account:{premiumCurrencyBalance:120,entitlements:{vip:true},craftedGearInstances:[{id:'copy-1',quality:0}],equipmentCraftingQueue:[{id:'old-job'}],unknownField:{keep:true}},
 otherCharacters:[{character:chr(parked),skills:[],inventory:{stacks:[]}}]};
const dir=mkdtempSync(join(tmpdir(),'eq2-migrate-'));
async function main(){
 let db=new PGlite(dir);
 const sql=(q,args)=>db.query(q,args);
 const migration=(id='request-one',revision=7)=>rehearseSnapshotMigration(db,account,id,revision);
 const counts=async()=>{const r=(await sql('select (select count(*)::int from eq2_migration_qa.career_sidecars) as sidecars,(select count(*)::int from eq2_migration_qa.receipts) as receipts')).rows[0];return r;};
 const saved=async()=> (await sql('select revision::text,state from eq2_migration_qa.online_game_states where account_id=$1',[account])).rows[0];
 const setState=async s=>sql('update eq2_migration_qa.online_game_states set state=$2::jsonb where account_id=$1',[account,JSON.stringify(s)]);
 try{
  assert.equal(SNAPSHOT_MIGRATION_RELEASED,false);
  await db.exec(readFileSync(join(__dirname,'fixtures/eq2-migration/disposable-ledger.sql'),'utf8'));
  await sql('insert into eq2_migration_qa.accounts values($1),($2)',[account,other]);
  await sql('insert into eq2_migration_qa.characters values($1,$2),($3,$2),($4,$5)',[active,account,parked,foreign,other]);
  await sql('insert into eq2_migration_qa.online_game_states values($1,$2,7,$3::jsonb)',[account,active,JSON.stringify(state)]);
  const original=await saved();
  await assert.rejects(()=>migration('stale-revision',6),/stale_revision/);
  await setState({...state,otherCharacters:[]});
  await assert.rejects(()=>migration(),/unverified_roster/);
  await setState({...state,otherCharacters:[{character:chr(foreign),skills:[]}]});
  await assert.rejects(()=>migration(),/unverified_roster/);
  await setState({...state,skills:[...state.skills,{skillId:'hunting',xp:100,level:2}]});
  await assert.rejects(()=>migration(),/unresolved_legacy_policy/);
  const missingClass=JSON.parse(JSON.stringify(state));delete missingClass.character.classSkills;
  await setState(missingClass);await assert.rejects(()=>migration(),/unresolved_legacy_policy/);
  await setState(state);
  assert.deepEqual(await counts(),{sidecars:0,receipts:0});
  // Existing conflicting parked sidecar: active insertion must roll back.
  await sql('insert into eq2_migration_qa.career_sidecars values($1,$2,1,$3::jsonb)',[parked,account,'{}']);
  await assert.rejects(()=>migration(),/duplicate key/);
  assert.deepEqual(await counts(),{sidecars:1,receipts:0});
  assert.equal((await sql('select character_id::text from eq2_migration_qa.career_sidecars')).rows[0].character_id,parked);
  await sql('delete from eq2_migration_qa.career_sidecars');
  // Simulate accidental legacy mutation in the transaction via a fixture trigger.
  await db.exec("create function eq2_migration_qa.corrupt_save() returns trigger language plpgsql as $$begin update eq2_migration_qa.online_game_states set state=jsonb_set(state,'{account,premiumCurrencyBalance}','0') where account_id=NEW.account_id; return NEW; end$$; create trigger corrupt_save after insert on eq2_migration_qa.receipts for each row execute function eq2_migration_qa.corrupt_save();");
  await assert.rejects(()=>migration(),/legacy_snapshot_changed/);
  assert.deepEqual(await counts(),{sidecars:0,receipts:0});assert.deepEqual(await saved(),original);
  await db.exec('drop trigger corrupt_save on eq2_migration_qa.receipts; drop function eq2_migration_qa.corrupt_save()');
  const result=await Promise.all(Array.from({length:16},()=>migration()));
  assert.equal(result.filter(x=>!x.replayed).length,1);
  assert.deepEqual(await counts(),{sidecars:2,receipts:1});assert.deepEqual(await saved(),original);
  const projections=(await sql('select character_id::text,projection from eq2_migration_qa.career_sidecars order by character_id')).rows;
  assert.deepEqual(projections.map(x=>x.projection.characterId),[active,parked]);
  assert.deepEqual(projections.map(x=>x.projection.savedCombatXp),[0,0]);
  assert.deepEqual(projections.map(x=>x.projection.proposedCombat.level),[1,1]);
  assert(projections.every(x=>x.projection.proposedCombat.requiresSavedLevelReconciliation&&x.projection.proposedCombat.requiresAccessReview&&x.projection.proposedCombat.xp===x.projection.savedCombatXp));
  assert.equal(projections[0].projection.originalLegacySkills.smithing.level,1);
  await assert.rejects(()=>migration('different-request'),/already_migrated_or_collision/);
  await assert.rejects(()=>migration('request-one',8),/already_migrated_or_collision/);
  await db.close();db=new PGlite(dir);
  assert.equal((await migration()).replayed,true);assert.deepEqual(await counts(),{sidecars:2,receipts:1});
  await sql('update eq2_migration_qa.online_game_states set revision=8 where account_id=$1',[account]);
  assert.equal((await migration()).replayed,true);
  assert.equal((await saved()).revision,'8');
  assert.deepEqual(await counts(),{sidecars:2,receipts:1});
  console.log('PASS: locked full-roster snapshot, migration policy blocks, partial insert rollback, save mutation rollback, 16 retries and persisted replay');
 }finally{await db.close();rmSync(dir,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
