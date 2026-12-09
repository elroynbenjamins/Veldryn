import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {createScoutingHostedDatabaseCandidate}=require('../apps/mobile/.core-build/backend/online/scouting-hosted-db-candidate.js');
function fixture({wrongRole=false,commitUnknown=false,rollbackFails=false}={}){
 const calls=[],released=[];
 const client={async query(sql,params){calls.push([sql,params]);
  if(sql.startsWith('select current_user'))return {rows:[{role_name:wrongRole?'postgres':'veldryn_scouting_hosted_qa',login_name:'veldryn_scouting_hosted_login'}]};
  if(sql==='COMMIT'&&commitUnknown)throw Error('connection lost');
  if(sql==='ROLLBACK'&&rollbackFails)throw Error('connection lost');
  return {rows:sql==='select $1'?[{value:params[0]}]:[],command:sql};
 },release(discard){released.push(discard)}};
 let connects=0;
 const db=createScoutingHostedDatabaseCandidate({async connect(){connects++;return client}});
 return {db,calls,released,connects:()=>connects};
}
const good=fixture();
assert.equal(await good.db.transaction(async tx=>(await tx.query('select $1',[42])).rows[0].value),42);
assert.equal(good.connects(),1);
assert.deepEqual(good.calls.map(x=>x[0]),['BEGIN',"SET LOCAL statement_timeout = '10s'","SET LOCAL lock_timeout = '3s'",'select current_user::text as role_name,session_user::text as login_name','select $1','COMMIT']);
assert.deepEqual(good.released,[false]);
const rejected=fixture({wrongRole:true});
await assert.rejects(rejected.db.transaction(async()=>assert.fail('wrong identity reached work')),/scouting_database_identity/);
assert.equal(rejected.calls.at(-1)[0],'ROLLBACK');assert.deepEqual(rejected.released,[true]);
for(const rollbackFails of [false,true]){
 const failed=fixture({rollbackFails});
 await assert.rejects(failed.db.transaction(async tx=>{await tx.query('select $1',[1]);throw Error('injected write failure')}),/injected write failure/);
 assert.equal(failed.calls.at(-1)[0],'ROLLBACK');assert.deepEqual(failed.released,[true]);
}
const uncertain=fixture({commitUnknown:true});
await assert.rejects(uncertain.db.transaction(async()=>42),/scouting_commit_unconfirmed/);
assert.equal(uncertain.calls.at(-1)[0],'COMMIT');assert.equal(uncertain.connects(),1);assert.deepEqual(uncertain.released,[true]);
console.log('PASS hosted transaction bridge: pinned connection, parameter forwarding, role identity, rollback, uncertain commit, connection eviction');

const {scoutingHostedQaAvailable}=require('../apps/mobile/.core-build/backend/online/scouting-hosted-runtime-candidate.js');
const qaAccount='00000000-0000-4000-8000-000000000101';
for(const rows of [[{available:true}],[{available:false}],[{available:null}],[],[{available:true},{available:true}]]){
 const calls=[];
 const pool={async connect(){return {async query(sql,params){calls.push([sql,params]);if(sql.startsWith('select current_user'))return {rows:[{role_name:'veldryn_scouting_hosted_qa',login_name:'veldryn_scouting_hosted_login'}]};if(sql.includes('as available'))return {rows};return {rows:[],command:sql};},release(){}};}};
 assert.equal(await scoutingHostedQaAvailable(pool,qaAccount),rows.length===1&&rows[0].available===true);
 const probe=calls.find(([sql])=>sql.includes('as available'));
 assert.deepEqual(probe[1],[qaAccount]);
 for(const fence of ["q.phase='scouting'","g.phase='legacy'","not g.gates_passed","not r.released","explorationProgress","longTermAccountScopeId","q.account_id=$1"])assert.ok(probe[0].includes(fence));
 assert.equal(calls.at(-1)[0],'COMMIT');
}
console.log('PASS QA readiness requires scoped migrated save and dormant global gate');
