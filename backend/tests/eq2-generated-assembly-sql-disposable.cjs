// Actual generated launch bills/templates, not the synthetic transaction fixture.
 // This test seeds explicitly artificial stock only after measuring the real
 // pilot registry gap. No source receipt or production entitlement is implied.
const assert=require('node:assert/strict');
const {readFileSync,mkdtempSync,rmSync,writeFileSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const build='../.equipment-v2-foundation-build/backend/src/server/';
const {coreDigest,loadDisabledCoreCatalogue}=require(build+'equipment/equipment-crafting-v2-core-catalogue.js');
const {reserveCoreAssemblyQA,claimCoreAssemblyQA}=require(build+'equipment/equipment-crafting-v2-core-assembly-sql.js');
const {coreRollCandidateConsistent}=require(build+'equipment/equipment-crafting-v2-core-roll-policy.js');
const {professionTotalXpForLevelV2}=require(build+'progression/v2/character-progression.js');
const [stagePath,templatePath,billsPath,reportPath]=process.argv.slice(2);
assert(reportPath);
const stageText=readFileSync(stagePath,'utf8'),templateText=readFileSync(templatePath,'utf8');
const stage=JSON.parse(stageText),templates=JSON.parse(templateText),bills=JSON.parse(readFileSync(billsPath,'utf8'));
const expected={recipeDigest:stage.candidateDigest,templateDigest:templates.templateCatalogueDigest};
const catalogue=loadDisabledCoreCatalogue(stageText,templateText,expected);
assert.equal(catalogue.count,469);
const root=join(__dirname,'../..'),read=p=>JSON.parse(readFileSync(join(root,p),'utf8'));
const sun=read('docs/2-0/sunscar-material-family-review-v1.json'),other=read('docs/2-0/asterfall-frostmarch-material-family-review-v1.json');
const graph=new Map();
for(const region of [sun,...other.regions]){
 for(const [kind,rows] of [['raw',region.sources],['component',region.components]])for(const r of rows){
  assert(!graph.has(r.id));graph.set(r.id,{...r,kind});
 }
}
const byPiece=new Map(bills.recipes.map(r=>[r.pieceId,r]));
const demand=new Map(),add=(id,q,kind,piece)=>{
 const g=graph.get(id);assert(g,'Missing source definition '+id);assert(Number.isSafeInteger(q)&&q>0);
 const d=demand.get(id)??{id,tier:g.tier,kind:g.kind,definition:g,assemblyPieces:new Set(),rawPieces:new Set(),processingPieces:new Set(),assemblyUnits:0};
 d[kind+'Pieces'].add(piece);if(kind==='assembly')d.assemblyUnits+=q;demand.set(id,d);
};
for(const r of stage.recipes){
 const t=r.terms,b=byPiece.get(t.pieceId);assert(b);assert.equal(b.id,t.recipeId);
 assert.deepEqual(Object.fromEntries(t.inputs.map(i=>[i.itemId,i.quantity])),b.inputs);
 for(const i of t.inputs)add(i.itemId,i.quantity,'assembly',t.pieceId);
 for(const [id,q] of Object.entries(b.raw))add(id,q,'raw',t.pieceId);
 for(const [id,q] of Object.entries(b.batches))add(id,q,'processing',t.pieceId);
}
assert.equal(byPiece.size,469);
const p={accountId:'qa-generated-account',characterId:'qa-generated-hero'},key='qa-generated-assembly-test-key-only-001';
const dir=mkdtempSync(join(tmpdir(),'eq2-generated-'));
async function main(){
 const db=new PGlite(dir);
 try{
  await db.exec(readFileSync(join(__dirname,'fixtures/eq2-starter-materials/disposable-ledger.sql'),'utf8'));
  const pilot=new Set((await db.query('select id from eq2_starter_qa.materials')).rows.map(r=>r.id));
  const rows=[...demand.values()].map(({assemblyPieces,rawPieces,processingPieces,...d})=>({...d,assemblyRecipes:assemblyPieces.size,rawDependencyRecipes:rawPieces.size,processingRecipes:processingPieces.size,registeredInPilot:pilot.has(d.id),productionAuthorityVerified:false})).sort((a,b)=>a.tier-b.tier||b.assemblyRecipes-a.assemblyRecipes||a.id.localeCompare(b.id));
  const blocked=stage.recipes.filter(r=>r.terms.inputs.some(i=>!pilot.has(i.itemId)));
  assert.equal(stage.recipes.filter(r=>r.terms.tier<=2).length,182);
  assert.equal(blocked.filter(r=>r.terms.tier<=2).length,0,'Asterfall direct registration drift');
  assert(rows.filter(r=>r.tier<=2).every(r=>r.registeredInPilot),'Asterfall recursive registration drift');
  const report={status:'BLOCKED_PRODUCTION_SOURCE_AUTHORITY',recipeCount:469,materialIdentities:rows.length,directIngredients:rows.filter(r=>r.assemblyRecipes).length,rawIdentities:rows.filter(r=>r.rawDependencyRecipes).length,processingIdentities:rows.filter(r=>r.processingRecipes).length,pilotRegistered:rows.filter(r=>r.registeredInPilot).length,pilotMissing:rows.filter(r=>!r.registeredInPilot).length,recipesMissingDirectRegistration:blocked.length,tiers:[1,2,3,4,5].map(t=>({tier:t,recipes:stage.recipes.filter(r=>r.terms.tier===t).length,missingDirect:blocked.filter(r=>r.terms.tier===t).length})),materials:rows};
  writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({...report,materials:undefined},null,2));
  await db.exec("insert into eq2_starter_qa.accounts values ('qa-generated-account',1); insert into eq2_starter_qa.characters values ('qa-generated-hero','qa-generated-account'); insert into eq2_starter_qa.training_wallets(character_id,gold,tailoring_xp,smithing_xp) values ('qa-generated-hero',1000000000,0,0)");
  const xp=professionTotalXpForLevelV2(100);
  await db.query('update eq2_starter_qa.training_wallets set tailoring_xp=$1,smithing_xp=$1 where character_id=$2',[xp,p.characterId]);
  for(const bp of new Set(stage.recipes.map(r=>r.terms.blueprintId).filter(Boolean)))await db.query('insert into eq2_starter_qa.core_learned_blueprints(account_id,blueprint_id,source_receipt_id) values($1,$2,$3)',[p.accountId,bp,'qa-fixture:'+bp]);
  const balances=async()=>Object.fromEntries((await db.query('select material_id,quantity::text from eq2_starter_qa.balances where character_id=$1',[p.characterId])).rows.map(r=>[r.material_id,Number(r.quantity)]));
  // Establish exact existing registry rejection with one real missing recipe.
  assert(blocked.length>0);
  const target=blocked[0].terms;
  for(const i of target.inputs)if(pilot.has(i.itemId))await db.query('insert into eq2_starter_qa.balances values($1,$2,$3)',[p.characterId,i.itemId,i.quantity]);
  const before=await balances();
  await assert.rejects(()=>reserveCoreAssemblyQA(db,catalogue,p,{recipeId:target.recipeId,requestId:'blocked'},1000,key),/unregistered_material/);
  assert.deepEqual(await balances(),before);
  // Expand ONLY this disposable registry to the exact design graph identities.
  // Never run this as a migration. The existing pilot remains unchanged.
  const allowed=[...new Set([...pilot,...rows.map(r=>r.id)])].sort();
  assert(allowed.every(id=>/^[A-Z0-9_]+$/.test(id)));
  await db.exec('alter table eq2_starter_qa.materials drop constraint materials_id_check; alter table eq2_starter_qa.materials add constraint materials_id_check check(id in ('+allowed.map(id=>"'"+id+"'").join(',')+'))');
  for(const r of rows.filter(r=>!r.registeredInPilot))await db.query('insert into eq2_starter_qa.materials values($1,$2,$3,$4)',[r.id,r.definition.name,'stackable_material',r.tier]);
  await db.query('delete from eq2_starter_qa.balances where character_id=$1',[p.characterId]);
  for(const r of rows.filter(r=>r.assemblyUnits>0))await db.query('insert into eq2_starter_qa.balances values($1,$2,$3)',[p.characterId,r.id,r.assemblyUnits]);
  let clock=2000,gold=1000000000,smith=xp,tailor=xp;
  const outcomes=[];
  for(const {terms:t} of stage.recipes){
   const requestId='assembly:'+t.pieceId,accepted=await reserveCoreAssemblyQA(db,catalogue,p,{recipeId:t.recipeId,requestId},clock,key);
   assert.equal(accepted.replayed,false);assert.equal(accepted.finishesAtMs,clock+t.seconds*1000);
   const c=await claimCoreAssemblyQA(db,p,requestId,accepted.finishesAtMs,key);
   assert.equal(c.replayed,false);assert.equal(c.result.ownerCharacterId,p.characterId);assert(!c.result.mayMint&&!c.result.mayEquip);
   assert(coreRollCandidateConsistent(c.result.roll,catalogue.lookup(t.recipeId).identity));
   assert.equal(c.result.xpAwarded,t.xp);assert.equal(c.result.roll.tier,t.tier);
   gold-=t.gold;if(t.profession==='smithing')smith+=t.xp;else tailor+=t.xp;
   outcomes.push(c.result.candidateId);clock=accepted.finishesAtMs+1;
  }
  assert.equal(new Set(outcomes).size,469);
  assert(Object.values(await balances()).every(q=>q===0));
  const wallet=(await db.query('select gold::text,smithing_xp::text,tailoring_xp::text from eq2_starter_qa.training_wallets where character_id=$1',[p.characterId])).rows[0];
  assert.deepEqual(wallet,{gold:String(gold),smithing_xp:String(smith),tailoring_xp:String(tailor)});
  assert.equal(Number((await db.query('select count(*)::text as n from eq2_starter_qa.core_assembly_results')).rows[0].n),469);
  for(const id of stage.dungeonExclusiveIds)assert.equal(catalogue.lookup(id+'_FOUNDATION_REVIEW'),undefined);
  console.log('PASS: all 469 actual generated recipes reserved and claimed with synthetic stock; exact Gold/material/XP reconciliation and 29 dungeon exclusions');
 }finally{await db.close();rmSync(dir,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
