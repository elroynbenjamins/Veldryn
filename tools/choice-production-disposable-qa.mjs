// Provision and exercise one explicitly marked production QA identity.
// The account is never a player account; gameplay is Admin-QA and contributes
// no XP, rewards, guild effort, or live progression. Credentials stay in the
// process and are never printed.
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
const base='https://nyjwigipamnvpdvpauuv.supabase.co';
const project='nyjwigipamnvpdvpauuv';
const env=process.env;
assert.ok(env.SUPABASE_ACCESS_TOKEN,'Production management token required');
const cfg=JSON.parse(readFileSync(new URL('../apps/mobile/eas.json',import.meta.url),'utf8')).build.production.env;
const version=JSON.parse(readFileSync(new URL('../apps/mobile/app.json',import.meta.url),'utf8')).expo.version;
const email='choice-202-production-qa@veldryn.example';
const management={Authorization:'Bearer '+env.SUPABASE_ACCESS_TOKEN,'Content-Type':'application/json'};
const keysResponse=await fetch(`https://api.supabase.com/v1/projects/${project}/api-keys?reveal=true`,{headers:management,signal:AbortSignal.timeout(20000)});
assert.equal(keysResponse.status,200,'Production API key lookup unavailable');
const keys=await keysResponse.json();
const service=Array.isArray(keys)?keys.find(k=>k.name==='service_role'&&typeof k.api_key==='string')?.api_key:undefined;
assert.ok(service,'Production service key unavailable');
const query=async sql=>{const response=await fetch(`https://api.supabase.com/v1/projects/${project}/database/query`,{method:'POST',headers:management,body:JSON.stringify({query:sql,read_only:true}),signal:AbortSignal.timeout(20000)});assert.ok([200,201].includes(response.status),'Production database query unavailable');return response.json();};
const rows=await query(`select id::text from auth.users where email='${email}'`);
assert.ok(Array.isArray(rows)&&rows.length<=1);
const password='Qa!'+randomBytes(48).toString('base64url')+'A1';
const existing=rows[0]?.id;
const admin=await fetch(base+'/auth/v1/admin/users'+(existing?'/'+existing:''),{method:existing?'PUT':'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({...(existing?{}:{email,app_metadata:{admin_qa:true,choice_production_qa:true}}),password,email_confirm:true,app_metadata:{admin_qa:true,choice_production_qa:true}}),signal:AbortSignal.timeout(20000)});
if(![200,201].includes(admin.status))throw Error('Production QA identity provisioning failed: HTTP '+admin.status+' '+(await admin.text()).slice(0,240));
const user=await admin.json();assert.match(user.id??'',/^[a-f0-9-]{36}$/i);
const headers={apikey:cfg.EXPO_PUBLIC_SUPABASE_ANON_KEY,'Content-Type':'application/json','x-app-version':version,'x-app-platform':'android'};
const auth=await fetch(base+'/auth/v1/token?grant_type=password',{method:'POST',headers,body:JSON.stringify({email,password}),signal:AbortSignal.timeout(20000)});
assert.equal(auth.status,200,'Production QA authentication failed');
const session=await auth.json();assert.equal(session.user?.id,user.id);assert.ok(session.access_token);
const authorized={...headers,Authorization:'Bearer '+session.access_token};
const gameplay=async(body)=>{const response=await fetch(base+'/functions/v1/gameplay',{method:body?'POST':'GET',headers:authorized, ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(30000)});assert.equal(response.status,200,'Production gameplay QA request failed: '+response.status);return response.json();};
let loaded=await gameplay();
if(!loaded.state?.character){loaded=await gameplay({command:{type:'qa_prepare',args:{classId:'WAYFINDER'}},requestId:randomUUID(),expectedVersion:loaded.version});}
assert.equal(loaded.state?.character?.level,100,'Admin-QA character preparation did not produce level 100');
process.env.CHOICE_PROD_SMOKE_MODE='I_UNDERSTAND_PRODUCTION_QA_CHOICE_WRITES';
process.env.CHOICE_PROD_QA_ACCOUNT_ID=user.id;
process.env.CHOICE_PROD_QA_CHARACTER_ID=loaded.state.character.id;
process.env.CHOICE_PROD_QA_EMAIL=email;
process.env.CHOICE_PROD_QA_PASSWORD=password;
await import('./choice-production-endpoint-smoke.mjs');
