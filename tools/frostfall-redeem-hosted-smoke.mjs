// Deliberate, staging-only hosted acceptance; never run against production.
// Credentials belong in the local process environment, not this file or CI logs.
// Requires canonical pnpm --dir backend build:online and psql on the local machine.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {createRequire} from 'node:module';
const project='iqfmmpvwanvvmxcftfxw';
const url='https://'+project+'.supabase.co';
const endpoint=url+'/functions/v1/gameplay-qa-frostfall-redeem-b52f9cd93';
const require=createRequire(import.meta.url);
const {previewActivityReward}=require('../backend/dist/online/apps/mobile/src/core/game.js');
const service=process.env.FROSTFALL_STAGING_SERVICE_ROLE_KEY;
const anon=process.env.FROSTFALL_STAGING_ANON_KEY;
const dsn=process.env.FROSTFALL_STAGING_DB_URL;
assert.ok(process.env.FROSTFALL_STAGING_SMOKE==='1'&&service&&anon&&dsn,'Explicit staging-only opt-in and local credentials required');
const db=new URL(dsn);
assert.ok(['postgres:','postgresql:'].includes(db.protocol),'Expected PostgreSQL connection URL');
assert.ok(db.hostname==='db.'+project+'.supabase.co'||(db.hostname.endsWith('.pooler.supabase.com')&&decodeURIComponent(db.username)==='postgres.'+project),'Refusing non-staging database');
assert.ok(db.searchParams.get('sslmode')==='require'||db.searchParams.get('sslmode')==='verify-full','Use TLS for the database connection');
assert.ok(db.username&&db.password&&db.pathname==='/postgres','Expected explicit staging database credentials');
const dbEnv={PATH:process.env.PATH,HOME:process.env.HOME,PGHOST:db.hostname,PGPORT:db.port||'5432',PGUSER:decodeURIComponent(db.username),PGPASSWORD:decodeURIComponent(db.password),PGDATABASE:'postgres',PGSSLMODE:db.searchParams.get('sslmode'),PGCONNECT_TIMEOUT:'8'};
for(const [key,role] of [[service,'service_role'],[anon,'anon']]){
 const parts=key.split('.');
 assert.equal(parts.length,3,'Use the staging legacy JWT-form API key for this local acceptance script');
 const claims=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8'));
 assert.equal(claims.ref,project,'Refusing non-staging API credentials');
 assert.equal(claims.role,role,'Unexpected key role');
}
function sql(query){
 try{return execFileSync('psql',['-X','-v','ON_ERROR_STOP=1','-At','-c',query],{env:dbEnv,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();}
 catch{throw Error('Staging SQL failed; inspect local database permissions and migration state. No connection secrets logged.');}
}
async function request(path,method,body,token,key=anon){
 const r=await fetch(url+path,{method,headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(20000)});
 const data=await r.json().catch(()=>null);
 // Never print response bodies, passwords, bearer tokens or user metadata.
 return {status:r.status,data};
}
function ok(r,label){assert.ok(r.status>=200&&r.status<300,label+' HTTP '+r.status);return r.data;}
const ids=[],sessions=[];
async function fixture(label){
 const email='frostfall-smoke-'+label+'-'+randomUUID()+'@example.invalid';
 const password=randomBytes(32).toString('base64url')+'!9Aa';
 const result=ok(await request('/auth/v1/admin/users','POST',{email,password,email_confirm:true},service,service),'Create disposable account');
 const id=result.id;
 assert.match(id,/^[a-f0-9-]{36}$/i);
 ids.push(id);
 const session=ok(await request('/auth/v1/token?grant_type=password','POST',{email,password},anon),'Sign in disposable account');
 assert.equal(session.user.id,id);
 assert.ok(session.access_token);
 sessions.push(session.access_token);
 return {id,token:session.access_token};
}
const route=new URL(endpoint).pathname;
async function get(account){
 const result=ok(await request(route,'GET',undefined,account.token),'Read staging gameplay');
 assert.equal(result.accountId,account.id);
 return result;
}
async function command(account,previous,type,args,requestId=randomUUID()){
 const body={requestId,expectedVersion:previous.version,command:{type,...(args?{args}:{})}};
 const result=ok(await request(route,'POST',body,account.token),type);
 assert.equal(result.accountId,account.id);
 assert.equal(result.version,previous.version+1);
 return {result,body};
}
let failure;
try{
 assert.equal(sql("select enabled::text from private.frostfall_redeem_config_v1 where singleton"),'false','Keep public redemption disabled throughout hosted smoke');
 const before=sql('select count(*) from private.frostfall_redeem_claims_v1');
 const boosted=await fixture('boosted'),control=await fixture('control');
 const b=await get(boosted),c=await get(control);
 assert.ok(!b.state.character&&!c.state.character,'Only fresh, disposable accounts may be used');
 assert.equal(b.state.frostfallRedeemWindow,undefined);
 assert.equal(c.state.frostfallRedeemWindow,undefined);
 // Exercise the real disabled redemption RPC; no global gate flip.
 const denied=await request('/rest/v1/rpc/redeem_commerce_code_v1','POST',{p_code:'Frostfall2026'},boosted.token);
 assert.ok(denied.status>=400&&String(denied.data?.message).includes('REDEEM_CODE_NOT_ACTIVE'),'Disabled redemption must reject');
 // Insert only our own QA fixture, not a public promotion claim. The actual
 // redemption transaction and duplicate prevention have separate rollback tests.
 sql("with t as (select statement_timestamp() as start_at) insert into private.frostfall_redeem_claims_v1(account_id,starts_at,ends_at) select '"+boosted.id+"'::uuid,start_at,start_at+interval '72 hours' from t");
 const projected=await get(boosted),isolated=await get(control);
 const w=projected.state.frostfallRedeemWindow;
 assert.ok(w,'Claimed account must receive the trusted interval');
 assert.equal(Date.parse(w.endsAt)-Date.parse(w.startsAt),72*3600000);
 assert.equal(isolated.state.frostfallRedeemWindow,undefined,'Unclaimed account must not inherit promotion');
 const created=(await command(boosted,projected,'create',{classId:'IRONWARDEN',name:'FrostQA '+randomUUID().slice(0,8)})).result;
 const started=(await command(boosted,created,'start',{kind:'gathering',id:'GREENWOOD_TREE'})).result;
 // Observe a real, server-clock gathering interval. No client-supplied time,
 // no modification of activity timestamps and no reward injection.
 let snapshot=await get(boosted);
 const deadline=Date.now()+240000;
 while(Date.now()<deadline){
  await delay(5000);
  snapshot=await get(boosted);
  assert.equal(snapshot.version,started.version,'Unexpected concurrent mutation of disposable account');
  const actual=previewActivityReward(snapshot.state,snapshot.serverNow);
  const base=previewActivityReward({...snapshot.state,frostfallRedeemWindow:undefined},snapshot.serverNow);
  if(actual.kills>base.kills&&actual.xp>base.xp)break;
 }
 const claim=await command(boosted,snapshot,'claim');
 const expected=previewActivityReward(snapshot.state,claim.result.serverNow);
 const baseline=previewActivityReward({...snapshot.state,frostfallRedeemWindow:undefined},claim.result.serverNow);
 assert.ok(expected.kills>baseline.kills&&expected.xp>baseline.xp,'Interval did not distinguish gathering speed and skill XP');
 assert.equal(claim.result.reward.kills,expected.kills,'Hosted gathering action count mismatch');
 assert.equal(claim.result.reward.xp,expected.xp,'Hosted skill XP mismatch');
 const replay=ok(await request(route,'POST',claim.body,boosted.token),'Replay claim');
 assert.deepEqual(replay,claim.result,'Receipt retry must return exactly the committed reward and version');
 assert.equal((await get(boosted)).version,claim.result.version,'Replay cannot advance state');
 assert.equal(sql("select enabled::text from private.frostfall_redeem_config_v1 where singleton"),'false');
 assert.equal(Number(sql('select count(*) from private.frostfall_redeem_claims_v1')),Number(before)+1);
 console.log('PASS hosted account isolation, exact 72h projection, disabled public redemption, authoritative gathering speed and skill XP, and receipt replay');
}catch(e){failure=e;}
finally{
 // Revoke only our newly issued sessions, then remove only our fixtures.
 for(const token of sessions){
  try{const r=await request('/auth/v1/logout?scope=global','POST',undefined,token);assert.ok(r.status>=200&&r.status<300);}
  catch{failure??=Error('Fixture sign-out failed; inspect staging cleanup.');}
 }
 for(const id of ids){
  try{
   sql("delete from private.frostfall_redeem_claims_v1 where account_id='"+id+"'::uuid");
   const r=await request('/auth/v1/admin/users/'+id,'DELETE',undefined,service,service);
   assert.ok(r.status>=200&&r.status<300);
   assert.equal(sql("select count(*) from auth.users where id='"+id+"'::uuid"),'0');
  }catch{console.error('Staging-only fixture cleanup requires review: '+id);failure??=Error('Fixture cleanup incomplete');}
 }
}
if(failure)throw Error('Hosted Frostfall smoke failed: '+(failure instanceof Error?failure.message:'unknown error'));
console.log('PASS disposable staging account cleanup; no public redemption activation');
