/** Disposable in-memory PostgreSQL engine integration, NEVER a remote connection.
 * Runs the actual compiled store + canonical Gold writer against fixture tables.
 * Minimal schema mirrors the review draft, not the complete staging schema.
 * No concurrency assertion here: existing independent PG17 tests cover CAS.
 */
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const {transactionalSoloRewardStoreV2}=require('../dist/server/combat/v2/solo-reward-transactional-store.js');
const {canonicalSoloGoldWritersReviewV2}=require('../dist/server/combat/v2/solo-reward-canonical-gold-review.js');
const {enemyV2SnapshotDigest:digest}=require('../dist/server/combat/v2/enemy-engine-authority.js');
const account='00000000-0000-4000-a000-000000000011';
const character='00000000-0000-4000-a000-000000000022';
const state={character:{id:character,gold:100,level:25,xp:300},account:{companionEssence:7},inventory:{stacks:[{itemId:'ORE',quantity:123}],gear:[{instanceId:'COPY_1'}]},bank:{stacks:[{itemId:'WOOD',quantity:9}]},otherCharacters:[{character:{id:'OTHER',gold:999}}]};
const policyId='qa-canonical-gold-only';
function receipt(encounterId,amount=17,extra=[]){
 const sourceKey='combat-v2:solo:'+encounterId;
 const grants=[{kind:'gold',resourceId:'gold',amount,grantSourceId:sourceKey+':0'},...extra.map((g,i)=>({...g,grantSourceId:sourceKey+':'+(i+1)}))];
 const body={schemaVersion:1,accountId:account,characterId:character,encounterId,sourceKey,snapshotDigest:'a'.repeat(64),outcomeDigest:'b'.repeat(64),policyId,grants,grantDigest:digest(grants)};
 return {...body,receiptDigest:digest(body)};
}
async function run(){
 const db=new PGlite();
 try{
 await db.exec(`
 create schema private;
 create table public.characters(id uuid primary key,account_id uuid not null,gold bigint not null check(gold>=0),updated_at timestamptz not null default now());
 create table public.character_wallets(character_id uuid primary key references public.characters(id),gold bigint not null check(gold>=0),updated_at timestamptz not null default now());
 create table public.online_game_states(account_id uuid primary key,character_id uuid not null references public.characters(id),revision bigint not null,state jsonb not null,updated_at timestamptz not null default now());
 create table private.combat_v2_solo_snapshots_v1(encounter_id text primary key,account_id uuid not null,character_id uuid not null,snapshot_digest text not null,payload jsonb not null);
 create table private.combat_v2_solo_reward_receipts_v1(encounter_id text primary key references private.combat_v2_solo_snapshots_v1(encounter_id),account_id uuid not null,character_id uuid not null,source_key text unique not null,snapshot_digest text not null,outcome_digest text not null,grant_digest text not null,receipt_digest text not null,policy_id text not null,receipt jsonb not null);
 create table private.combat_v2_canonical_gold_sources_review_v1(grant_source_id text primary key,account_id uuid not null,character_id uuid not null,amount bigint not null check(amount>0));
 create table private.reward_inbox_v1(id uuid primary key,account_id uuid not null,source_key text not null,source_kind text not null check(source_kind in ('party','guild','dungeon','gift','combat_v2_solo')),source_id uuid not null,title text not null,body text not null,attachments jsonb not null,claimed_at timestamptz,unique(account_id,source_key),check(source_kind<>'combat_v2_solo' or claimed_at is not null));
 `);
 await db.query('insert into public.characters(id,account_id,gold) values($1,$2,100)',[character,account]);
 await db.query('insert into public.character_wallets(character_id,gold) values($1,100)',[character]);
 await db.query('insert into public.online_game_states(account_id,character_id,revision,state) values($1,$2,9,$3::jsonb)',[account,character,JSON.stringify(state)]);
 for(const encounterId of ['QA_OK','QA_BAD_KIND','QA_INBOX_FAIL','QA_DRIFT','QA_LOST_ACK']){
  await db.query('insert into private.combat_v2_solo_snapshots_v1 values($1,$2,$3,$4,$5::jsonb)',[encounterId,account,character,'a'.repeat(64),JSON.stringify({snapshotDigest:'a'.repeat(64)})]);
 }
 let loseAck=false;
 const pool={connect:async()=>({query:async(sql,params)=>{const r=await db.query(sql,params?[...params]:[]);if(loseAck&&sql==='COMMIT'){loseAck=false;throw Error('synthetic_lost_ack');}return r;},release(){}})};
 const writers=canonicalSoloGoldWritersReviewV2(true);
 const store=transactionalSoloRewardStoreV2({pool,writers,approvedPolicyIds:[policyId]});
 const identity=id=>({accountId:account,characterId:character,encounterId:id});
 const inspect=async()=>{
  const {rows:[r]}=await db.query(`select w.gold::text as wallet,c.gold::text as character_gold,g.state,g.revision::text,(select count(*)::int from private.combat_v2_canonical_gold_sources_review_v1) as sources,(select count(*)::int from private.combat_v2_solo_reward_receipts_v1) as receipts,(select count(*)::int from private.reward_inbox_v1) as inbox from public.online_game_states g join public.characters c on c.id=g.character_id join public.character_wallets w on w.character_id=c.id`);
  return r;
 };
 const expected={...state,character:{...state.character,gold:117}};
 const r=receipt('QA_OK');
 assert.deepEqual(await store.commitOnce(identity('QA_OK'),r),r);
 assert.deepEqual(await store.load(identity('QA_OK')),r);
 assert.deepEqual(await store.commitOnce(identity('QA_OK'),receipt('QA_OK',77)),r,'immutable first award wins');
 const initial=await inspect();
 assert.deepEqual(initial,{wallet:'117',character_gold:'117',state:expected,revision:'10',sources:1,receipts:1,inbox:1});
 const {rows:[mail]}=await db.query('select source_kind,claimed_at is not null as paid,attachments from private.reward_inbox_v1');
 assert.deepEqual(mail,{source_kind:'combat_v2_solo',paid:true,attachments:[{kind:'gold',resourceId:'gold',name:'Gold',quantity:17}]});
 await assert.rejects(store.commitOnce(identity('QA_BAD_KIND'),receipt('QA_BAD_KIND',3,[{kind:'material',resourceId:'ORE',amount:5}])),/unsupported_grant/);
 assert.deepEqual(await inspect(),initial,'unsupported second grant rolls back first');
 // Force real database rejection after all Gold writes.
 await db.exec("alter table private.reward_inbox_v1 add constraint qa_inbox_failure check(source_key<>'combat-v2:solo:QA_INBOX_FAIL')");
 await assert.rejects(store.commitOnce(identity('QA_INBOX_FAIL'),receipt('QA_INBOX_FAIL',5)),/qa_inbox_failure/);
 assert.deepEqual(await inspect(),initial,'Inbox constraint rolls back balances, revision and source');
 await db.exec('update public.character_wallets set gold=118');
 await assert.rejects(store.commitOnce(identity('QA_DRIFT'),receipt('QA_DRIFT')),/gold_sources_conflict/);
 await db.exec('update public.character_wallets set gold=117');
 assert.deepEqual(await inspect(),initial,'no silent correction of preexisting Gold drift');
 loseAck=true;
 const lost=receipt('QA_LOST_ACK',7);
 await assert.rejects(store.commitOnce(identity('QA_LOST_ACK'),lost),/synthetic_lost_ack/);
 assert.deepEqual(await store.commitOnce(identity('QA_LOST_ACK'),lost),lost);
 assert.deepEqual(await inspect(),{wallet:'124',character_gold:'124',state:{...expected,character:{...expected.character,gold:124}},revision:'11',sources:2,receipts:2,inbox:2});
 assert.equal(await store.load({...identity('QA_OK'),accountId:character}),null);
 console.log('PASS: actual in-memory PostgreSQL canonical Gold + pinned store, exact asset conservation, rollback, receipt replay and lost ACK');
 }finally{await db.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
