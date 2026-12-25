import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {scoutingProductionHandler,type AuthLookup} from '../scouting-production-handler';
import {scopedScoutingPool,scoutingAccountScopeSql,type RawPgPool} from '../scouting-production-scope';
import {SCOUTING_CLOSED_TTL_MS,SCOUTING_OPEN_TTL_MS,scoutingStatusCache} from '../scouting-status-cache';
import type {LocalJwtResult} from '../supabase-jwt-verify';
const alice='11111111-1111-4111-8111-111111111111',bob='22222222-2222-4222-8222-222222222222',hero='33333333-3333-4333-8333-333333333333';
const LOGIN='veldryn_scouting_production_login',ROLE='veldryn_scouting_production';

async function cache(){
 let clock=0,reads=0,answer=true,fail=false;
 const read=async()=>{reads++;await null;if(fail)throw Error('database_unavailable');return answer;};
 const status=scoutingStatusCache(()=>clock);
 assert.deepEqual(await Promise.all(Array.from({length:100},()=>status(read))),Array(100).fill(true));
 assert.equal(reads,1,'100 calls share one database read');
 clock=SCOUTING_OPEN_TTL_MS-1;assert.equal(await status(read),true);assert.equal(reads,1);
 answer=false;clock=SCOUTING_OPEN_TTL_MS;assert.equal(await status(read),false,'closing is shown after at most 60 seconds');
 answer=true;clock+=SCOUTING_CLOSED_TTL_MS-1;assert.equal(await status(read),false);
 clock+=1;assert.equal(await status(read),true,'opening is shown after at most 10 seconds');
 fail=true;clock+=SCOUTING_OPEN_TTL_MS;const before=reads;
 await assert.rejects(status(read),/database_unavailable/);await assert.rejects(status(read),/database_unavailable/);
 assert.equal(reads,before+2,'an error is asked again by the next call');
 fail=false;assert.equal(await status(read),true);
}

async function main(){
 await cache();
 for(const bad of ['',"x' or true --",alice+"'",alice.slice(1)])assert.throws(()=>scoutingAccountScopeSql(bad),/scouting_production_account/);
 // The real transaction bridge on PostgreSQL, as the restricted login role used in production.
 const db=new PGlite(),log:string[]=[];
 await db.exec(`create schema private;create role ${LOGIN} login;create role ${ROLE};grant ${ROLE} to ${LOGIN};
  create table private.scouting_hosted_cutover_v1(singleton boolean primary key,phase text,gates_passed boolean);
  create table public.scouting_runtime_config_v1(singleton boolean primary key,released boolean,policy_version text);
  insert into private.scouting_hosted_cutover_v1 values(true,'scouting',true);insert into public.scouting_runtime_config_v1 values(true,true,'full-scouting-hosted-v1');
  create function private.scouting_production_account_v1() returns uuid language sql stable as $$select nullif(current_setting('veldryn.scouting_account_id',true),'')::uuid$$;
  grant usage on schema private to ${ROLE};grant select on private.scouting_hosted_cutover_v1,public.scouting_runtime_config_v1 to ${ROLE};
  grant select,update on public.scouting_runtime_config_v1 to ${LOGIN};`);
 let down=false;const released:unknown[]=[];
 // PGlite has one session. Handing it out one owner at a time makes it behave like a pool of one.
 let free:Promise<void>=Promise.resolve();
 const raw:RawPgPool={async connect(){
  if(down)throw Error('connect_failed');
  const turn=free;let done!:()=>void;free=new Promise(resolve=>{done=resolve;});await turn;
  return {async query(sql,params){
   log.push(sql);
   if(params?.length)return db.query(sql,params);
   const results=await db.exec(sql),named=results.map(row=>({rows:row.rows,command:sql.split(' ')[0]}));
   return named.length===1?named[0]:named;
  },release(discard){released.push(discard);void db.exec('rollback').then(done,done);}};
 }};
 const scopeOf=async(account:string)=>{
  const c=await scopedScoutingPool(raw,account).connect();
  try{
   await c.query('BEGIN');
   const inside=(await c.query("select current_user::text as role,private.scouting_production_account_v1()::text as account")).rows[0];
   await c.query('COMMIT');
   const after=(await c.query("select current_user::text as role,current_setting('veldryn.scouting_account_id',true) as account")).rows[0];
   return {inside,after};
  }finally{c.release(false);}
 };
 const wrong=await scopedScoutingPool(raw,alice).connect();
 await assert.rejects(Promise.resolve(wrong.query('BEGIN')),/scouting_production_login_identity/,'any other login is refused');wrong.release(true);await free;
 await db.exec('set session authorization '+LOGIN);log.length=0;
 for(const account of [alice,bob])assert.deepEqual(await scopeOf(account),{inside:{role:ROLE,account},after:{role:LOGIN,account:''}},'role and account end with the transaction');
 assert.deepEqual(log.slice(0,2),['BEGIN',scoutingAccountScopeSql(alice)],'one message after BEGIN instead of three');

 let clock=0,authCalls=0,auth:(header:string)=>AuthLookup=header=>header==='Bearer alice'?{accountId:alice}:header==='Bearer bob'?{accountId:bob}:'invalid';
 let local:(token:string)=>LocalJwtResult=token=>token==='alice'?{accountId:alice}:token==='bob'?{accountId:bob}:'invalid';
 const handler=scoutingProductionHandler({pool:{forAccount:account=>scopedScoutingPool(raw,account)},now:()=>clock,
  authenticate:async header=>{authCalls++;return auth(header);},verifyLocally:async token=>local(token)});
 const call=(path:string,token?:string,init:RequestInit={})=>handler(new Request('https://x.test/functions/v1/scouting'+path,{...init,headers:{'x-app-version':'2.0.6','content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})}}));
 const answer=async(response:Promise<Response>)=>{const r=await response;return [r.status,await r.json()];};
 const gateReads=()=>log.filter(sql=>sql.includes('cross join public.scouting_runtime_config_v1')).length;
 let before=gateReads();
 const many=await Promise.all(Array.from({length:100},(_,i)=>answer(call('/scouting/status',i%2?'alice':'bob'))));
 assert.ok(many.every(row=>row[0]===200&&(row[1] as {available:boolean}).available===true));
 assert.equal(gateReads(),before+1,'two accounts and 100 calls share one database read');
 assert.equal(authCalls,0,'status does not call Auth');
 // Order of refusals, before any database work.
 assert.deepEqual(await answer(call('/scouting/status')),[401,{code:'AUTH_REQUIRED'}]);
 assert.deepEqual(await answer(call('/scouting/status','mallory')),[401,{code:'AUTH_REQUIRED'}]);
 assert.deepEqual(await answer(call('/scouting/status?x=1','alice')),[400,{code:'INVALID_REQUEST'}]);
 assert.deepEqual(await answer(call('/scouting/status','alice',{method:'POST',body:'{}'})),[400,{code:'INVALID_REQUEST'}]);
 assert.deepEqual(await answer(call('/scouting/other','alice')),[404,{code:'NOT_FOUND'}]);
 assert.equal((await handler(new Request('https://x.test/scouting/scouting/status',{headers:{authorization:'Bearer alice'}}))).status,426);
 // Undecided locally: Auth decides, as before.
 local=()=>'unknown';
 assert.equal((await call('/scouting/status','alice')).status,200);assert.equal((await call('/scouting/status','mallory')).status,401);assert.equal(authCalls,2);
 auth=()=>'unavailable';assert.deepEqual(await answer(call('/scouting/status','alice')),[503,{code:'AUTH_UNAVAILABLE'}]);
 auth=header=>header==='Bearer alice'?{accountId:alice}:'invalid';
 // Closing while the shown answer is still remembered: writes stop at once.
 const dispatch=()=>answer(call('/scouting/dispatch?characterId='+hero,'alice',{method:'POST',body:JSON.stringify({kind:'route',routeId:'greenfields_trail',companionIds:['PET_001'],requestId:'request-0001'})}));
 const touchesSave=()=>log.some(sql=>sql.includes('online_game_states'));
 local=()=>({accountId:alice});const callsBefore=authCalls;
 const opened=await dispatch();assert.equal(opened[0],503,JSON.stringify(opened));assert.ok(touchesSave(),'an open gate lets the command reach the save');
 assert.equal(authCalls,callsBefore+1,'a write always asks Auth, whatever the local check says');
 await free;await db.exec("update public.scouting_runtime_config_v1 set released=false");log.length=0;
 assert.deepEqual(await answer(call('/scouting/status','alice')),[200,{available:true}]);
 assert.deepEqual(await dispatch(),[503,{code:'SCOUTING_RETRY_REQUIRED'}]);
 assert.ok(!touchesSave(),'a closed gate stops the command before the save');
 assert.equal((await call('/scouting?characterId='+hero,'alice')).status,503);assert.ok(!touchesSave());
 clock=SCOUTING_OPEN_TTL_MS;assert.deepEqual(await answer(call('/scouting/status','alice')),[200,{available:false}]);
 // A database fault is reported and not remembered.
 clock+=SCOUTING_CLOSED_TTL_MS;down=true;assert.deepEqual(await answer(call('/scouting/status','alice')),[503,{code:'SCOUTING_UNAVAILABLE'}]);
 down=false;assert.deepEqual(await answer(call('/scouting/status','alice')),[200,{available:false}]);
 await db.close();
 console.log('PASS scouting status: shared answer, local token check, Auth on every other route, immediate closing');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
