// Manual protected staging smoke. No new public admin endpoint, no production target.
// The existing dedicated QA account will earn ordinary test gathering rewards.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
const project='iqfmmpvwanvvmxcftfxw',base='https://'+project+'.supabase.co';
const alias='gameplay-qa-frostfall-redeem-b52f9cd93';
const env=process.env;
assert.equal(env.FROSTFALL_SMOKE_CONFIRM,'I_UNDERSTAND_STAGING_QA_WRITES');
assert.ok(env.ONLINE_SMOKE_EMAIL&&env.ONLINE_SMOKE_PASSWORD&&env.SUPABASE_ACCESS_TOKEN);
const id=env.ONLINE_SMOKE_ACCOUNT_ID;
assert.match(id??'',/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i);
const eas=JSON.parse(readFileSync(new URL('../apps/mobile/eas.json',import.meta.url),'utf8')).build.staging.env;
assert.equal(new URL(eas.EXPO_PUBLIC_SUPABASE_URL).origin,base);
const anon=eas.EXPO_PUBLIC_SUPABASE_ANON_KEY,version=JSON.parse(readFileSync(new URL('../apps/mobile/app.json',import.meta.url),'utf8')).expo.version;
assert.ok(anon&&/^\d+\.\d+\.\d+$/.test(version));
const {previewActivityReward}=createRequire(import.meta.url)('../backend/dist/online/apps/mobile/src/core/game.js');
async function sql(query){
 const r=await fetch('https://api.supabase.com/v1/projects/'+project+'/database/query',{method:'POST',headers:{Authorization:'Bearer '+env.SUPABASE_ACCESS_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({query}),signal:AbortSignal.timeout(20000)});
 assert.ok(r.ok,'Staging management SQL HTTP '+r.status);
 const rows=await r.json();assert.ok(Array.isArray(rows),'Unexpected management SQL shape');return rows;
}
async function request(path,method,body,token){
 const r=await fetch(base+path,{method,headers:{apikey:anon,'Content-Type':'application/json','x-app-version':version,'x-app-platform':'android',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(20000)});
 return {status:r.status,data:await r.json().catch(()=>null)};
}
function ok(r,label){assert.ok(r.status>=200&&r.status<300,label+' HTTP '+r.status);return r.data;}
let token,started=false,seedAttempt=false,stamp,failure;
const route='/functions/v1/'+alias;
async function get(){
 const data=ok(await request(route,'GET',undefined,token),'Gameplay read');
 assert.equal(data.accountId,id);assert.ok(data.state&&Number.isSafeInteger(data.version));return data;
}
async function command(type,previous,args){
 const body={requestId:randomUUID(),expectedVersion:previous.version,command:{type,...(args?{args}:{})}};
 const result=ok(await request(route,'POST',body,token),type);
 assert.equal(result.accountId,id);assert.equal(result.version,previous.version+1);return {result,body};
}
try{
 const before=await sql("select (select enabled from private.frostfall_redeem_config_v1 where singleton) enabled,(select count(*)::int from private.frostfall_redeem_claims_v1) claims");
 assert.equal(before[0]?.enabled,false);assert.equal(before[0]?.claims,0);
 const session=ok(await request('/auth/v1/token?grant_type=password','POST',{email:env.ONLINE_SMOKE_EMAIL,password:env.ONLINE_SMOKE_PASSWORD}),'Dedicated staging sign-in');
 assert.equal(session.user?.id,id,'Dedicated QA identity mismatch');assert.ok(session.access_token);token=session.access_token;
 const snapshot=await get();
 assert.ok(snapshot.state.character&&!snapshot.state.activity&&!snapshot.state.character.classTraining,'Dedicated QA character must be idle');
 assert.equal(snapshot.state.frostfallRedeemWindow,undefined);
 assert.ok((snapshot.state.skills.find(s=>s.skillId==='woodcutting')?.level??100)<100,'QA woodcutting must not be capped');
 const disabled=await request('/rest/v1/rpc/redeem_commerce_code_v1','POST',{p_code:'Frostfall2026'},token);
 assert.ok(disabled.status>=400&&String(disabled.data?.message).includes('REDEEM_CODE_NOT_ACTIVE'),'Disabled public redemption');
 // Exact marker known before the write, so cleanup can run after a lost response.
 stamp=new Date().toISOString();
 seedAttempt=true;
 const seeded=await sql("insert into private.frostfall_redeem_claims_v1(account_id,starts_at,ends_at) select '"+id+"'::uuid,'"+stamp+"'::timestamptz,'"+stamp+"'::timestamptz+interval '72 hours' where exists(select 1 from private.frostfall_redeem_config_v1 where singleton and not enabled) and not exists(select 1 from private.frostfall_redeem_claims_v1) and abs(extract(epoch from clock_timestamp()-'"+stamp+"'::timestamptz))<30 on conflict do nothing returning true as inserted");
 assert.equal(seeded[0]?.inserted,true,'Scoped QA ledger seed failed');
 const projected=await get(),win=projected.state.frostfallRedeemWindow;
 assert.ok(win);assert.equal(Date.parse(win.startsAt),Date.parse(stamp));assert.equal(Date.parse(win.endsAt)-Date.parse(win.startsAt),72*3600000);
 // A real authoritative command with a real server clock, not a QA XP injection.
 started=true;
 const start=await command('start',projected,{kind:'gathering',id:'GREENWOOD_TREE'});
 let snap=start.result;
 const deadline=Date.now()+240000;
 while(Date.now()<deadline){
  await delay(5000);snap=await get();
  assert.equal(snap.version,start.result.version,'Concurrent QA mutation');
  const actual=previewActivityReward(snap.state,snap.serverNow);
  const plain=previewActivityReward({...snap.state,frostfallRedeemWindow:undefined},snap.serverNow);
  if(actual.kills>plain.kills&&actual.xp>plain.xp)break;
 }
 const claim=await command('claim',snap);
 const expected=previewActivityReward(snap.state,claim.result.serverNow),baseline=previewActivityReward({...snap.state,frostfallRedeemWindow:undefined},claim.result.serverNow);
 assert.ok(expected.kills>baseline.kills&&expected.xp>baseline.xp,'Did not distinguish boosted settlement');
 assert.equal(claim.result.reward.kills,expected.kills);assert.equal(claim.result.reward.xp,expected.xp);
 const retry=ok(await request(route,'POST',claim.body,token),'Claim replay');
 assert.deepEqual(retry,claim.result);assert.equal((await get()).version,claim.result.version);
 console.log('PASS authenticated 72h projection, actual gathering speed/skill XP settlement and receipt replay');
}catch(e){failure=e;}
finally{
 if(started&&token){
  try{const current=await get();if(current.state.activity){assert.equal(current.state.activity.targetId,'GREENWOOD_TREE','Refusing to stop another activity');await command('stop',current);}assert.ok(!(await get()).state.activity);}
  catch{failure??=Error('QA activity cleanup requires review');}
 }
 if(seedAttempt){
  try{
   await sql("delete from private.frostfall_redeem_claims_v1 where account_id='"+id+"'::uuid and starts_at='"+stamp+"'::timestamptz returning true as removed");
   const after=await sql("select (select enabled from private.frostfall_redeem_config_v1 where singleton) enabled,(select count(*)::int from private.frostfall_redeem_claims_v1) claims");
   assert.equal(after[0]?.enabled,false);assert.equal(after[0]?.claims,0);
   if(token)assert.equal((await get()).state.frostfallRedeemWindow,undefined);
  }catch{failure??=Error('QA ledger cleanup requires review');}
 }
 if(token){try{const out=await fetch(base+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:anon,Authorization:'Bearer '+token},signal:AbortSignal.timeout(20000)});assert.ok(out.ok);}catch{failure??=Error('QA session logout failed');}}
}
// Never emit response bodies, account identifiers, auth tokens or credential values.
if(failure)throw Error('Protected Frostfall staging smoke failed: '+(failure instanceof Error?failure.message:'unknown failure'));
console.log('PASS gate disabled, scoped QA claim removed, QA account idle, local session revoked');
