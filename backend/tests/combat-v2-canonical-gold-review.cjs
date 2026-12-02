// Synthetic disposable PGlite PostgreSQL engine; no external DB connection.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const {transactionalSoloRewardStoreV2}=require('../dist/server/combat/v2/solo-reward-transactional-store.js');
const {enemyV2SnapshotDigest}=require('../dist/server/combat/v2/enemy-engine-authority.js');
const accountId='00000000-0000-4000-a000-000000000011';
const characterId='00000000-0000-4000-a000-000000000022';
const otherId='00000000-0000-4000-a000-000000000033';
const snapshotDigest='a'.repeat(64),outcomeDigest='b'.repeat(64);
const policyId='fixture-gold-review';
const scope=(encounterId)=>({encounterId,accountId,characterId});
function receipt(s,amount=7,kind='gold',resourceId='gold'){
 const sourceKey='combat-v2:solo:'+s.encounterId;
 const grants=[{kind,resourceId,amount,grantSourceId:sourceKey+':0'}];
 const body={schemaVersion:1,...s,sourceKey,snapshotDigest,outcomeDigest,policyId,grants,grantDigest:enemyV2SnapshotDigest(grants)};
 return {...body,receiptDigest:enemyV2SnapshotDigest(body)};
}
async function run(){
 const db=new PGlite();
 try{
  await db.exec(`
   create schema private;
   create table public.characters(id uuid primary key,account_id uuid not null,gold bigint not null,updated_at timestamptz);
   create table public.character_wallets(character_id uuid primary key,gold bigint not null,updated_at timestamptz);
   create table public.online_game_states(account_id uuid primary key,character_id uuid not null,state jsonb not null,revision bigint not null,updated_at timestamptz);
   create table private.combat_v2_solo_snapshots_v1(encounter_id text primary key,account_id uuid,character_id uuid,snapshot_digest text,payload jsonb,prepared_at timestamptz not null default clock_timestamp());
   create table private.combat_v2_solo_reward_receipts_v1(encounter_id text primary key,account_id uuid,character_id uuid,source_key text unique,snapshot_digest text,outcome_digest text,grant_digest text,receipt_digest text,policy_id text,receipt jsonb);
   create table private.qa_gold_inbox(source_key text primary key);
   create table private.qa_entitlements(account_id uuid primary key,vip boolean not null,vip_plus boolean not null);
   create function private.commerce_entitlements_v1(p_account_id uuid) returns table(vip boolean,vip_plus boolean)
   language sql stable as $$ select e.vip,e.vip_plus from private.qa_entitlements e where e.account_id=p_account_id $$;
   insert into private.qa_entitlements values ('${accountId}',false,false);
   create table private.reward_inbox_v1(id uuid primary key default gen_random_uuid(),account_id uuid not null,source_key text not null,source_kind text not null check(source_kind in ('party','guild','dungeon','gift')),source_id uuid not null,title text not null,body text not null,attachments jsonb not null,claimed_at timestamptz,unique(account_id,source_key));
   insert into public.characters values ('${characterId}','${accountId}',100),('${otherId}','${accountId}',50);
   insert into public.character_wallets values ('${characterId}',100),('${otherId}',50);
   insert into public.online_game_states values ('${accountId}','${characterId}','{"character":{"id":"${characterId}","gold":100},"inventory":{"capacity":2,"stacks":[]},"account":{"bondstones":12},"otherCharacters":[{"character":{"id":"${otherId}","gold":50}}]}',12);
  `);
  async function seed(s){
   await db.query('insert into private.combat_v2_solo_snapshots_v1(encounter_id,account_id,character_id,snapshot_digest,payload) values ($1,$2::uuid,$3::uuid,$4,$5::jsonb)',[s.encounterId,s.accountId,s.characterId,snapshotDigest,JSON.stringify({snapshotDigest})]);
  }
  async function state(){
   const {rows}=await db.query(`select c.gold::text as c,w.gold::text as w,s.state#>>'{character,gold}' as g,s.revision::text as rev,s.state->'otherCharacters' as parked,s.state->'inventory' as inventory,s.state->'account' as account
    from public.characters c join public.character_wallets w on w.character_id=c.id join public.online_game_states s on s.character_id=c.id`);
   return rows[0];
  }
  let failInbox=false,connections=0;
  const pool={async connect(){connections++;return {query:(q,p)=>db.query(q,p?[...p]:[]),release(){connections--;}}}};
  const writers={async applyGrant(){throw Error('generic writer must not run');},
   async appendInbox(tx,s,r){
    await tx.query('insert into private.qa_gold_inbox values ($1)',[r.sourceKey]);
    if(failInbox)throw Error('synthetic_inbox_failure');
    return {sourceKey:r.sourceKey,accountId:s.accountId,characterId:s.characterId};
   }};
  const store=transactionalSoloRewardStoreV2({pool,writers,approvedPolicyIds:[policyId],canonicalGoldReviewOnly:true});
  const first=scope('QA_GOLD_FIRST');await seed(first);
  const before=await state();
  const plan=receipt(first);
  assert.deepEqual(await store.commitOnce(first,plan),plan);
  const credited=await state();
  assert.deepEqual(credited,{...before,c:'107',w:'107',g:'107',rev:'13'});
  for(let i=0;i<16;i++)assert.deepEqual(await store.commitOnce(first,plan),plan);
  assert.deepEqual(await state(),credited);
  const rollback=scope('QA_GOLD_ROLLBACK');await seed(rollback);
  failInbox=true;
  await assert.rejects(store.commitOnce(rollback,receipt(rollback)),/synthetic_inbox_failure/);
  failInbox=false;
  assert.deepEqual(await state(),credited);
  assert.equal(await store.load(rollback),null);
  const {rows:inbox}=await db.query('select count(*)::text as n from private.qa_gold_inbox');
  assert.equal(inbox[0].n,'1');
  const parked={...scope('QA_GOLD_PARKED'),characterId:otherId};await seed(parked);
  const parkedPlan=receipt(parked);
  assert.deepEqual(await store.commitOnce(parked,parkedPlan),parkedPlan);
  const parkedCredit=await state();
  assert.deepEqual(parkedCredit,{...credited,rev:'14',parked:[{character:{id:otherId,gold:57}}]});
  const {rows:parkedRows}=await db.query('select c.gold::text as c,w.gold::text as w from public.characters c join public.character_wallets w on w.character_id=c.id where c.id=$1::uuid',[otherId]);
  assert.deepEqual(parkedRows,[{c:'57',w:'57'}]);
  assert.deepEqual(await store.commitOnce(parked,parkedPlan),parkedPlan);
  assert.deepEqual(await state(),parkedCredit);
  const missing={...scope('QA_GOLD_MISSING'),characterId:'00000000-0000-4000-a000-000000000044'};await seed(missing);
  await assert.rejects(store.commitOnce(missing,receipt(missing)),/currency_character_not_in_roster/);
  const duplicate=scope('QA_GOLD_DUPLICATE');await seed(duplicate);
  await db.query("update public.online_game_states set state=jsonb_set(state,'{otherCharacters}',(state->'otherCharacters')||(state->'otherCharacters'))");
  await assert.rejects(store.commitOnce(duplicate,receipt(duplicate)),/currency_invalid_roster/);
  await db.query("update public.online_game_states set state=jsonb_set(state,'{otherCharacters}',$1::jsonb)",[JSON.stringify(parkedCredit.parked)]);
  assert.deepEqual(await state(),parkedCredit);
  const essenceStore=transactionalSoloRewardStoreV2({pool,writers,approvedPolicyIds:[policyId],canonicalEssenceReviewOnly:true});
  assert.throws(()=>transactionalSoloRewardStoreV2({pool,writers,approvedPolicyIds:[policyId],canonicalGoldReviewOnly:true,canonicalEssenceReviewOnly:true}),/currency_review_modes_conflict/);
  const essence={...scope('QA_ESSENCE'),characterId:otherId};await seed(essence);
  const essencePlan=receipt(essence,19,'companion_essence','essence');
  assert.deepEqual(await essenceStore.commitOnce(essence,essencePlan),essencePlan);
  const essenceCredit=await state();
  assert.deepEqual(essenceCredit,{...parkedCredit,rev:'15',account:{bondstones:12,companionEssence:19}});
  assert.deepEqual(await essenceStore.commitOnce(essence,essencePlan),essencePlan);
  assert.deepEqual(await state(),essenceCredit);
  const essenceRollback=scope('QA_ESSENCE_ROLLBACK');await seed(essenceRollback);
  failInbox=true;
  await assert.rejects(essenceStore.commitOnce(essenceRollback,receipt(essenceRollback,5,'companion_essence','essence')),/synthetic_inbox_failure/);
  failInbox=false;
  assert.equal(await essenceStore.load(essenceRollback),null);
  await assert.rejects(essenceStore.commitOnce(essenceRollback,receipt(essenceRollback,1000000000,'companion_essence','essence')),/essence_review_balance_limit/);
  await assert.rejects(essenceStore.commitOnce(essenceRollback,receipt(essenceRollback)),/essence_review_requires_single_canonical_grant/);
  assert.deepEqual(await state(),essenceCredit);
  const mixed=scope('QA_GOLD_OTHER_RESOURCE');await seed(mixed);
  await assert.rejects(store.commitOnce(mixed,receipt(mixed,7,'material','ore')),/gold_review_requires_single_canonical_grant/);
  await assert.rejects(store.commitOnce(mixed,receipt(mixed,Number.MAX_SAFE_INTEGER)),/gold_overflow/);
  assert.deepEqual(await state(),essenceCredit);
  const materialStore=transactionalSoloRewardStoreV2({pool,writers,approvedPolicyIds:[policyId],canonicalMaterialReviewOnly:true,canonicalClaimedHistoryReviewOnly:true});
  assert.throws(()=>transactionalSoloRewardStoreV2({pool,writers,approvedPolicyIds:[policyId],canonicalClaimedHistoryReviewOnly:true}),/history_requires_canonical_review_mode/);
  const dust=scope('QA_DUST');await seed(dust);
  const dustPlan=receipt(dust,99998,'material','GEM_DUST');
  assert.deepEqual(await materialStore.commitOnce(dust,dustPlan),dustPlan);
  const dustCredit=await state();
  assert.deepEqual(dustCredit,{...essenceCredit,rev:'16',inventory:{capacity:2,stacks:[{itemId:'GEM_DUST',quantity:99998}]}});
  const dust2=scope('QA_DUST_2');await seed(dust2);
  const dustPlan2=receipt(dust2,3,'material','GEM_DUST');
  assert.deepEqual(await materialStore.commitOnce(dust2,dustPlan2),dustPlan2);
  const dustCredit2=await state();
  assert.deepEqual(dustCredit2,{...dustCredit,rev:'17',inventory:{capacity:2,stacks:[{itemId:'GEM_DUST',quantity:99999},{itemId:'GEM_DUST',quantity:2}]}});
  assert.deepEqual(await materialStore.commitOnce(dust2,dustPlan2),dustPlan2);
  assert.deepEqual(await state(),dustCredit2);
  const {rows:history}=await db.query("select source_key,source_kind,attachments,claimed_at is not null as claimed,body from private.reward_inbox_v1 order by source_key");
  assert.equal(history.length,2);
  assert.ok(history.every(row=>row.source_kind==='gift'&&row.claimed&&row.attachments.length===0));
  assert.ok(history.some(row=>row.source_key===dustPlan2.sourceKey&&row.body.includes(dustPlan2.receiptDigest)));
  const dustFull=scope('QA_DUST_FULL');await seed(dustFull);
  await assert.rejects(materialStore.commitOnce(dustFull,receipt(dustFull,1,'material','GEM_DUST')),/material_inventory_full_no_verified_overflow/);
  await assert.rejects(materialStore.commitOnce(dustFull,receipt(dustFull,1,'material','ore')),/material_review_requires_single_dust_grant/);
  const dustParked={...scope('QA_DUST_PARKED'),characterId:otherId};await seed(dustParked);
  await assert.rejects(materialStore.commitOnce(dustParked,receipt(dustParked,1,'material','GEM_DUST')),/material_review_active_character_required/);
  assert.equal(await materialStore.load(dustFull),null);
  assert.deepEqual(await state(),dustCredit2);
  // A pre-existing unrelated history row must roll back a new Gold credit.
  const historyCollision=scope('QA_HISTORY_COLLISION');await seed(historyCollision);
  const historyPlan=receipt(historyCollision);
  const realHistoryGold=transactionalSoloRewardStoreV2({pool,writers,approvedPolicyIds:[policyId],canonicalGoldReviewOnly:true,canonicalClaimedHistoryReviewOnly:true});
  await db.query("insert into private.reward_inbox_v1(account_id,source_key,source_kind,source_id,title,body,attachments) values ($1::uuid,$2,'gift',gen_random_uuid(),'existing','existing','[]'::jsonb)",[accountId,historyPlan.sourceKey]);
  await assert.rejects(realHistoryGold.commitOnce(historyCollision,historyPlan),/duplicate key/i);
  assert.equal(await realHistoryGold.load(historyCollision),null);
  assert.deepEqual(await state(),dustCredit2);
  // New routing review: bank, overflow, authoritative capacity, preservation and expiry.
  await db.query("update public.online_game_states set state=state||$1::jsonb",[JSON.stringify({
   bank:{capacity:1,stacks:[],gold:17},overflow:{stacks:[],expiresAtMs:null},
  })]);
  const routing=transactionalSoloRewardStoreV2({pool,writers,approvedPolicyIds:[policyId],canonicalMaterialReviewOnly:true,canonicalMaterialRoutingReviewOnly:true,canonicalClaimedHistoryReviewOnly:true});
  const locations=async()=>(await db.query("select state->'inventory' as inventory,state->'bank' as bank,state->'overflow' as overflow,revision::text as revision from public.online_game_states")).rows[0];
  const routed1=scope('QA_ROUTED_BANK');await seed(routed1);
  const rp1=receipt(routed1,9,'material','COPPER_ORE');
  await routing.commitOnce(routed1,rp1);
  const bankCredit=await locations();
  assert.deepEqual(bankCredit.bank,{capacity:1,stacks:[{itemId:'COPPER_ORE',quantity:9}],gold:17});
  assert.deepEqual(bankCredit.inventory,dustCredit2.inventory);
  const routed2=scope('QA_ROUTED_OVERFLOW');await seed(routed2);
  const rp2=receipt(routed2,11,'material','GREENWOOD_LOG');
  await routing.commitOnce(routed2,rp2);
  const overflowCredit=await locations();
  assert.deepEqual(overflowCredit.overflow.stacks,[{itemId:'GREENWOOD_LOG',quantity:11}]);
  assert.ok(overflowCredit.overflow.expiresAtMs>Date.now()+71*60*60*1000);
  assert.deepEqual(await routing.commitOnce(routed2,rp2),rp2);
  assert.deepEqual(await locations(),overflowCredit);
  await db.query("update public.online_game_states set state=jsonb_set(state,'{overflow,expiresAtMs}','1'::jsonb)");
  const expired=await locations(),routed3=scope('QA_ROUTED_EXPIRED');await seed(routed3);
  await assert.rejects(routing.commitOnce(routed3,receipt(routed3,1,'material','MOSS_FIBER')),/routing_expired_overflow_requires_cleanup/);
  assert.deepEqual(await locations(),expired);
  assert.equal(await routing.load(routed3),null);
  // Real commerce projection, not untrusted saved entitlement flags.
  await db.query("update private.qa_entitlements set vip=true,vip_plus=true");
  const routed4=scope('QA_ROUTED_VIP');await seed(routed4);
  await routing.commitOnce(routed4,receipt(routed4,7,'material','WOLF_PELT'));
  const vipCredit=await locations();
  assert.deepEqual(vipCredit.inventory.stacks,[...dustCredit2.inventory.stacks,{itemId:'WOLF_PELT',quantity:7}]);
  assert.deepEqual(vipCredit.overflow,expired.overflow);
  assert.deepEqual(vipCredit.bank,expired.bank);
  const bad=scope('QA_ROUTED_UNKNOWN');await seed(bad);
  await assert.rejects(routing.commitOnce(bad,receipt(bad,1,'material','UNKNOWN')),/material_review_requires_single_dust_grant/);
  assert.deepEqual(await locations(),vipCredit);
  // Parked-character storage is independent from active character storage.
  const parkedStorage={character:{id:otherId,gold:57},inventory:{capacity:1,stacks:[]},overflow:{stacks:[],expiresAtMs:null}};
  await db.query("update public.online_game_states set state=jsonb_set(state,'{otherCharacters}',$1::jsonb)",[JSON.stringify([parkedStorage])]);
  const parkedMat={...scope('QA_ROUTED_PARKED'),characterId:otherId};await seed(parkedMat);
  const pm=receipt(parkedMat,8,'material','COPPER_INGOT');
  await routing.commitOnce(parkedMat,pm);
  const parkedAfter=await state();
  assert.deepEqual(parkedAfter.parked,[{...parkedStorage,inventory:{capacity:1,stacks:[{itemId:'COPPER_INGOT',quantity:8}]}}]);
  assert.deepEqual(parkedAfter.inventory,vipCredit.inventory);
  assert.deepEqual(await routing.commitOnce(parkedMat,pm),pm);
  assert.deepEqual(await state(),parkedAfter);
  function bundle(s,entries){
   const sourceKey='combat-v2:solo:'+s.encounterId;
   const grants=entries.map(([kind,resourceId,amount],i)=>({kind,resourceId,amount,grantSourceId:sourceKey+':'+i}));
   const body={schemaVersion:1,...s,sourceKey,snapshotDigest,outcomeDigest,policyId,grants,grantDigest:enemyV2SnapshotDigest(grants)};
   return {...body,receiptDigest:enemyV2SnapshotDigest(body)};
  }
  assert.throws(()=>transactionalSoloRewardStoreV2({pool,writers,approvedPolicyIds:[policyId],canonicalMixedReviewOnly:true}),/mixed_review_requires_claimed_history/);
  const multi=transactionalSoloRewardStoreV2({pool,writers,approvedPolicyIds:[policyId],canonicalMixedReviewOnly:true,canonicalClaimedHistoryReviewOnly:true});
  const m=scope('QA_MIXED');await seed(m);
  const entries=[['gold','gold',13],['companion_essence','essence',5],['material','COPPER_INGOT',3],['material','BOAR_HIDE',4]];
  const mp=bundle(m,entries);
  assert.deepEqual(await multi.commitOnce(m,mp),mp);
  const afterMulti=await state();
  assert.deepEqual(afterMulti,{...parkedAfter,c:'120',w:'120',g:'120',rev:String(Number(parkedAfter.rev)+4),
   account:{...parkedAfter.account,companionEssence:24},
   inventory:{...parkedAfter.inventory,stacks:[...parkedAfter.inventory.stacks,{itemId:'COPPER_INGOT',quantity:3},{itemId:'BOAR_HIDE',quantity:4}]}});
  const {rows:mh}=await db.query('select body,attachments,claimed_at is not null as claimed from private.reward_inbox_v1 where source_key=$1',[mp.sourceKey]);
  assert.equal(mh.length,1);assert.ok(mh[0].claimed&&mh[0].attachments.length===0);
  assert.match(mh[0].body,/13 Gold, 5 Companion Essence, 3 Copper Ingot, 4 Boar Hide/);
  for(let i=0;i<16;i++)assert.deepEqual(await multi.commitOnce(m,mp),mp);
  assert.deepEqual(await state(),afterMulti);
  const noXp=scope('QA_MIXED_XP');await seed(noXp);
  await assert.rejects(multi.commitOnce(noXp,bundle(noXp,[['gold','gold',13],['skill_xp','combat',4]])),/mixed_review_unsupported_grant/);
  assert.deepEqual(await state(),afterMulti);
  // A later resource failure must undo earlier Gold and Essence writes.
  const late=scope('QA_MIXED_LATE_FAILURE');await seed(late);
  await assert.rejects(multi.commitOnce(late,bundle(late,[['gold','gold',5],['companion_essence','essence',1000000000]])),/essence_review_balance_limit/);
  assert.equal(await multi.load(late),null);
  assert.deepEqual(await state(),afterMulti);
  // History collision must undo the entire bundle, including the inventory grant.
  const mc=scope('QA_MIXED_HISTORY_COLLISION');await seed(mc);
  const mcp=bundle(mc,entries);
  await db.query("insert into private.reward_inbox_v1(account_id,source_key,source_kind,source_id,title,body,attachments) values ($1::uuid,$2,'gift',gen_random_uuid(),'existing','existing','[]'::jsonb)",[accountId,mcp.sourceKey]);
  await assert.rejects(multi.commitOnce(mc,mcp),/duplicate key/i);
  assert.equal(await multi.load(mc),null);
  assert.deepEqual(await state(),afterMulti);
  // Execute actual review DDL and deterministic all-character backfill.
  await db.exec('create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);');
  await db.query('insert into auth.users values ($1::uuid)',[accountId]);
  await db.exec(fs.readFileSync(path.resolve(__dirname,'../../docs/operations/sql-drafts/20261122_progression_v2_character_xp_REVIEW_ONLY.sql'),'utf8'));
  await db.exec(fs.readFileSync(path.resolve(__dirname,'../../docs/operations/sql-drafts/20261202_combined_class_skill_banks_REVIEW_ONLY.sql'),'utf8'));
  const {backfillSkillBanksReviewV2}=require('../dist/server/progression/v2/skill-bank-backfill-review.js');
  const {rows:privileges}=await db.query("select has_table_privilege('anon','private.character_skill_banks_v2','SELECT') as anon_read,has_table_privilege('authenticated','private.character_skill_banks_v2','UPDATE') as auth_write,has_table_privilege('authenticated','private.character_skill_bank_backfills_v2','SELECT') as audit_read");
  assert.deepEqual(privileges,[{anon_read:false,auth_write:false,audit_read:false}]);
  await db.exec('alter table public.characters add column class_id text');
  await db.query("update public.characters set class_id=case when id=$1::uuid then 'BASTION' else 'WAYFINDER' end",[characterId]);
  const discipline=(skillId)=>({skillId,xp:0,level:1});
  const oldActive={id:characterId,gold:120,level:10,xp:0,classId:'BASTION',classSkills:[discipline('guardcraft'),discipline('warding')]};
  const oldParked={...parkedAfter.parked[0],character:{...parkedAfter.parked[0].character,level:1,xp:0,classId:'WAYFINDER',classSkills:[discipline('marksmanship'),discipline('tracking')]},skills:[{skillId:'mining',xp:0,level:1},{skillId:'smithing',xp:0,level:100}]};
  const originalSkills=[{skillId:'mining',xp:0,level:1}];
  await db.query("update public.online_game_states set state=state||$1::jsonb",[JSON.stringify({character:oldActive,skills:originalSkills,otherCharacters:[oldParked]})]);
  const revision=Number((await state()).rev);
  const snapshot=async()=>(await db.query('select state,revision::text from public.online_game_states')).rows[0];
  const beforeMigration=await snapshot();
  await assert.rejects(backfillSkillBanksReviewV2(pool,accountId,revision),/disabled/);
  await assert.rejects(backfillSkillBanksReviewV2(pool,accountId,revision+1,true),/stale_save/);
  await db.query("update public.online_game_states set state=jsonb_set(state,'{otherCharacters,0,character}',(state#>'{otherCharacters,0,character}')-'classSkills')");
  await assert.rejects(backfillSkillBanksReviewV2(pool,accountId,revision,true),/unresolved_migration_policy/);
  assert.equal((await db.query('select count(*)::int as n from private.character_skill_banks_v2')).rows[0].n,0);
  await db.query('update public.online_game_states set state=$1::jsonb',[JSON.stringify(beforeMigration.state)]);
  const overallRows=async()=>(await db.query('select character_id::text,overall_character_xp::text as xp,progression_version from private.character_career_progress_v2 order by character_id')).rows;
  assert.deepEqual(await overallRows(),[]);
  await db.query("insert into private.character_career_progress_v2(character_id,overall_character_xp) values ($1::uuid,1)",[otherId]);
  await assert.rejects(backfillSkillBanksReviewV2(pool,accountId,revision,true),/existing_overall_bank_without_receipt/);
  assert.equal((await db.query('select count(*)::int as n from private.character_skill_banks_v2')).rows[0].n,0);
  await db.query('delete from private.character_career_progress_v2 where character_id=$1::uuid',[otherId]);
  const migration=await backfillSkillBanksReviewV2(pool,accountId,revision,true);
  const {overallTotalXpForLevelV2}=require('../dist/server/progression/v2/character-progression.js');
  const originalOverall=await overallRows();
  assert.equal(migration.version,2);
  assert.deepEqual(originalOverall,[{character_id:characterId,xp:String(overallTotalXpForLevelV2(10)),progression_version:1},{character_id:otherId,xp:String(overallTotalXpForLevelV2(100)),progression_version:1}]);
  assert.equal(overallTotalXpForLevelV2(100),1909050);
  const {rows:awards}=await db.query('select character_id::text,overall_character_xp_delta::text as xp,fingerprint from private.character_career_awards_v2 order by character_id');
  assert.deepEqual(awards,originalOverall.map(({character_id,xp})=>({character_id,xp,fingerprint:migration.receiptDigest})));
  assert.equal((await db.query("select has_table_privilege('authenticated','private.character_career_progress_v2','UPDATE') as allowed")).rows[0].allowed,false);
  assert.equal(migration.projection.characters.length,2);
  assert.deepEqual(await snapshot(),beforeMigration);
  assert.deepEqual(await backfillSkillBanksReviewV2(pool,accountId,revision,true),migration);
  assert.equal((await db.query('select count(*)::int as n from private.character_skill_bank_backfills_v2')).rows[0].n,1);
  const {readMasteryReviewV2,handlePrivateMasteryReadV2}=require('../dist/server/progression/v2/skill-bank-read-review.js');
  const principal='00000000-0000-4000-a000-000000000099';
  const deps={pool,enabled:()=>true,authenticate:async token=>token==='fixture'?{accountId}:null,eligible:async()=>true};
  await assert.rejects(readMasteryReviewV2(pool,accountId,characterId),/disabled/);
  assert.equal(await readMasteryReviewV2(pool,principal,characterId,true),null);
  const readInitial=await readMasteryReviewV2(pool,accountId,characterId,true);
  assert.deepEqual(readInitial,{characterId,...migration.projection.characters[0].combinedClassSkill.combined,bankRevision:0});
  assert.equal((await handlePrivateMasteryReadV2(deps,'Bearer fixture',{characterId})).status,200);
  assert.equal((await handlePrivateMasteryReadV2(deps,'Bearer bad',{characterId})).status,401);
  assert.equal((await handlePrivateMasteryReadV2(deps,'Bearer fixture',{characterId,accountId})).status,400);
  assert.equal((await handlePrivateMasteryReadV2({...deps,eligible:async()=>false},'Bearer fixture',{characterId})).status,404);
  const xpStore=transactionalSoloRewardStoreV2({pool,writers,approvedPolicyIds:[policyId],canonicalMixedReviewOnly:true,canonicalClaimedHistoryReviewOnly:true,canonicalXpBanksReviewOnly:true,reviewProfessionTargets:['mining']});
  const banks=async()=>(await db.query('select character_id::text,mastery,profession_xp,bank_revision::text from private.character_skill_banks_v2 order by character_id')).rows;
  const initialBanks=await banks(),legacyBefore=await state();
  const xpScope=scope('QA_XP_MIXED');await seed(xpScope);
  const xpPlan=bundle(xpScope,[['gold','gold',5],['skill_xp','class_combat',400],['skill_xp','profession:mining',210]]);
  assert.deepEqual(await xpStore.commitOnce(xpScope,xpPlan),xpPlan);
  const xpAfter=await banks();
  assert.equal(xpAfter[0].mastery.xp,400);assert.equal(xpAfter[0].mastery.level,2);
  assert.equal(xpAfter[0].profession_xp.mining,210);assert.equal(xpAfter[0].bank_revision,'2');
  const readAfter=await readMasteryReviewV2(pool,accountId,characterId,true);
  assert.equal(readAfter.xp,400);assert.equal(readAfter.bankRevision,2);
  assert.equal((await readMasteryReviewV2(pool,accountId,otherId,true)).xp,0);
  assert.deepEqual(await overallRows(),originalOverall);
  assert.deepEqual(xpAfter[1],initialBanks[1]);
  const goldAfter=await state();assert.equal(goldAfter.g,'125');assert.equal(goldAfter.rev,String(Number(legacyBefore.rev)+1));
  assert.deepEqual(goldAfter.parked,legacyBefore.parked);
  for(let i=0;i<16;i++)assert.deepEqual(await xpStore.commitOnce(xpScope,xpPlan),xpPlan);
  assert.deepEqual(await banks(),xpAfter);assert.deepEqual(await state(),goldAfter);
  assert.deepEqual(await backfillSkillBanksReviewV2(pool,accountId,revision,true),migration);
  assert.deepEqual(await banks(),xpAfter);
  await db.query('update private.character_career_progress_v2 set overall_character_xp=overall_character_xp+17 where character_id=$1::uuid',[characterId]);
  const earnedOverall=await overallRows();
  assert.deepEqual(await backfillSkillBanksReviewV2(pool,accountId,revision,true),migration);
  assert.deepEqual(await overallRows(),earnedOverall);
  const xpParked={...scope('QA_XP_PARKED'),characterId:otherId};await seed(xpParked);
  await xpStore.commitOnce(xpParked,receipt(xpParked,7,'skill_xp','class_combat'));
  const parkedXp=await banks();assert.equal(parkedXp[1].mastery.xp,7);assert.deepEqual(parkedXp[0],xpAfter[0]);
  assert.deepEqual(await state(),goldAfter);
  const pre=scope('QA_XP_PRE_CUTOVER');await seed(pre);
  await db.query("update private.combat_v2_solo_snapshots_v1 set prepared_at=now()-interval '1 day' where encounter_id=$1",[pre.encounterId]);
  await assert.rejects(xpStore.commitOnce(pre,receipt(pre,1,'skill_xp','class_combat')),/xp_review_bank_not_activated/);
  const wrong=scope('QA_XP_WRONG_TARGET');await seed(wrong);
  await assert.rejects(xpStore.commitOnce(wrong,receipt(wrong,1,'skill_xp','profession:fishing')),/mixed_review_unsupported_grant/);
  const xpLate=scope('QA_XP_LATE');await seed(xpLate);
  await assert.rejects(xpStore.commitOnce(xpLate,bundle(xpLate,[['gold','gold',5],['skill_xp','class_combat',1],['skill_xp','profession:mining',Number.MAX_SAFE_INTEGER]])),/profession_cap_exceeded/);
  assert.equal(await xpStore.load(xpLate),null);assert.deepEqual(await banks(),parkedXp);assert.deepEqual(await state(),goldAfter);
  const xpCollision=scope('QA_XP_HISTORY_COLLISION');await seed(xpCollision);
  const xcp=bundle(xpCollision,[['gold','gold',5],['skill_xp','class_combat',1]]);
  await db.query("insert into private.reward_inbox_v1(account_id,source_key,source_kind,source_id,title,body,attachments) values ($1::uuid,$2,'gift',gen_random_uuid(),'existing','existing','[]'::jsonb)",[accountId,xcp.sourceKey]);
  await assert.rejects(xpStore.commitOnce(xpCollision,xcp),/duplicate key/i);
  assert.deepEqual(await banks(),parkedXp);assert.deepEqual(await state(),goldAfter);
  // Transaction-local original gameplay commit plus Overall XP batch.
  await db.exec("create table public.server_action_receipts(account_id uuid,action text,idempotency_key text,response jsonb,primary key(account_id,action,idempotency_key))");
  const {settleOnlineCareerBatchSqlReviewV2}=require('../dist/server/progression/v2/online-career-batch-sql-review.js');
  const claimSegments=[
   {activity:{kind:'mining',targetId:'COPPER_VEIN',lastClaimAtMs:1000},reward:{xp:20,kills:0,elapsedSeconds:30}},
   {activity:{kind:'combat',targetId:'IRONWOOD_WOLF',lastClaimAtMs:31000},reward:{xp:150,kills:2,elapsedSeconds:45,combatEffort:{startsAtMs:31000,endsAtMs:70000}}}
  ];
  const originalBatch={originalClaimSegments:claimSegments,completedInstantCraft:null};
  const commandFor=(requestId,rev)=>{
   const base={accountId,requestId,requestHash:'a'.repeat(64),commandType:'claim',expectedGameRevision:rev,adminQa:false,beforeCharacterId:characterId,afterCharacterId:characterId};
   return {...base,gathering:{...base,expectedVersion:rev-1,segments:claimSegments,nodeCatalogue:[{nodeId:'COPPER_VEIN',skillId:'mining',unlockLevel:1}],ownerSkillLevels:{mining:2}},
     combat:{...base,originalCharacterId:characterId,committedCharacterId:characterId,combatLevel:10,monsters:[{id:'IRONWOOD_WOLF',level:7}],segments:claimSegments}};
  };
  let commitCalls=0;
  const commitPort=(command,wrongHash=false)=>async tx=>{
   commitCalls++;
   const current=await tx.query('update public.online_game_states set revision=revision+1 where account_id=$1::uuid returning state,revision::text',[accountId]);
   const result={accountId,state:current.rows[0].state,version:Number(current.rows[0].revision)};
   await tx.query("insert into public.server_action_receipts values ($1::uuid,'online_game_v1',$2,$3::jsonb)",[accountId,command.requestId,JSON.stringify({requestHash:wrongHash?'b'.repeat(64):command.requestHash,result})]);
  };
  const overallBefore=await overallRows(),batchBefore=await snapshot(),batchBanks=await banks();
  const cmd=commandFor('careerbatch001',Number(batchBefore.revision)+1);
  await assert.rejects(settleOnlineCareerBatchSqlReviewV2(pool,cmd,originalBatch,commitPort(cmd)),/disabled/);
  const applied=await settleOnlineCareerBatchSqlReviewV2(pool,cmd,originalBatch,commitPort(cmd),true);
  assert.deepEqual(applied,{status:'applied',overallXpAwarded:34,sourceCount:2});
  const overallAfter=await overallRows();assert.equal(Number(overallAfter[0].xp),Number(overallBefore[0].xp)+34);
  assert.deepEqual(overallAfter[1],overallBefore[1]);assert.deepEqual(await banks(),batchBanks);
  for(let i=0;i<16;i++)assert.deepEqual(await settleOnlineCareerBatchSqlReviewV2(pool,cmd,originalBatch,commitPort(cmd),true),{...applied,status:'replayed'});
  assert.equal(commitCalls,1);assert.deepEqual(await overallRows(),overallAfter);
  const batchAfter=await snapshot();
  const corrupt=commandFor('careerbatch002',Number(batchAfter.revision)+1);
  await assert.rejects(settleOnlineCareerBatchSqlReviewV2(pool,corrupt,originalBatch,commitPort(corrupt,true),true),/game_receipt_mismatch/);
  assert.deepEqual(await snapshot(),batchAfter);assert.deepEqual(await overallRows(),overallAfter);
  assert.equal((await db.query('select count(*)::int as n from public.server_action_receipts')).rows[0].n,1);
  assert.equal((await db.query('select count(*)::int as n from private.online_career_reward_sources_v2')).rows[0].n,2);
  assert.equal((await db.query("select count(*)::int as n from private.character_career_awards_v2 where source_kind<>'migration_backfill' and profession_xp_delta=0")).rows[0].n,2);
  await db.query("delete from private.character_career_awards_v2 where source_kind='combat_reward'");
  await assert.rejects(settleOnlineCareerBatchSqlReviewV2(pool,cmd,originalBatch,commitPort(cmd),true),/award_readback_mismatch/);
  assert.deepEqual(await overallRows(),overallAfter);
  await db.query('update public.character_wallets set gold=99 where character_id=$1::uuid',[characterId]);
  await assert.rejects(store.commitOnce(mixed,receipt(mixed)),/gold_projection_mismatch/);
  assert.equal((await state()).w,'99');
  assert.equal((await state()).g,'125');
  assert.equal(connections,0);
  console.log('PASS: actual SQL on disposable PGlite, active/parked Gold, account Essence, revision, 16 retries, Inbox rollback, duplicate roster, missing character, unsupported resource, overflow and drift rejection; material first-stack cap, claimed history, history conflict rollback; curated material bank/overflow, expired stock rejection and server VIP capacity; parked routing and mixed reward rollback/retry; private XP bank cutover, scoped target and atomic rollback');
 }finally{await db.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
