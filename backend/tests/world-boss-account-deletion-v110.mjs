/**
 * Account deletion removes every World Boss record of the account and nobody else's.
 *
 * Runs the World Boss block of the real manual deletion script
 * (docs/operations/account-deletion-manual-procedure.sql) on the real schema. The list of tables to check is read
 * from the schema itself, so a table added later with an account column fails here until the script covers it.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const schema=readFileSync(new URL('../supabase/migrations/20261224170100_world_boss_runtime_v110.sql',import.meta.url),'utf8');
const script=readFileSync(new URL('../../docs/operations/account-deletion-manual-procedure.sql',import.meta.url),'utf8');
const block=script.slice(script.indexOf('-- world-boss:begin'),script.indexOf('-- world-boss:end'));
assert.ok(block.includes('do $world_boss$')&&block.includes('$world_boss$;'),'the deletion script has its World Boss block');
assert.ok(script.indexOf('-- world-boss:end')<script.indexOf('delete from auth.users'),'World Boss records go before the account itself');
assert.match(script,/nspname in \('public','private','world_boss_v110'\)/,'the leftover scan covers the World Boss schema');

const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',E='EVT_1',D='a'.repeat(64);
const db=await PGlite.create();
// Before World Bosses are hosted the block does nothing and does not fail.
await db.exec("begin;create temporary table deletion_target on commit drop as select '"+A+"'::uuid as id;"+block+"commit;");
await db.exec('create role service_role;create role authenticated;create role anon;').catch(()=>{});
await db.exec(schema);
await db.query("insert into world_boss_v110.events(event_id,boss_id,starts_at_ms,ends_at_ms,shop_closes_at_ms,world_max_hp,remaining_hp) values($1,'hollowroot',1,2,3,1000,400)",[E]);
for(const id of [A,B]){
 await db.query("insert into world_boss_v110.accounts(event_id,account_id,doc) values($1,$2,'{}')",[E,id]);
 await db.query("insert into world_boss_v110.wallets(account_id,balance,doc) values($1,5,'{}')",[id]);
 await db.query("insert into world_boss_v110.rankings(event_id,account_id,display_name,attempts,credited_damage,impact,best_attempt_damage,reached_at_ms) values($1,$2,'Name',1,300,1,300,1)",[E,id]);
 await db.query("insert into world_boss_v110.replays(event_id,account_id,ordinal,replay) values($1,$2,1,'{}')",[E,id]);
 await db.query("insert into world_boss_v110.rosters(account_id,digest,event_id,snapshots) values($1,$2,$3,'{}')",[id,D,E]);
 await db.query("insert into world_boss_v110.grants(grant_key,account_id,event_id,grant_doc) values($1,$2,$3,'{}')",['g:'+id,id,E]);
}
await db.exec("begin;create temporary table deletion_target on commit drop as select '"+A+"'::uuid as id;"+block+"commit;");
const tables=(await db.query("select table_name from information_schema.columns where table_schema='world_boss_v110' and column_name='account_id' order by 1")).rows.map(r=>r.table_name);
assert.deepEqual(tables,['accounts','grants','rankings','replays','rosters','wallets'],'every table that holds account data is known to this test');
for(const table of tables){
 const count=async id=>Number((await db.query('select count(*)::int as n from world_boss_v110.'+table+' where account_id=$1',[id])).rows[0].n);
 assert.equal(await count(A),0,table+': the deleted account is gone');
 assert.equal(await count(B),1,table+': another account is untouched');
}
// The boss keeps the damage it took: that total names nobody.
assert.equal(Number((await db.query('select remaining_hp from world_boss_v110.events where event_id=$1',[E])).rows[0].remaining_hp),400);
console.log('world-boss-account-deletion-v110: PASS (6 tables, real deletion script block, real schema)');
