/** The generated World Boss function with a fake database and fake Auth: who gets past which gate.
 * An account that is not selected must see "does not exist", also on an old app or during maintenance. */
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const bundle=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../supabase/functions/world-boss/index.ts');
const selected='00000001-1111-4111-8111-111111111111',other='00000002-1111-4111-8111-111111111111';
const origin='https://world-boss-fixture.invalid';
let gate={mode:'accounts',accounts:[selected]},policy={minimum:'2.0.6',maintenance:false},commands=0,handler;
globalThis.fixturePostgres=()=>({
 unsafe:async sql=>{if(/ops_remote_config/.test(sql))return gate?[{current_value:gate}]:[];commands++;throw Error('fixture_database_reached');},
 reserve:async()=>({unsafe:async()=>{commands++;throw Error('fixture_database_reached');},release(){}}),
});
globalThis.Deno={env:{get:key=>({SUPABASE_URL:origin,SUPABASE_DB_URL:'postgres://fixture',SUPABASE_ANON_KEY:'fixture-anon',WORLD_BOSS_CHEST_SECRET:'ab'.repeat(32)})[key]},serve:callback=>{handler=callback;}};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
const realFetch=globalThis.fetch;
globalThis.fetch=async(input,init)=>{
 const url=new URL(String(input));assert.equal(url.origin,origin);
 if(url.pathname==='/auth/v1/user'){
  const token=new Headers(init?.headers).get('authorization');
  return token==='Bearer selected'?json({id:selected}):token==='Bearer other'?json({id:other}):json({},401);
 }
 if(url.pathname==='/rest/v1/app_release_policy')return json([{platform:'android',latest_version:'2.0.7',minimum_version:policy.minimum,force_after:null,maintenance_mode:policy.maintenance}]);
 throw Error('unexpected request '+url.pathname);
};
const folder=await mkdtemp(path.join(tmpdir(),'world-boss-gate-')),realNow=Date.now;
let now=realNow();Date.now=()=>now;
const log=console.error;console.error=()=>{};
try{
 const source=(await readFile(bundle,'utf8')).split('import postgres from "npm:postgres@3.4.3";');
 assert.equal(source.length,2,'the only external import is the database driver');
 const file=path.join(folder,'world-boss.mjs');
 await writeFile(file,source.join('const postgres=globalThis.fixturePostgres;'));
 await import(pathToFileURL(file).href);
 const call=async(token,version)=>{
  now+=60_000;commands=0; // past the time one worker may keep an earlier policy answer
  const response=await handler(new Request(origin+'/world-boss',{method:'POST',headers:{'Content-Type':'application/json',...(token?{authorization:'Bearer '+token}:{}),...(version?{'x-app-version':version}:{}),'x-app-platform':'android'},body:'{"action":"overview"}'}));
  return {status:response.status,error:(await response.json()).error,commands};
 };
 const hidden={status:404,error:'feature_disabled',commands:0};
 const reached=await call('selected','2.0.7');
 assert.equal(reached.status,503);assert.ok(reached.commands>0,'a selected account on an allowed version reaches the command');

 policy.minimum='2.0.7';
 for(const version of ['2.0.6',undefined,'nonsense'])assert.deepEqual(await call('selected',version),{status:426,error:'app_update_required',commands:0});
 assert.ok((await call('selected','2.0.7')).commands>0);
 assert.deepEqual(await call('other','2.0.6'),hidden,'an old app does not reveal the mode');

 policy.maintenance=true;
 assert.deepEqual(await call('selected','2.0.7'),{status:503,error:'app_maintenance',commands:0});
 assert.deepEqual(await call('other','2.0.7'),hidden,'maintenance does not reveal the mode');
 policy.maintenance=false;

 assert.deepEqual(await call('other','2.0.7'),hidden);
 assert.equal((await call('forged','2.0.7')).status,401);assert.equal((await call('','2.0.7')).status,401);
 gate=null;assert.deepEqual(await call('selected','2.0.7'),hidden);
 console.log('PASS World Boss: closed and unselected stay hidden, selected accounts follow app version and maintenance');
}finally{
 console.error=log;Date.now=realNow;globalThis.fetch=realFetch;delete globalThis.Deno;delete globalThis.fixturePostgres;
 await rm(folder,{recursive:true,force:true});
}
