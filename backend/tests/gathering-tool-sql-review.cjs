/** Actual disposable PGlite persistence test. Never a remote DB. */
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const {disposableToolStoragePort}=require('../dist/online/backend/online/gathering-tool-sql-review.js');
const {reviewPersistedToolMigration}=require('../dist/online/backend/online/gathering-tool-migration-storage-review.js');
const {reviewToolReserveSwap}=require('../dist/online/backend/online/gathering-tool-storage-review.js');
const tool=key=>({id:'gtool:c1:'+key,itemId:'COPPER_PICKAXE',ownerCharacterId:'c1',sourceReceiptKey:key,createdAtMs:1000,rarity:'uncommon',quality:50,bonus:{stat:'speed',basisPoints:200}});
const a=tool('a'),b=tool('b'),box=()=>({stacks:[],capacity:40});
const initial={version:11,account:{craftedGatheringToolInstances:[a,b],premiumCurrencyBalance:42},character:{id:'c1',gold:75,equippedToolIds:{mining:a.itemId,woodcutting:'GREENWOOD_HATCHET'},equippedToolIdsByTier:{mining:{1:a.itemId}},equippedToolInstanceIdsByTier:{mining:{1:a.id}},savedToolIdsByTier:{mining:{1:b.itemId}},savedToolInstanceIdsByTier:{mining:{1:b.id}}},inventory:box(),bank:box(),overflow:box(),activity:null,otherCharacters:[{character:{id:'c2',equippedToolIds:{fishing:'REEDLINE_ROD'}},inventory:box(),overflow:box(),activity:null}]};
async function run(){
 const db=new PGlite();
 try{
 await db.exec(`
 create schema tool_custody_qa;
 create table tool_custody_qa.accounts(account_id text primary key,revision bigint not null check(revision>=0),owned_character_ids jsonb not null,state jsonb not null);
 create table tool_custody_qa.receipts(account_id text not null references tool_custody_qa.accounts,request_id text not null,receipt jsonb not null,primary key(account_id,request_id),check(receipt->>'accountId'=account_id),check(receipt->>'requestId'=request_id),check(receipt->>'qaOnly'='true'));
 create table tool_custody_qa.reservations(account_id text not null references tool_custody_qa.accounts,character_id text not null,instance_id text not null);
 `);
 await db.query('insert into tool_custody_qa.accounts values($1,7,$2::jsonb,$3::jsonb)',['qa-account',JSON.stringify(['c1','c2']),JSON.stringify(initial)]);
 let lostAck=false;
 // Single connection fixture; this is not a native concurrent PG17 test.
 const pool={connect:async()=>({query:async(sql,args)=>{const r=await db.query(sql,args?[...args]:[]);if(lostAck&&sql==='COMMIT'){lostAck=false;throw Error('lost_ack');}return r;},release(){}})};
 const port=disposableToolStoragePort(pool,true);
 const inspect=async()=>{const {rows:[r]}=await db.query('select revision::int,state,(select count(*)::int from tool_custody_qa.receipts) as receipts from tool_custody_qa.accounts where account_id=$1',['qa-account']);return r;};
 const before=await inspect();
 await db.query('insert into tool_custody_qa.reservations values($1,$2,$3)',['qa-account','c2','other']);
 await assert.rejects(reviewPersistedToolMigration('qa-account',7,port,true),/reservation_conflict/);
 assert.deepEqual(await inspect(),before);
 await db.exec('delete from tool_custody_qa.reservations');
 // Real database constraint fault after state UPDATE must roll it back.
 await db.exec("alter table tool_custody_qa.receipts add constraint qa_reject_migration check(request_id<>'tool-migration-v1')");
 await assert.rejects(reviewPersistedToolMigration('qa-account',7,port,true),/qa_reject_migration/);
 assert.deepEqual(await inspect(),before);
 await db.exec('alter table tool_custody_qa.receipts drop constraint qa_reject_migration');
 lostAck=true;await assert.rejects(reviewPersistedToolMigration('qa-account',7,port,true),/lost_ack/);
 const first=await reviewPersistedToolMigration('qa-account',7,port,true),after=await inspect();
 assert.equal(after.revision,8);assert.equal(after.receipts,1);assert.equal(first.rewardGranted,false);
 assert.deepEqual(after.state.character.equippedToolIdsByTier,{mining:{1:a.itemId},woodcutting:{1:'GREENWOOD_HATCHET'}});
 assert.deepEqual(after.state.otherCharacters[0].character.equippedToolIdsByTier,{fishing:{1:'REEDLINE_ROD'}});
 assert.deepEqual(after.state.account,initial.account);assert.equal(after.state.character.gold,75);
 assert.deepEqual(await reviewPersistedToolMigration('qa-account',7,port,true),first);
 assert.deepEqual(await inspect(),after);
 const swap={accountId:'qa-account',characterId:'c1',requestId:'swap-1',expectedRevision:8,skill:'mining',tier:1,activeInstanceId:a.id,reserveInstanceId:b.id};
 await reviewToolReserveSwap(swap,port,true);
 const swapped=await inspect();assert.equal(swapped.revision,9);assert.equal(swapped.receipts,2);assert.equal(swapped.state.character.equippedToolInstanceIdsByTier.mining[1],b.id);assert.equal(swapped.state.character.savedToolInstanceIdsByTier.mining[1],a.id);
 assert.deepEqual(await reviewPersistedToolMigration('qa-account',7,port,true),first);
 await assert.rejects(reviewPersistedToolMigration('qa-account',9,port,true),/receipt_conflict/);
 assert.deepEqual(await inspect(),swapped);
 await assert.rejects(reviewPersistedToolMigration('foreign',7,port,true),/missing_account/);
 assert.throws(()=>disposableToolStoragePort(pool),/disabled/);
 console.log('PASS: disposable PostgreSQL tool migration and reserve swap, atomic rollback, lost acknowledgment, persistent idempotency, reservation and foreign account denial');
 }finally{await db.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
