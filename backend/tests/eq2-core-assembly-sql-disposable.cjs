// Synthetic catalogue fixture for transaction tests; generated design hashes
// are verified separately in the economy workflow. No production authority.
const assert=require('node:assert/strict');
const {readFileSync,mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const build='../.equipment-v2-foundation-build/backend/src/server/';
const {coreDigest,loadDisabledCoreCatalogue,CORE_ASSEMBLY_VERSION}=require(build+'equipment/equipment-crafting-v2-core-catalogue.js');
const {reserveCoreAssemblyQA,claimCoreAssemblyQA,CORE_ASSEMBLY_RELEASED}=require(build+'equipment/equipment-crafting-v2-core-assembly-sql.js');
const {professionTotalXpForLevelV2}=require(build+'progression/v2/character-progression.js');
const key='disposable-test-key-not-a-production-secret-001';
const p={accountId:'qa-account',characterId:'qa-hero'};
const bps=['CITADEL','BLOODSTEEL','SHARDRUNNER','DAWNSPIRE'].map(x=>'EQ2_BP_RARE_T5_'+x);
const dungeonExclusiveIds=Array.from({length:29},(_,i)=>'EQ2_QA_DUNGEON_'+i);
const recipes=[],templates=[];
for(let i=0;i<469;i++){
 const pieceId='EQ2_QA_ASSEMBLY_'+i,blueprintId=i<20?bps[i%4]:null,tier=i<20?5:1;
 const terms={recipeId:pieceId+'_FOUNDATION_REVIEW',pieceId,tier,route:'foundation',profession:i<20?'smithing':'tailoring',professionLevel:i<20?46:1,craftCombatLevelRequired:0,wearLevelCandidate:tier===5?52:2,gold:100,xp:200,seconds:60,inputs:[{itemId:'COPPER_ORE',quantity:2},{itemId:i===21?'EQ2_QA_UNREGISTERED':'GREENWOOD_LOG',quantity:3}],blueprintRequired:!!blueprintId,blueprintId,rareSignatureIds:[]};
 const termsDigest=coreDigest(terms);
 recipes.push({version:CORE_ASSEMBLY_VERSION,terms,termsDigest,state:'STAGED_DISABLED',mayRegister:false,mayStart:false,mayClaim:false,mayMint:false});
 const t={template:{id:pieceId,name:'QA '+i,tier,slot:'helmet',role:'tank',material:'steel',profile:'defense_health'},baseStats:{attack:0,defense:10,hp:20},innate:blueprintId?[{stat:'max_hp_pct',unit:'relative_percent',value:3,scaleWithRarityOrQuality:false,blockers:[]}]:[],recipeTermsDigest:termsDigest,blueprintId,wearLevelCandidate:terms.wearLevelCandidate,mayRegister:false,mayMint:false,mayEquip:false,combatReady:false};
 templates.push({...t,templateDigest:coreDigest(t)});
}
const stage={schema:CORE_ASSEMBLY_VERSION,status:'STAGED_DISABLED_NOT_AUTHORIZED',releaseEnabled:false,mayRegister:false,mayMint:false,recipes,dungeonExclusiveIds};
const candidateDigest=coreDigest(stage);
const templ={version:'eq2-complete-template-candidates-v1',status:stage.status,rollPolicy:'eq2-core-roll-candidate-v1',recipeCandidateDigest:candidateDigest,releaseEnabled:false,templates,dungeonExclusiveIds};
const templateDigest=coreDigest(templ),expected={recipeDigest:candidateDigest,templateDigest};
const stageText=JSON.stringify({...stage,candidateDigest}),templateText=JSON.stringify({...templ,templateCatalogueDigest:templateDigest});
const catalogue=loadDisabledCoreCatalogue(stageText,templateText,expected);
assert.equal(catalogue.count,469);assert.equal(CORE_ASSEMBLY_RELEASED,false);
assert.throws(()=>loadDisabledCoreCatalogue(stageText,templateText,{...expected,recipeDigest:'0'.repeat(64)}),/digest_mismatch/);
assert.throws(()=>loadDisabledCoreCatalogue(stageText.replace('"gold":100','"gold":1'),templateText,expected),/digest_mismatch/);
const dir=mkdtempSync(join(tmpdir(),'eq2-assembly-'));
async function run(){
 let db=new PGlite(dir);
 try{
  await db.exec(readFileSync(join(__dirname,'fixtures/eq2-starter-materials/disposable-ledger.sql'),'utf8'));
  await db.exec("insert into eq2_starter_qa.accounts values ('qa-account',1),('qa-other',1); insert into eq2_starter_qa.characters values ('qa-hero','qa-account'),('qa-alt','qa-account'),('qa-foreign','qa-other'); insert into eq2_starter_qa.training_wallets(character_id,gold,tailoring_xp) values ('qa-hero',10000,0)");
  await db.query("update eq2_starter_qa.training_wallets set smithing_xp=$1 where character_id='qa-hero'",[professionTotalXpForLevelV2(46)]);
  const seed=(item,q)=>db.query('insert into eq2_starter_qa.balances values($1,$2,$3) on conflict(character_id,material_id) do update set quantity=excluded.quantity',[p.characterId,item,q]);
  const bal=async item=>Number((await db.query('select quantity::text from eq2_starter_qa.balances where character_id=$1 and material_id=$2',[p.characterId,item])).rows[0]?.quantity??0);
  const wallet=async()=>Object.fromEntries(Object.entries((await db.query("select gold::text,smithing_xp::text,tailoring_xp::text from eq2_starter_qa.training_wallets where character_id='qa-hero'")).rows[0]).map(([k,v])=>[k,Number(v)]));
  const reserve=(i,requestId,now=1000)=>reserveCoreAssemblyQA(db,catalogue,p,{recipeId:recipes[i].terms.recipeId,requestId},now,key);
  const claim=(requestId,now=61000,k=key)=>claimCoreAssemblyQA(db,p,requestId,now,k);
  await seed('COPPER_ORE',20);await seed('GREENWOOD_LOG',2);
  const pre=await wallet();
  await assert.rejects(()=>reserve(0,'rare-no-bp'),/blueprint_not_owned/);
  await db.query("insert into eq2_starter_qa.core_learned_blueprints(account_id,blueprint_id,source_receipt_id) values ('qa-other',$1,'foreign-proof')",[bps[0]]);
  await assert.rejects(()=>reserve(0,'rare-foreign-bp'),/blueprint_not_owned/);
  await assert.rejects(()=>reserve(20,'short'),/insufficient_material/);
  await assert.rejects(()=>reserve(21,'unregistered'),/unregistered_material/);
  assert.equal(await bal('COPPER_ORE'),20);assert.equal(await bal('GREENWOOD_LOG'),2);assert.deepEqual(await wallet(),pre);
  await seed('GREENWOOD_LOG',30);
  await db.query("insert into eq2_starter_qa.core_learned_blueprints(account_id,blueprint_id,source_receipt_id) values ('qa-account',$1,'qa-only-proof')",[bps[0]]);
  const reservations=await Promise.all(Array.from({length:16},()=>reserve(0,'rare')));
  assert.equal(reservations.filter(r=>!r.replayed).length,1);assert.equal(await bal('COPPER_ORE'),18);assert.equal(await bal('GREENWOOD_LOG'),27);assert.equal((await wallet()).gold,9900);
  await assert.rejects(()=>reserve(20,'rare'),/request_collision/);
  await assert.rejects(()=>claim('rare',60999),/job_not_finished/);
  await assert.rejects(()=>claim('rare',61000,key+'wrong'),/entropy_key_mismatch/);
  await assert.rejects(()=>claimCoreAssemblyQA(db,{...p,characterId:'qa-alt'},'rare',61000,key),/invalid_accepted_contract/);
  const saved=await wallet();
  await db.exec("update eq2_starter_qa.training_wallets set smithing_xp=9007199254740991 where character_id='qa-hero'");
  await assert.rejects(()=>claim('rare'),/xp_overflow/);
  assert.equal((await db.query('select * from eq2_starter_qa.core_assembly_results')).rows.length,0);
  await db.query("update eq2_starter_qa.training_wallets set smithing_xp=$1 where character_id='qa-hero'",[saved.smithing_xp]);
  await db.close();db=new PGlite(dir);
  const claims=await Promise.all(Array.from({length:16},()=>claim('rare')));
  assert.equal(claims.filter(r=>!r.replayed).length,1);
  assert(claims.every(r=>JSON.stringify(r.result)===JSON.stringify(claims[0].result)));
  const result=claims[0].result;
  assert.equal(result.roll.tier,5);assert.equal(result.mayMint,false);assert.equal(result.mayEquip,false);assert.equal(result.innate[0].value,3);
  assert.equal((await wallet()).smithing_xp,saved.smithing_xp+200);assert.equal((await wallet()).tailoring_xp,0);
  const normal=await reserve(20,'normal',70000);await claim('normal',normal.finishesAtMs);
  assert.equal((await wallet()).tailoring_xp,200);
  assert.equal((await db.query('select * from eq2_starter_qa.core_assembly_results')).rows.length,2);
  console.log('PASS: disposable versioned assembly, exact blueprint ownership, material rollback, 16 retry reservations/claims, XP overflow, restart and disabled results');
 }finally{await db.close();rmSync(dir,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
