// PGlite disposable database only. Never points at an external database.
const assert=require('node:assert/strict');
const {readFileSync,mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const root=join(__dirname,'../..');
const read=p=>JSON.parse(readFileSync(join(root,p),'utf8'));
const policy=read('docs/2-0/eq2-blueprint-discovery-review-v1.json');
const overlay=read('docs/2-0/eq2-rare-standalone-overlay-v1.json');
const currentPolicy=policy.blueprints.filter(b=>b.kind==='master'||overlay.items.some(x=>x.blueprintId===b.blueprintId));
const retired=policy.blueprints.filter(b=>!currentPolicy.includes(b));
assert.deepEqual(retired.map(b=>b.blueprintId).sort(),["EQ2_BP_T2_WOODLAND_MENDING","EQ2_BP_T3_AMBERGLASS_WARD","EQ2_BP_T3_MIRAGE_PRECISION"]);
const catalog=[...currentPolicy.map(b=>[b.blueprintId,b.tier,b.kind]),...overlay.items.filter(b=>b.kind==='new').map(b=>[b.blueprintId,b.tier,'individual'])];
assert.equal(catalog.length,19);assert.equal(new Set(catalog.map(x=>x[0])).size,19);
const gates=[...currentPolicy.flatMap(b=>b.pieceIds.map(id=>[id+'_FOUNDATION_REVIEW',id,b.blueprintId])),...overlay.items.filter(b=>b.kind==='new').map(b=>[b.pieceId+'_FOUNDATION_REVIEW',b.pieceId,b.blueprintId])];
assert.equal(gates.length,35);assert.equal(new Set(gates.map(g=>g[0])).size,35);
const dir=mkdtempSync(join(tmpdir(),'eq2-blueprint-'));
async function main(){
 let db=new PGlite(dir);
 const q=(s,p)=>db.query(s,p);
 const claim=async(a,c,s)=>(await q('select eq2_blueprint_qa.claim_award($1,$2,$3) as id',[a,c,s])).rows[0].id;
 const learn=async(a,c,copy,cmd,now=2000)=>(await q('select eq2_blueprint_qa.learn($1,$2,$3,$4,$5) as receipt',[a,c,copy,cmd,now])).rows[0].receipt;
 const seed=(source,a,c,bp)=>q('insert into eq2_blueprint_qa.awards values($1,$2,$3,$4)',[source,a,c,bp]);
 const location=async id=>(await q('select location from eq2_blueprint_qa.copies where id=$1',[id])).rows[0]?.location;
 const known=async(a,c,recipe)=>(await q('select eq2_blueprint_qa.has_recipe_knowledge($1,$2,$3) as known',[a,c,recipe])).rows[0].known;
 const count=async(a,bp)=>Number((await q('select count(*)::text as n from eq2_blueprint_qa.knowledge where account_id=$1 and blueprint_id=$2',[a,bp])).rows[0].n);
 try{
  for(const file of ['eq2-starter-materials/disposable-ledger.sql','eq2-blueprints/disposable-knowledge.sql'])await db.exec(readFileSync(join(__dirname,'fixtures',file),'utf8'));
  await db.exec("insert into eq2_starter_qa.accounts values ('A',1000),('B',1000),('inactive',null); insert into eq2_starter_qa.characters values ('hero','A'),('alt','A'),('other','B'),('disabled','inactive');");
  for(const row of catalog)await q('insert into eq2_blueprint_qa.catalogue values($1,$2,$3)',row);
  for(const row of gates)await q('insert into eq2_blueprint_qa.recipe_gates values($1,$2,$3)',row);
  const bp=catalog.find(r=>r[2]==='master')[0],bp2=catalog.find(r=>r[2]==='individual')[0];
  const masterRecipes=gates.filter(g=>g[2]===bp).map(g=>g[0]);assert(masterRecipes.length>1);
  const individualRecipe=gates.find(g=>g[2]===bp2)[0];
  for(const recipe of masterRecipes)assert.equal(await known('A','hero',recipe),false);
  for(const [s,a,c,b] of [['one','A','hero',bp],['two','A','alt',bp],['three','B','other',bp],['escrow','A','hero',bp2],['inactive','inactive','disabled',bp],['rollback','A','hero',bp2],['race1','A','hero',bp2],['race2','A','alt',bp2]])await seed(s,a,c,b);
  await assert.rejects(()=>seed('forged','A','hero','EQ2_BP_FAKE'),/foreign key/);
  for(const [i,b] of retired.entries())await assert.rejects(()=>seed('retired-'+i,'A','hero',b.blueprintId),/foreign key/);
  await assert.rejects(()=>claim('A','hero','missing'),/source_unavailable/);
  await assert.rejects(()=>claim('B','other','one'),/source_unavailable/);
  await assert.rejects(()=>claim('A','alt','one'),/source_unavailable/);
  await assert.rejects(()=>claim('inactive','disabled','inactive'),/foreign_or_inactive_character/);
  const claims=await Promise.all(Array.from({length:16},()=>claim('A','hero','one')));
  assert.equal(new Set(claims).size,1);const one=claims[0];
  const two=await claim('A','alt','two'),three=await claim('B','other','three'),escrow=await claim('A','hero','escrow');
  await q("update eq2_blueprint_qa.copies set location='escrow' where id=$1",[escrow]);
  await assert.rejects(()=>learn('A','hero',escrow,'escrow'),/copy_unavailable/);
  await assert.rejects(()=>learn('B','other',one,'theft'),/copy_unavailable/);
  await assert.rejects(()=>learn('A','other',one,'wrong-char'),/foreign_character/);
  await assert.rejects(()=>learn('A','hero',one,'early',1000),/not_activated/);
  const results=await Promise.all(Array.from({length:16},()=>learn('A','hero',one,'first')));
  assert.equal(results.filter(x=>!x.replayed).length,1);assert(results.every(x=>x.outcome==='learned'));
  assert.equal(await location(one),'learned');assert.equal(await count('A',bp),1);
  for(const recipe of masterRecipes){assert.equal(await known('A','hero',recipe),true);assert.equal(await known('A','alt',recipe),true);assert.equal(await known('B','other',recipe),false);assert.equal(await known('A','other',recipe),false);}
  assert.equal(await known('A','hero',individualRecipe),false);assert.equal(await known('A','hero','unknown_recipe'),false);
  await assert.rejects(()=>q('insert into eq2_blueprint_qa.knowledge values($1,$2,$3,$4)',['B',bp,one,2000]),/foreign key|unique/);
  await assert.rejects(()=>q("insert into eq2_blueprint_qa.copies values('forged-copy','two','B','B',$1,'inventory')",[bp]),/foreign key|unique/);
  assert.equal(await claim('A','hero','one'),one);assert.equal(await location(one),'learned');
  await assert.rejects(()=>learn('A','hero',two,'first'),/command_collision/);
  await assert.rejects(()=>learn('A','alt',one,'first'),/command_collision/);
  const duplicate=await learn('A','alt',two,'duplicate');
  assert.equal(duplicate.outcome,'already_known');assert.equal(await location(two),'inventory');assert.equal(await count('A',bp),1);
  assert.equal((await learn('B','other',three,'first')).outcome,'learned');assert.equal(await count('B',bp),1);
  // Failure after the knowledge insert and copy update must roll back both.
  const rollback=await claim('A','hero','rollback');
  await db.exec("alter table eq2_blueprint_qa.learn_receipts add constraint qa_injected_failure check(command_id<>'fail')");
  await assert.rejects(()=>learn('A','hero',rollback,'fail'),/qa_injected_failure/);
  assert.equal(await location(rollback),'inventory');assert.equal(await count('A',bp2),0);
  await db.exec('alter table eq2_blueprint_qa.learn_receipts drop constraint qa_injected_failure');
  const race1=await claim('A','hero','race1'),race2=await claim('A','alt','race2');
  const race=await Promise.all([learn('A','hero',race1,'race1'),learn('A','alt',race2,'race2')]);
  assert.deepEqual(race.map(r=>r.outcome).sort(),['already_known','learned']);assert.equal(await count('A',bp2),1);
  assert.deepEqual((await Promise.all([location(race1),location(race2)])).sort(),['inventory','learned']);
  // Privileged fixture transfer only, not a market settlement implementation.
  await q("update eq2_blueprint_qa.copies set account_id='B' where id=$1 and location='inventory'",[rollback]);
  await assert.rejects(()=>learn('A','hero',rollback,'sold'),/copy_unavailable/);
  assert.equal(await claim('A','hero','rollback'),rollback);
  assert.equal((await learn('B','other',rollback,'bought')).outcome,'learned');
  assert.equal(await count('B',bp2),1);
  await assert.rejects(()=>q("update eq2_blueprint_qa.copies set account_id='A' where id=$1",[rollback]),/foreign key/);
  await db.close();db=new PGlite(dir);
  assert.equal((await learn('A','hero',one,'first')).replayed,true);
  assert.equal((await learn('A','alt',two,'duplicate')).replayed,true);assert.equal(await location(two),'inventory');
  assert.equal(await count('A',bp),1);assert.equal(await count('A',bp2),1);
  assert.equal(await known('A','alt',individualRecipe),true);
  for(const recipe of masterRecipes)assert.equal(await known('A','alt',recipe),true);
  // No public schema or function access.
  await db.exec('create role qa_untrusted; set role qa_untrusted');
  try{await assert.rejects(()=>q('select * from eq2_blueprint_qa.copies'),/permission denied/);await assert.rejects(()=>learn('A','hero',two,'forged'),/permission denied/);}finally{await db.exec('reset role');}
  console.log('PASS: 19 retained catalogue identities, three retired blueprints rejected, exact custody, duplicate preservation, 16 retries, rollback, alternate-character and restart persistence; no live grants');
 }finally{await db.close();rmSync(dir,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
