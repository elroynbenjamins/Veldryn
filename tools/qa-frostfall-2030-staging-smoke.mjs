import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
// Dedicated staging smoke account only; no event activation, seeded inventory or real redemption.
const cfg=JSON.parse(readFileSync(new URL('../apps/mobile/eas.json',import.meta.url),'utf8')).build.staging.env;
const base=new URL(process.env.ONLINE_SMOKE_SUPABASE_URL).origin;
assert.equal(base,'https://iqfmmpvwanvvmxcftfxw.supabase.co');
assert.equal(base,new URL(cfg.EXPO_PUBLIC_SUPABASE_URL).origin);
assert.equal(process.env.ONLINE_SMOKE_CONFIRM,'I_UNDERSTAND_STAGING_WRITES');
for(const k of ['ONLINE_SMOKE_EMAIL','ONLINE_SMOKE_PASSWORD','ONLINE_SMOKE_SUPABASE_ANON_KEY'])assert.ok(process.env[k],k+' missing');
const appVersion=JSON.parse(readFileSync(new URL('../apps/mobile/app.json',import.meta.url),'utf8')).expo.version;
const rawHeaders={apikey:process.env.ONLINE_SMOKE_SUPABASE_ANON_KEY,'Content-Type':'application/json'};
async function call(path,method='GET',body,headers=rawHeaders){
 const r=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
 let json;try{json=await r.json()}catch{throw Error('Non-JSON response '+r.status)}
 return {status:r.status,json};
}
const auth=await call('/auth/v1/token?grant_type=password','POST',{email:process.env.ONLINE_SMOKE_EMAIL,password:process.env.ONLINE_SMOKE_PASSWORD});
assert.equal(auth.status,200,'Dedicated QA authentication');
const session=auth.json;assert.ok(session.access_token&&session.user?.id);
const headers={...rawHeaders,Authorization:'Bearer '+session.access_token,'x-app-version':appVersion,'x-app-platform':'android'};
const get=()=>call('/functions/v1/gameplay','GET',undefined,headers);
const rpc=(name,body={})=>call('/rest/v1/rpc/'+name,'POST',body,headers);
const before=await get();assert.equal(before.status,200,'Gameplay snapshot');assert.equal(before.json.accountId,session.user.id);
const c=before.json.state?.character;assert.ok(c?.id&&!before.json.state.activity,'QA account must have an idle character');
const rev=before.json.version;assert.ok(Number.isSafeInteger(rev)&&rev>0);
const snap=await rpc('frostfall_light_exchange_snapshot_2026');
assert.equal(snap.status,200,'Live quote');assert.equal(snap.json.characterId,c.id);assert.equal(snap.json.mode,'closed','Prelaunch exchange must be closed');assert.ok(Number.isSafeInteger(snap.json.stock)&&Number.isSafeInteger(snap.json.tokenLightsRemaining));
const nonce=()=> 'qa-fx-'+randomUUID();
const redeem=(id)=>rpc('frostfall_light_exchange_redeem_2026',{p_character_id:id,p_mode:'tokens',p_quantity:10,p_request_key:nonce()});
const wrong=await redeem(randomUUID());assert.equal(wrong.json.message,'LIGHT_EXCHANGE_CHARACTER_CHANGED','Wrong-character guard');assert.ok(wrong.status>=400);
const closed=await redeem(c.id);assert.equal(closed.json.message,'LIGHT_EXCHANGE_CLOSED','Prelaunch token guard');assert.ok(closed.status>=400);
const post=(expectedVersion)=>call('/functions/v1/gameplay','POST',{requestId:nonce(),expectedVersion,command:{type:'event_light_gold',args:{characterId:c.id,quantity:1}}},headers);
const stale=await post(rev-1);assert.equal(stale.status,409,'Stale version conflict');assert.equal(stale.json.error,'stale_state');
const gold=await post(rev);assert.equal(gold.status,400,'Gold prelaunch rejection');assert.equal(gold.json.error,'The gold exchange opens after Frostfall claims close.');
const after=await get();assert.equal(after.status,200);assert.equal(after.json.accountId,session.user.id);assert.equal(after.json.version,rev,'Rejected commands must not commit');
assert.equal(after.json.state.character.id,c.id);assert.equal(after.json.state.character.gold,c.gold,'Gold unchanged');
assert.deepEqual(after.json.state.inventory.stacks,before.json.state.inventory.stacks,'Inventory unchanged');
assert.deepEqual(after.json.state.account.eventCurrencyBalanceById,before.json.state.account.eventCurrencyBalanceById,'Event currency unchanged');
const refreshed=await rpc('frostfall_light_exchange_snapshot_2026');assert.equal(refreshed.status,200);assert.deepEqual(refreshed.json,snap.json,'Quote refresh unchanged');
console.log('PASS authenticated staging quote, cross-character rejection, prelaunch token/gold gates, stale-version fencing, authoritative inventory/wallet readback and quote refresh');
